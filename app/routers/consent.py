"""Consent-based selective sharing, verification requests, and short-lived QR presentations.

Selective Disclosure Honesty Note:
  Current Ed25519 canonical JSON credentials do NOT support cryptographic zero-knowledge
  selective disclosure (e.g., BBS+ or SD-JWT). This API implements a secure
  `minimum_claims_server_enforced` presentation so verifiers receive ONLY citizen-approved
  claims alongside the server-side verification outcome.
"""

from datetime import datetime, timedelta, timezone
import hashlib
import secrets
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.config import settings
from app.middleware.auth_middleware import get_current_user
from app.middleware.role_guard import canonical_role, require_active_org, require_roles
from app.models.audit_log import AuditLog
from app.models.consent import PresentationToken, VerificationRequest
from app.models.user import User
from app.models.verifiable_credential import VerifiableCredential
from app.services.qr_service import generate_qr_from_url
from app.services.vc_service import verify_credential

router = APIRouter(prefix="/api/consent", tags=["consent"])


class CreateRequestBody(BaseModel):
    holder_email: str
    schema_id: str
    requested_claims: list[str] = Field(min_length=1)
    purpose: str = Field(min_length=5, max_length=240)
    expires_in_minutes: int = Field(default=60, ge=5, le=1440)


class ApproveRequestBody(BaseModel):
    credential_id: str
    approved_claims: list[str] = Field(min_length=1)
    presentation_ttl_minutes: int = Field(default=10, ge=1, le=60)
    one_time_use: bool = True


class RedeemPresentationBody(BaseModel):
    presentation_token: str = Field(min_length=16)


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _as_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)


def _serialize_request(r: VerificationRequest) -> dict[str, Any]:
    return {
        "request_id": r.request_id,
        "verifier_org_id": r.verifier_org_id,
        "verifier_org_name": r.verifier_org_name,
        "holder_email": r.holder_email,
        "schema_id": r.schema_id,
        "requested_claims": r.requested_claims,
        "approved_claims": r.approved_claims,
        "purpose": r.purpose,
        "status": r.status,
        "credential_id": r.credential_id,
        "expires_at": r.expires_at.isoformat(),
        "decided_at": r.decided_at.isoformat() if r.decided_at else None,
        "created_at": r.created_at.isoformat(),
    }


@router.post("/requests", status_code=status.HTTP_201_CREATED)
async def create_verification_request(body: CreateRequestBody, user: User = Depends(require_roles("verifier"))):
    org = await require_active_org(user, expected_type="verifier")
    holder = await User.find_one(User.email == body.holder_email)
    if holder is None or canonical_role(holder.role) != "citizen":
        raise HTTPException(status_code=404, detail="Holder citizen account not found")

    now = datetime.now(timezone.utc)
    req = VerificationRequest(
        verifier_org_id=org.org_id,
        verifier_org_name=org.name,
        verifier_user_id=str(user.id),
        holder_user_id=str(holder.id),
        holder_email=holder.email,
        schema_id=body.schema_id,
        requested_claims=sorted(set(body.requested_claims)),
        purpose=body.purpose.strip(),
        expires_at=now + timedelta(minutes=body.expires_in_minutes),
    )
    await req.insert()

    await AuditLog(
        action="VERIFICATION_REQUESTED",
        performed_by=str(user.id),
        org_id=org.org_id,
        metadata={"request_id": req.request_id, "schema_id": req.schema_id, "requested_claims": req.requested_claims},
    ).insert()
    return {"request": _serialize_request(req)}


@router.get("/requests/incoming")
async def incoming_requests(user: User = Depends(require_roles("citizen"))):
    now = datetime.now(timezone.utc)
    reqs = await VerificationRequest.find(VerificationRequest.holder_user_id == str(user.id)).sort(-VerificationRequest.created_at).to_list()
    for r in reqs:
        if r.status == "PENDING" and _as_utc(r.expires_at) <= now:
            r.status = "EXPIRED"
            await r.save()
    return {"requests": [_serialize_request(r) for r in reqs]}


@router.get("/requests/outgoing")
async def outgoing_requests(user: User = Depends(require_roles("verifier"))):
    if not user.org_id:
        raise HTTPException(status_code=403, detail="Verifier is not linked to an organization")
    reqs = await VerificationRequest.find(VerificationRequest.verifier_org_id == user.org_id).sort(-VerificationRequest.created_at).to_list()
    return {"requests": [_serialize_request(r) for r in reqs]}


