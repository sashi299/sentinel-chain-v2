"""Encrypted citizen document vault and AI extraction/review routes.

Strict access rules:
- Citizens own and manage their own uploaded documents.
- Platform admins do NOT automatically gain access to citizen document contents.
- Verifiers CANNOT read arbitrary citizen documents.
- Uploaded files and extracted drafts are NEVER labeled as issuer-verified credentials.
"""

from datetime import datetime, timezone
from pathlib import Path
import re
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from pydantic import BaseModel

from app.middleware.auth_middleware import get_current_user
from app.middleware.role_guard import is_issuer, require_roles
from app.models.audit_log import AuditLog
from app.models.document_record import DocumentRecord
from app.models.user import User
from app.services.document_intelligence_service import REVIEW_STATUS_DEFINITIONS, analyze_document_bytes, compute_sha256
from app.services.encryption_service import delete_encrypted_file, encrypt_and_store, read_and_decrypt
from app.utils.file_validation import validate_image_upload, validate_pdf_upload

router = APIRouter(prefix="/api/documents", tags=["documents"])

ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp"}


class ReviewFieldsBody(BaseModel):
    reviewed_fields: dict[str, Any]


def _sanitize_filename(name: str | None) -> str:
    base = Path(name or "document").name
    clean = re.sub(r"[^A-Za-z0-9._-]", "_", base)[:100]
    return clean or "document"


