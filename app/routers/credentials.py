"""Verifiable Credential schemas, issuance, wallet listing, revocation, and verification routes."""

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.middleware.auth_middleware import get_current_user
from app.middleware.role_guard import canonical_role, is_issuer, is_platform_admin, require_active_org, require_roles
from app.models.audit_log import AuditLog
from app.models.credential_schema import CredentialSchema, DEFAULT_SCHEMAS, generate_schema_ref
from app.models.document_record import DocumentRecord
from app.models.user import User
from app.models.verifiable_credential import VerifiableCredential
from app.services.vc_service import create_signed_credential, verify_credential

router = APIRouter(prefix="/api/credentials", tags=["verifiable-credentials"])


class CreateSchemaBody(BaseModel):
    schema_id: str = Field(min_length=3, max_length=80)
    version: str = "1.0.0"
    name: str
    description: str
    required_fields: list[str]
    optional_fields: list[str] = Field(default_factory=list)
    field_types: dict[str, str] = Field(default_factory=dict)
    is_demo: bool = True


class IssueVCBody(BaseModel):
    schema_id: str
    holder_email: str
    claims: dict[str, Any]
    valid_until: datetime | None = None
    source_document_id: str | None = None
    is_demo: bool = False


class RevokeVCBody(BaseModel):
    reason: str | None = None


class VerifyVCBody(BaseModel):
    credential_id: str | None = None
    credential_json: dict[str, Any] | None = None


def _serialize_vc(vc: VerifiableCredential, include_envelope: bool = True) -> dict[str, Any]:
    out: dict[str, Any] = {
        "credential_id": vc.credential_id,
        "credential_ref": vc.credential_ref,
        "schema_id": vc.schema_id,
        "schema_version": vc.schema_version,
        "issuer_org_id": vc.issuer_org_id,
        "issuer_name": vc.issuer_name,
        "issuer_did": vc.issuer_did,
        "holder_ref": vc.holder_ref,
        "source_document_id": vc.source_document_id,
        "source_document_sha256": getattr(vc, "source_document_sha256", None),
        "claims": vc.claims,
        "status": vc.status,
        "revoked_at": vc.revoked_at.isoformat() if vc.revoked_at else None,
        "revocation_reason": vc.revocation_reason,
        "key_id": vc.key_id,
        "signing_mode": vc.signing_mode,
        "pqc_signed": bool(getattr(vc, "pqc_signed", False)),
        "pqc_algorithm": getattr(vc, "pqc_algorithm", None),
        "commitment_hash": vc.commitment_hash,
        "chain_status": vc.chain_status,
        "chain_network": vc.chain_network,
        "chain_tx_hash": vc.chain_tx_hash,
        "contract_address": getattr(vc, "contract_address", None),
        "explorer_url": getattr(vc, "explorer_url", None),
        "valid_from": vc.valid_from.isoformat(),
        "valid_until": vc.valid_until.isoformat() if vc.valid_until else None,
        "is_demo": vc.is_demo,
        "verification_badge": "ISSUER_SIGNED",
    }
    if include_envelope:
        out["credential_json"] = vc.credential_json
    return out


async def ensure_default_schemas() -> None:
    for item in DEFAULT_SCHEMAS:
        existing = await CredentialSchema.find_one(CredentialSchema.schema_id == item["schema_id"])
        if existing is None:
            s = CredentialSchema(**item)
            s.schema_ref = generate_schema_ref(s.schema_id, s.version)
            await s.insert()


@router.get("/crypto-status")
async def crypto_status():
    from app.services.pqc_service import get_pqc_status

    return get_pqc_status()


@router.get("/schemas")
async def list_schemas():
    schemas = await CredentialSchema.find(CredentialSchema.is_active == True).to_list()
    return {
        "schemas": [
            {
                "schema_id": s.schema_id,
                "version": s.version,
                "schema_ref": s.schema_ref,
                "name": s.name,
                "description": s.description,
                "required_fields": s.required_fields,
                "optional_fields": s.optional_fields,
                "field_types": s.field_types,
                "is_demo": s.is_demo,
            }
            for s in schemas
        ]
    }