@router.post("/requests/{request_id}/approve")
async def approve_request(request_id: str, body: ApproveRequestBody, user: User = Depends(require_roles("citizen"))):
    req = await VerificationRequest.find_one(VerificationRequest.request_id == request_id)
    if req is None:
        raise HTTPException(status_code=404, detail="Verification request not found")
    if req.holder_user_id != str(user.id):
        raise HTTPException(status_code=403, detail="Only the target citizen can approve this request")
    if req.status != "PENDING":
        raise HTTPException(status_code=400, detail=f"Request is already {req.status}")

    now = datetime.now(timezone.utc)
    if _as_utc(req.expires_at) <= now:
        req.status = "EXPIRED"
        await req.save()
        raise HTTPException(status_code=410, detail="Verification request has expired")

    vc = await VerifiableCredential.find_one(VerifiableCredential.credential_id == body.credential_id)
    if vc is None or vc.holder_user_id != str(user.id):
        raise HTTPException(status_code=404, detail="Credential not found in your wallet")
    if vc.schema_id != req.schema_id:
        raise HTTPException(status_code=400, detail="Selected credential schema does not match request")

    requested_set = set(req.requested_claims)
    approved_set = set(body.approved_claims)
    disallowed = approved_set - requested_set
    if disallowed:
        raise HTTPException(status_code=400, detail=f"Claims not requested by verifier: {sorted(disallowed)}")

    disclosed = {k: vc.claims[k] for k in sorted(approved_set) if k in vc.claims}
    if not disclosed:
        raise HTTPException(status_code=400, detail="No valid claims selected to disclose")

    raw_token = secrets.token_urlsafe(32)
    expires_at = now + timedelta(minutes=body.presentation_ttl_minutes)

    pres = PresentationToken(
        token_hash=_hash_token(raw_token),
        request_id=req.request_id,
        holder_user_id=str(user.id),
        verifier_org_id=req.verifier_org_id,
        credential_id=vc.credential_id,
        disclosed_claims=disclosed,
        disclosure_mode="minimum_claims_server_enforced",
        max_uses=1 if body.one_time_use else 5,
        expires_at=expires_at,
    )
    await pres.insert()

    req.status = "APPROVED"
    req.credential_id = vc.credential_id
    req.approved_claims = list(disclosed.keys())
    req.decided_at = now
    await req.save()

    # QR contains ONLY an opaque short-lived reference URL (ZERO personal data!).
    qr_payload = f"{settings.FRONTEND_URL.rstrip('/')}/verify?token={raw_token}"
    qr_b64 = generate_qr_from_url(qr_payload)

    await AuditLog(
        action="CONSENT_APPROVED",
        certificate_id=vc.credential_id,
        performed_by=str(user.id),
        org_id=req.verifier_org_id,
        metadata={
            "request_id": req.request_id,
            "approved_claims": list(disclosed.keys()),
            "expires_at": expires_at.isoformat(),
            "one_time_use": body.one_time_use,
        },
    ).insert()

    return {
        "presentation_id": pres.presentation_id,
        "presentation_token": raw_token,
        "qr_payload": qr_payload,
        "qr_code_base64": qr_b64,
        "disclosed_claim_keys": list(disclosed.keys()),
        "disclosure_mode": pres.disclosure_mode,
        "disclosure_note": "Minimum-claims server-enforced presentation (ZK selective disclosure like BBS+/SD-JWT not yet implemented).",
        "expires_at": expires_at.isoformat(),
    }


@router.post("/requests/{request_id}/deny")
async def deny_request(request_id: str, user: User = Depends(require_roles("citizen"))):
    req = await VerificationRequest.find_one(VerificationRequest.request_id == request_id)
    if req is None:
        raise HTTPException(status_code=404, detail="Verification request not found")
    if req.holder_user_id != str(user.id):
        raise HTTPException(status_code=403, detail="Only the target citizen can deny this request")
    if req.status != "PENDING":
        raise HTTPException(status_code=400, detail=f"Request is already {req.status}")

    req.status = "DENIED"
    req.decided_at = datetime.now(timezone.utc)
    await req.save()

    await AuditLog(
        action="CONSENT_DENIED",
        performed_by=str(user.id),
        org_id=req.verifier_org_id,
        metadata={"request_id": req.request_id},
    ).insert()
    return {"request": _serialize_request(req)}