def _serialize_doc(doc: DocumentRecord) -> dict[str, Any]:
    return {
        "document_id": doc.document_id,
        "original_filename": doc.original_filename,
        "mime_type": doc.mime_type,
        "size_bytes": doc.size_bytes,
        "sha256_hash": doc.sha256_hash,
        "is_encrypted": True,
        "encryption_algorithm": getattr(doc, "encryption_algorithm", "AES-256-GCM"),
        "encryption_mode": doc.encryption_mode,
        "malware_scan_status": doc.malware_scan_status,
        "classification": doc.classification,
        "classification_confidence": doc.classification_confidence,
        "ocr_provider": doc.ocr_provider,
        "extracted_text_preview": doc.extracted_text_preview,
        "extracted_fields": doc.extracted_fields,
        "human_reviewed_fields": doc.human_reviewed_fields,
        "review_status": doc.review_status,
        "review_status_definition": REVIEW_STATUS_DEFINITIONS.get(doc.review_status, ""),
        "anomaly_score": getattr(doc, "anomaly_score", 0.0),
        "anomaly_flags": doc.anomaly_flags,
        "advanced_forgery_detection": doc.advanced_forgery_detection,
        "verification_badge": "ISSUER_VERIFIED" if doc.review_status == "VERIFIED_BY_ISSUER" else "UNVERIFIED_UPLOAD",
        "created_at": doc.created_at.isoformat(),
    }


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_document(file: UploadFile = File(...), user: User = Depends(require_roles("citizen"))):
    safe_name = _sanitize_filename(file.filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file extension '{ext}'. Allowed: {sorted(ALLOWED_EXTENSIONS)}")

    raw_bytes = await file.read()
    if ext == ".pdf":
        validate_pdf_upload(raw_bytes, safe_name)
        mime_type = "application/pdf"
    else:
        validate_image_upload(raw_bytes, safe_name)
        mime_type = file.content_type if file.content_type in ("image/png", "image/jpeg", "image/webp") else f"image/{ext.lstrip('.').replace('jpg', 'jpeg')}"

    digest = compute_sha256(raw_bytes)
    existing = await DocumentRecord.find_one(
        DocumentRecord.owner_user_id == str(user.id),
        DocumentRecord.sha256_hash == digest,
        DocumentRecord.is_deleted == False,
    )
    analysis = analyze_document_bytes(raw_bytes, safe_name, mime_type, is_duplicate_hash=existing is not None)
    storage_filename, enc_mode = encrypt_and_store(raw_bytes)

    doc = DocumentRecord(
        owner_user_id=str(user.id),
        original_filename=safe_name,
        storage_filename=storage_filename,
        mime_type=mime_type,
        size_bytes=len(raw_bytes),
        sha256_hash=digest,
        encryption_algorithm="AES-256-GCM",
        encryption_mode=enc_mode,
        malware_scan_status="NOT_CONFIGURED",
        classification=analysis["classification"],
        classification_confidence=analysis["classification_confidence"],
        ocr_provider=analysis["ocr_provider"],
        extracted_text_preview=analysis["extracted_text_preview"],
        extracted_fields=analysis["extracted_fields"],
        review_status=analysis["review_status"],
        anomaly_score=analysis["anomaly_score"],
        anomaly_flags=analysis["anomaly_flags"],
        advanced_forgery_detection=analysis["advanced_forgery_detection"],
    )
    await doc.insert()

    await AuditLog(
        action="DOC_UPLOADED",
        performed_by=str(user.id),
        metadata={"document_id": doc.document_id, "classification": doc.classification, "review_status": doc.review_status},
    ).insert()
    return {"document": _serialize_doc(doc), "disclaimer": analysis["disclaimer"]}


@router.get("/my")
async def list_my_documents(user: User = Depends(require_roles("citizen"))):
    docs = await DocumentRecord.find(
        DocumentRecord.owner_user_id == str(user.id),
        DocumentRecord.is_deleted == False,
    ).sort(-DocumentRecord.created_at).to_list()
    return {"documents": [_serialize_doc(d) for d in docs]}


@router.get("/{document_id}")
async def get_document(document_id: str, user: User = Depends(get_current_user)):
    doc = await DocumentRecord.find_one(DocumentRecord.document_id == document_id, DocumentRecord.is_deleted == False)
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found")
    # Strict ownership: platform_admin and verifier do NOT get automatic access to citizen document contents.
    if doc.owner_user_id != str(user.id):
        raise HTTPException(status_code=403, detail="Not authorized to access this document")
    return {"document": _serialize_doc(doc)}


@router.get("/{document_id}/download")
async def download_document(document_id: str, user: User = Depends(require_roles("citizen"))):
    doc = await DocumentRecord.find_one(DocumentRecord.document_id == document_id, DocumentRecord.is_deleted == False)
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found")
    if doc.owner_user_id != str(user.id):
        raise HTTPException(status_code=403, detail="Not authorized to download this document")

    try:
        raw_bytes = read_and_decrypt(doc.storage_filename)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e

    await AuditLog(action="DOC_DOWNLOADED", performed_by=str(user.id), metadata={"document_id": doc.document_id}).insert()
    return Response(
        content=raw_bytes,
        media_type=doc.mime_type,
        headers={"Content-Disposition": f'attachment; filename="{doc.original_filename}"'},
    )


@router.patch("/{document_id}/review")
async def review_document_fields(document_id: str, body: ReviewFieldsBody, user: User = Depends(require_roles("citizen"))):
    doc = await DocumentRecord.find_one(DocumentRecord.document_id == document_id, DocumentRecord.is_deleted == False)
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found")
    if doc.owner_user_id != str(user.id):
        raise HTTPException(status_code=403, detail="Not authorized to review this document")

    doc.human_reviewed_fields = body.reviewed_fields
    if doc.review_status != "VERIFIED_BY_ISSUER":
        doc.review_status = "NEEDS_REVIEW"
    doc.reviewed_by = str(user.id)
    doc.reviewed_at = datetime.now(timezone.utc)
    await doc.save()

    await AuditLog(action="DOC_REVIEWED", performed_by=str(user.id), metadata={"document_id": doc.document_id}).insert()
    return {"document": _serialize_doc(doc)}


@router.delete("/{document_id}")
async def delete_document(document_id: str, user: User = Depends(require_roles("citizen"))):
    doc = await DocumentRecord.find_one(DocumentRecord.document_id == document_id, DocumentRecord.is_deleted == False)
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found")
    if doc.owner_user_id != str(user.id):
        raise HTTPException(status_code=403, detail="Not authorized to delete this document")

    delete_encrypted_file(doc.storage_filename)
    doc.is_deleted = True
    doc.deleted_at = datetime.now(timezone.utc)
    await doc.save()

    await AuditLog(action="DOC_DELETED", performed_by=str(user.id), metadata={"document_id": doc.document_id}).insert()
    return {"deleted": True, "document_id": doc.document_id}