@router.post("/schemas", status_code=status.HTTP_201_CREATED)
async def create_schema(body: CreateSchemaBody, user: User = Depends(require_roles("platform_admin"))):
    existing = await CredentialSchema.find_one(CredentialSchema.schema_id == body.schema_id)
    if existing:
        raise HTTPException(status_code=409, detail="Schema ID already exists")

    s = CredentialSchema(**body.model_dump())
    s.schema_ref = generate_schema_ref(s.schema_id, s.version)
    await s.insert()

    await AuditLog(
        action="SCHEMA_CREATED",
        performed_by=str(user.id),
        metadata={"schema_id": s.schema_id, "version": s.version},
    ).insert()
    return {"schema_id": s.schema_id, "schema_ref": s.schema_ref, "version": s.version}


@router.post("/issue", status_code=status.HTTP_201_CREATED)
async def issue_credential(body: IssueVCBody, user: User = Depends(require_roles("issuer"))):
    org = await require_active_org(user, expected_type="issuer", schema_id=body.schema_id)

    schema = await CredentialSchema.find_one(
        CredentialSchema.schema_id == body.schema_id,
        CredentialSchema.is_active == True,
    )
    if schema is None:
        raise HTTPException(status_code=404, detail=f"Active schema '{body.schema_id}' not found")

    holder = await User.find_one(User.email == body.holder_email)
    if holder is None or canonical_role(holder.role) != "citizen":
        raise HTTPException(status_code=404, detail="Holder citizen account not found")

    source_doc_sha256 = None
    if body.source_document_id:
        doc = await DocumentRecord.find_one(DocumentRecord.document_id == body.source_document_id)
        if doc is None or doc.owner_user_id != str(holder.id):
            raise HTTPException(status_code=404, detail="Source document not found for this holder")
        source_doc_sha256 = doc.sha256_hash
        doc.review_status = "VERIFIED_BY_ISSUER"
        doc.reviewed_by = str(user.id)
        doc.reviewed_at = datetime.now(timezone.utc)
        await doc.save()

    try:
        vc = await create_signed_credential(
            org=org,
            schema=schema,
            holder_user_id=str(holder.id),
            holder_ref=holder.holder_ref,
            claims=body.claims,
            valid_until=body.valid_until,
            source_document_id=body.source_document_id,
            source_document_sha256=source_doc_sha256,
            is_demo=body.is_demo or org.is_demo,
        )
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e

    # Honest blockchain anchoring: ONLY anchor if real contract + funded signer are configured.
    from app.services.blockchain_service import blockchain_service

    vc.chain_status = "NOT_ANCHORED"
    vc.chain_tx_hash = None
    vc.contract_address = None
    vc.explorer_url = None
    if blockchain_service.registry_ready():
        try:
            exp_unix = int(vc.valid_until.timestamp()) if vc.valid_until else 0
            anchored = await blockchain_service.anchor_sentinel_commitment(
                credential_ref=vc.credential_ref,
                issuer_ref=vc.issuer_org_ref,
                schema_ref=vc.schema_ref,
                commitment_hash=vc.commitment_hash,
                expires_at_unix=exp_unix,
            )
            vc.chain_status = "ANCHORED"
            vc.chain_tx_hash = anchored["tx_hash"]
            vc.contract_address = anchored["contract_address"]
            vc.explorer_url = anchored["explorer_url"]
            vc.chain_network = anchored["network"]
        except Exception:
            vc.chain_status = "FAILED"
    await vc.insert()

    await AuditLog(
        action="VC_ISSUED",
        certificate_id=vc.credential_id,
        performed_by=str(user.id),
        org_id=org.org_id,
        metadata={
            "schema_id": vc.schema_id,
            "commitment_hash": vc.commitment_hash,
            "signing_mode": vc.signing_mode,
            "chain_status": vc.chain_status,
        },
    ).insert()

    return {"credential": _serialize_vc(vc)}


@router.get("/issued")
async def list_issued_credentials(user: User = Depends(require_roles("issuer"))):
    if not user.org_id:
        raise HTTPException(status_code=403, detail="Issuer is not linked to an organization")
    vcs = await VerifiableCredential.find(VerifiableCredential.issuer_org_id == user.org_id).sort(-VerifiableCredential.created_at).to_list()
    return {"credentials": [_serialize_vc(v, include_envelope=False) for v in vcs]}


