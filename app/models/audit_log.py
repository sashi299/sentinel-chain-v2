"""Audit trail for issuance, verification, revocation, consent, documents, admin, and fraud scans."""

from datetime import datetime, timezone
from typing import Any

from beanie import Document
from pydantic import Field


class AuditLog(Document):
    action: str
    certificate_id: str | None = None
    performed_by: str | None = None
    org_id: str | None = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    metadata: dict[str, Any] = Field(default_factory=dict)

    class Settings:
        name = "audit_logs"
        indexes = ["action", "timestamp", "certificate_id", "org_id"]
