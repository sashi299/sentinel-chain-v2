"""AI service assistant routes (consent-gated, deterministic rule engine)."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.middleware.role_guard import require_roles
from app.models.document_record import DocumentRecord
from app.models.user import User
from app.models.verifiable_credential import VerifiableCredential
from app.services.assistant_service import WORKFLOW_TEMPLATES, build_checklist

router = APIRouter(prefix="/api/assistant", tags=["assistant"])


class ChecklistRequestBody(BaseModel):
    query: str = Field(default="", max_length=300)
    workflow_id: str | None = None
    include_credential_metadata: bool = False
    include_document_metadata: bool = False


@router.get("/workflows")
async def list_workflows():
    return {
        "workflows": [
            {
                "workflow_id": w["workflow_id"],
                "version": w["version"],
                "title": w["title"],
                "description": w["description"],
                "is_demo": w["is_demo"],
                "requirement_count": len(w["requirements"]),
            }
            for w in WORKFLOW_TEMPLATES.values()
        ]
    }


@router.post("/checklist")
async def generate_checklist(body: ChecklistRequestBody, user: User = Depends(require_roles("citizen"))):
    cred_meta: list[dict] = []
    doc_meta: list[dict] = []

    if body.include_credential_metadata:
        vcs = await VerifiableCredential.find(VerifiableCredential.holder_user_id == str(user.id)).to_list()
        cred_meta = [
            {
                "credential_id": v.credential_id,
                "schema_id": v.schema_id,
                "status": v.status,
                "valid_until": v.valid_until.isoformat() if v.valid_until else None,
            }
            for v in vcs
        ]

    if body.include_document_metadata:
        docs = await DocumentRecord.find(
            DocumentRecord.owner_user_id == str(user.id),
            DocumentRecord.is_deleted == False,
        ).to_list()
        doc_meta = [
            {
                "document_id": d.document_id,
                "classification": d.classification,
                "review_status": d.review_status,
            }
            for d in docs
        ]

    result = build_checklist(
        query=body.query,
        workflow_id=body.workflow_id,
        credential_metadata=cred_meta,
        document_metadata=doc_meta,
    )
    result["metadata_consent"] = {
        "credential_metadata_read": body.include_credential_metadata,
        "document_metadata_read": body.include_document_metadata,
    }
    return result
