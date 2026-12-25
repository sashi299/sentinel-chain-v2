"""Organization membership and role-assignment audit record."""

from datetime import datetime, timezone
from typing import Literal
from uuid import uuid4

from beanie import Document
from pydantic import Field


class OrgMembership(Document):
    membership_id: str = Field(default_factory=lambda: str(uuid4()))
    user_id: str
    org_id: str
    role_in_org: Literal["issuer_admin", "issuer_officer", "verifier_officer", "platform_admin"]
    status: Literal["active", "suspended"] = "active"
    assigned_by: str | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "org_memberships"
        indexes = ["user_id", "org_id", "status"]