@router.get("/wallet")
async def my_wallet_credentials(user: User = Depends(require_roles("citizen"))):
    vcs = await VerifiableCredential.find(VerifiableCredential.holder_user_id == str(user.id)).sort(-VerifiableCredential.created_at).to_list()
    return {"credentials": [_serialize_vc(v, include_envelope=True) for v in vcs]}


@router.get("/{credential_id}")
async def get_credential(credential_id: str, user: User = Depends(get_current_user)):
    vc = await VerifiableCredential.find_one(VerifiableCredential.credential_id == credential_id)
    if vc is None:
        raise HTTPException(status_code=404, detail="Credential not found")

    is_owner = vc.holder_user_id == str(user.id)
    is_issuing_org = is_issuer(user) and user.org_id == vc.issuer_org_id
    # Verifiers and platform_admin CANNOT read arbitrary wallet credentials directly.
    if not (is_owner or is_issuing_org):
        raise HTTPException(status_code=403, detail="Not authorized to access this credential")
    return {"credential": _serialize_vc(vc, include_envelope=True)}


@router.post("/{credential_id}/revoke")
async def revoke_credential(credential_id: str, body: RevokeVCBody, user: User = Depends(require_roles("issuer"))):
    org = await require_active_org(user, expected_type="issuer")
    vc = await VerifiableCredential.find_one(VerifiableCredential.credential_id == credential_id)
    if vc is None:
        raise HTTPException(status_code=404, detail="Credential not found")
    if vc.issuer_org_id != org.org_id:
        raise HTTPException(status_code=403, detail="Only the issuing organization can revoke this credential")
    if vc.status == "REVOKED":
        raise HTTPException(status_code=400, detail="Credential is already revoked")

    if vc.chain_status == "ANCHORED":
        from app.services.blockchain_service import blockchain_service
        try:
            await blockchain_service.revoke_on_chain(vc.credential_ref)
        except Exception as e:
            raise HTTPException(status_code=502, detail="On-chain revocation failed; try again") from e

    vc.status = "REVOKED"
    vc.revoked_at = datetime.now(timezone.utc)
    vc.revoked_by = str(user.id)
    vc.revocation_reason = body.reason or "Revoked by issuer"
    await vc.save()

    await AuditLog(
        action="VC_REVOKED",
        certificate_id=vc.credential_id,
        performed_by=str(user.id),
        org_id=org.org_id,
        metadata={"reason": vc.revocation_reason},
    ).insert()
    return {"credential_id": vc.credential_id, "status": vc.status, "revoked_at": vc.revoked_at.isoformat()}


@router.post("/verify")
async def verify_credential_endpoint(body: VerifyVCBody):
    vc_record = None
    if body.credential_id:
        vc_record = await VerifiableCredential.find_one(VerifiableCredential.credential_id == body.credential_id)
        if vc_record is None and body.credential_json is None:
            return {
                "outcome": "UNAVAILABLE",
                "reason": "Credential ID not found",
                "checks": {
                    "issuer_trusted": False,
                    "schema_valid": False,
                    "signature_valid": False,
                    "not_expired": False,
                    "not_revoked": False,
                    "blockchain_status": "NOT_FOUND",
                },
            }

    result = await verify_credential(vc_record=vc_record, envelope=body.credential_json)
    if vc_record is not None:
        result["credential_id"] = vc_record.credential_id
        result["commitment_hash"] = vc_record.commitment_hash
        result["source_document_sha256"] = getattr(vc_record, "source_document_sha256", None)
        result["chain_status"] = vc_record.chain_status
        result["chain_tx_hash"] = vc_record.chain_tx_hash
        result["contract_address"] = getattr(vc_record, "contract_address", None)
        result["explorer_url"] = getattr(vc_record, "explorer_url", None)
        result["issuer_name"] = vc_record.issuer_name
        result["schema_id"] = vc_record.schema_id
    await AuditLog(
        action="VC_VERIFIED",
        certificate_id=vc_record.credential_id if vc_record else None,
        metadata={"outcome": result["outcome"]},
    ).insert()
    return result
