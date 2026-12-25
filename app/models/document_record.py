"""Uploaded source document and AI-extracted draft record (NOT an issuer-verified credential)."""

from datetime import datetime, timezone
from typing import Any, Literal
from uuid import uuid4

from beanie import Document
from pydantic import Field


class DocumentRecord(Document):
    document_id: str = Field(default_factory=lambda: str(uuid4()))
    owner_user_id: str
    original_filename: str
    storage_filename: str
    mime_type: str
    size_bytes: int
    sha256_hash: str
    encryption_algorithm: str = "AES-256-GCM"
    encryption_mode: Literal["env", "ephemeral_dev"] = "ephemeral_dev"
    malware_scan_status: Literal["NOT_CONFIGURED", "CLEAN", "FLAGGED"] = "NOT_CONFIGURED"

    # AI-assisted classification & extraction (NEVER proof of authenticity)
    classification: str = "unknown"
    classification_confidence: float = 0.0
    ocr_provider: str = "unavailable"
    extracted_text_preview: str = ""
    extracted_fields: list[dict[str, Any]] = Field(default_factory=list)
    human_reviewed_fields: dict[str, Any] = Field(default_factory=dict)

    review_status: Literal[
        "EXTRACTED",
        "NEEDS_REVIEW",
        "POSSIBLE_ANOMALY",
        "VERIFIED_BY_ISSUER",
    ] = "NEEDS_REVIEW"
    anomaly_score: float = 0.0  # Heuristic review indicator ONLY (0.0-1.0); NOT proof of fraud
    anomaly_flags: list[dict[str, Any]] = Field(default_factory=list)
    advanced_forgery_detection: str = "NOT INTEGRATED (rule-based heuristics only)"

    reviewed_by: str | None = None
    reviewed_at: datetime | None = None
    is_deleted: bool = False
    deleted_at: datetime | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "documents"
        indexes = ["document_id", "owner_user_id", "sha256_hash", "review_status", "is_deleted"]
