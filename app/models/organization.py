"""Organization model for authorized issuers, verifiers, and trust authorities."""

from datetime import datetime, timezone
from hashlib import sha256
from typing import Literal
from uuid import uuid4

from beanie import Document
from pydantic import Field


def generate_org_ref(org_id: str) -> str:
    """Derive a non-identifying opaque reference for on-chain registry entries."""
    return "0x" + sha256(f"sentinel-org:{org_id}".encode("utf-8")).hexdigest()


class Organization(Document):
    org_id: str = Field(default_factory=lambda: str(uuid4()))
    org_ref: str = ""
    name: str
    org_type: Literal["issuer", "verifier", "authority"]
    status: Literal["pending", "active", "suspended"] = "pending"
    allowed_schemas: list[str] = Field(default_factory=list)
    wallet_address: str | None = None
    key_id: str | None = None
    public_key_pem: str | None = None
    pqc_public_key_b64: str | None = None
    pqc_algorithm: str | None = None
    contact_email: str | None = None
    description: str | None = None
    is_demo: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "organizations"
        indexes = ["org_id", "org_ref", "status", "org_type"]
