"""Consent, verification request, and short-lived presentation token models."""

from datetime import datetime, timezone
from typing import Any, Literal
from uuid import uuid4

from beanie import Document
from pydantic import Field


class VerificationRequest(Document):
    request_id: str = Field(default_factory=lambda: str(uuid4()))
    verifier_org_id: str
    verifier_org_name: str
    verifier_user_id: str
    holder_user_id: str
    holder_email: str
    schema_id: str
    requested_claims: list[str] = Field(default_factory=list)
    purpose: str
    status: Literal["PENDING", "APPROVED", "DENIED", "CANCELLED", "EXPIRED"] = "PENDING"
    credential_id: str | None = None
    approved_claims: list[str] = Field(default_factory=list)
    expires_at: datetime
    decided_at: datetime | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "verification_requests"
        indexes = ["request_id", "holder_user_id", "verifier_org_id", "status", "expires_at"]


class PresentationToken(Document):
    presentation_id: str = Field(default_factory=lambda: str(uuid4()))
    token_hash: str  # SHA-256 of opaque random URL-safe token (raw token never stored!)
    request_id: str
    holder_user_id: str
    verifier_org_id: str
    credential_id: str
    disclosed_claims: dict[str, Any] = Field(default_factory=dict)
    disclosure_mode: Literal["minimum_claims_server_enforced"] = "minimum_claims_server_enforced"
    max_uses: int = 1
    use_count: int = 0
    revoked: bool = False
    expires_at: datetime
    last_used_at: datetime | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "presentation_tokens"
        indexes = ["token_hash", "request_id", "holder_user_id", "verifier_org_id", "expires_at"]