@router.post("/requests/{request_id}/cancel")
async def cancel_request(request_id: str, user: User = Depends(get_current_user)):
    req = await VerificationRequest.find_one(VerificationRequest.request_id == request_id)
    if req is None:
        raise HTTPException(status_code=404, detail="Verification request not found")
    is_owner = req.holder_user_id == str(user.id)
    is_requester = canonical_role(user.role) == "verifier" and user.org_id == req.verifier_org_id
    if not (is_owner or is_requester):
        raise HTTPException(status_code=403, detail="Not authorized to cancel this request")
    req.status = "CANCELLED"
    req.decided_at = datetime.now(timezone.utc)
    await req.save()
    return {"request": _serialize_request(req)}


@router.post("/presentations/redeem")
async def redeem_presentation(body: RedeemPresentationBody, user: User = Depends(require_roles("verifier"))):
    org = await require_active_org(user, expected_type="verifier")
    token_hash = _hash_token(body.presentation_token)
    pres = await PresentationToken.find_one(PresentationToken.token_hash == token_hash)
    if pres is None:
        raise HTTPException(status_code=404, detail="Invalid or unknown presentation token")
    if pres.verifier_org_id != org.org_id:
        raise HTTPException(status_code=403, detail="This presentation was not issued for your verifier organization")
    if pres.revoked:
        raise HTTPException(status_code=410, detail="Presentation token has been revoked")

    now = datetime.now(timezone.utc)
    if _as_utc(pres.expires_at) <= now:
        raise HTTPException(status_code=410, detail="Presentation token has expired")
    if pres.use_count >= pres.max_uses:
        raise HTTPException(status_code=409, detail="Presentation token has already been used (replay blocked)")

    vc = await VerifiableCredential.find_one(VerifiableCredential.credential_id == pres.credential_id)
    if vc is None:
        raise HTTPException(status_code=404, detail="Referenced credential unavailable")

    verification = await verify_credential(vc_record=vc, now=now)

    pres.use_count += 1
    pres.last_used_at = now
    await pres.save()

    await AuditLog(
        action="PRESENTATION_REDEEMED",
        certificate_id=vc.credential_id,
        performed_by=str(user.id),
        org_id=org.org_id,
        metadata={
            "presentation_id": pres.presentation_id,
            "outcome": verification["outcome"],
            "disclosed_claim_keys": list(pres.disclosed_claims.keys()),
        },
    ).insert()

    chain_check = "NOT_ANCHORED"
    if vc.chain_status == "ANCHORED":
        from app.services.blockchain_service import blockchain_service
        chain_check = await blockchain_service.check_on_chain(vc.credential_ref, vc.commitment_hash)

    # Return ONLY the citizen-approved claims + commitment/hash proof + verification checks (never full PDF/wallet!)
    return {
        "credential_id": vc.credential_id,
        "verification": verification,
        "disclosed_claims": pres.disclosed_claims,
        "disclosure_mode": pres.disclosure_mode,
        "commitment_hash": vc.commitment_hash,
        "source_document_sha256": getattr(vc, "source_document_sha256", None),
        "chain_status": vc.chain_status,
        "chain_check": chain_check,
        "chain_tx_hash": vc.chain_tx_hash,
        "explorer_url": getattr(vc, "explorer_url", None),
        "schema_id": vc.schema_id,
        "issuer_name": vc.issuer_name,
        "valid_until": vc.valid_until.isoformat() if vc.valid_until else None,
        "uses_remaining": max(0, pres.max_uses - pres.use_count),
    }


@router.get("/history")
async def citizen_access_history(user: User = Depends(require_roles("citizen"))):
    reqs = await VerificationRequest.find(VerificationRequest.holder_user_id == str(user.id)).to_list()
    org_ids = {r.verifier_org_id for r in reqs}
    logs = await AuditLog.find(
        {"$or": [{"performed_by": str(user.id)}, {"org_id": {"$in": list(org_ids)}}]}
    ).sort(-AuditLog.timestamp).limit(100).to_list() if org_ids else await AuditLog.find(AuditLog.performed_by == str(user.id)).sort(-AuditLog.timestamp).limit(100).to_list()
    return {
        "history": [
            {
                "action": l.action,
                "certificate_id": l.certificate_id,
                "org_id": l.org_id,
                "timestamp": l.timestamp.isoformat(),
                "metadata": l.metadata,
            }
            for l in logs
        ]
    }
