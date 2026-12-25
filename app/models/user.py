"""User document — citizens/holders, issuers/institutes, verifiers, and platform admins."""

from datetime import datetime, timezone
from hashlib import sha256
from typing import Literal
from uuid import uuid4

from beanie import Document
from pydantic import EmailStr, Field

UserRole = Literal["citizen", "learner", "issuer", "institute", "verifier", "platform_admin"]


def generate_holder_ref() -> str:
    """Create a random opaque holder reference (never derived from PII)."""
    return "did:sentinel:holder:" + sha256(str(uuid4()).encode("utf-8")).hexdigest()[:24]


class User(Document):
    name: str
    email: EmailStr
    hashed_password: str
    role: UserRole = "citizen"
    holder_ref: str = Field(default_factory=generate_holder_ref)
    wallet_address: str | None = None
    institution_name: str | None = None
    org_id: str | None = None
    is_active: bool = True
    is_demo: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "users"
        indexes = ["email", "org_id", "holder_ref"]
