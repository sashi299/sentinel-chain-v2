from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.middleware.auth_middleware import get_current_user
from app.models.certificate import Certificate
from app.services.digilocker_service import digilocker_service
from app.models.digilocker_sync import DigiLockerSync

router = APIRouter(prefix="/api/digilocker", tags=["digilocker"])


class PushBody(BaseModel):
    aadhaar_last4: str


def _parse_uuid(certificate_id: str) -> UUID:
    try:
        return UUID(certificate_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail="Invalid certificate_id") from e


@router.post("/push/{certificate_id}")
async def push_certificate(certificate_id: str, body: PushBody, user=Depends(get_current_user)):
    # Load certificate
    cid = _parse_uuid(certificate_id)
    cert = await Certificate.find_one(Certificate.certificate_id == cid)
    if not cert:
        raise HTTPException(status_code=404, detail="Certificate not found")

    # Only learner owner may push
    if not (user.email == cert.learner_email or (user.wallet_address and user.wallet_address.lower() == (cert.learner_wallet or '').lower())):
        raise HTTPException(status_code=403, detail="Only the certificate owner may push to DigiLocker")

    # Build payload for DigiLocker (minimal fields for sandbox)
    payload = {
        "doctype": "CERTF",
        "orgid": "SKILLCHAIN",
        "docname": "Vocational Training Certificate",
        "issuedto": body.aadhaar_last4,
        "issuedby": cert.institution_name,
        "validfrom": cert.completion_date,
        "uri": cert.ipfs_url,
        "docid": str(cert.certificate_id),
    }

    result = await digilocker_service.push_certificate(str(certificate_id), body.aadhaar_last4, payload)
    return {"success": True, "data": result}


@router.get("/status/{certificate_id}")
async def status(certificate_id: str):
    st = await digilocker_service.get_sync_status(str(certificate_id))
    return {"success": True, "data": st}


@router.get("/share-url/{certificate_id}")
async def share_url(certificate_id: str, user=Depends(get_current_user)):
    # Ensure caller owns cert
    cid = _parse_uuid(certificate_id)
    cert = await Certificate.find_one(Certificate.certificate_id == cid)
    if not cert:
        raise HTTPException(status_code=404, detail="Certificate not found")
    if not (user.email == cert.learner_email or (user.wallet_address and user.wallet_address.lower() == (cert.learner_wallet or '').lower())):
        raise HTTPException(status_code=403, detail="Only the certificate owner may generate share links")

    url = await digilocker_service.generate_share_url(str(certificate_id))
    return {"success": True, "url": url}
