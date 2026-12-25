"""Local-only Guided Demo session helper (NEVER enabled in production, NEVER grants platform_admin).

Provisions three separate synthetic demo accounts backed by real MongoDB records,
real bcrypt passwords (ephemeral random per process, never hardcoded or exposed),
and real JWT tokens so every Guided Demo step exercises genuine backend auth,
RBAC, AES-256-GCM encryption, Hybrid Ed25519 + ML-DSA-44 signing, selective QR
sharing, replay blocking (409), and revocation (REVOKED).
"""

from __future__ import annotations

import secrets
from typing import Literal

from fastapi import APIRouter, HTTPException, status
from passlib.context import CryptContext
from pydantic import BaseModel

from app.core.config import settings
from app.middleware.role_guard import canonical_role
from app.models.membership import OrgMembership
from app.models.organization import Organization, generate_org_ref
from app.models.user import User
from app.routers.auth import _to_public
from app.routers.credentials import ensure_default_schemas
from app.schemas.auth_schemas import TokenResponse
from app.utils.jwt_utils import create_access_token

router = APIRouter(prefix="/api/demo", tags=["guided-demo"])

_pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")

DEMO_ACCOUNTS: dict[str, dict[str, str]] = {
    "citizen": {
        "name": "Aarav Demo Citizen",
        "email": "guided.citizen@sentinel.demo",
        "role": "citizen",
    },
    "issuer": {
        "name": "Demo University Registrar",
        "email": "guided.issuer@sentinel.demo",
        "role": "issuer",
        "org_name": "Guided Demo National University",
        "org_type": "issuer",
    },
    "verifier": {
        "name": "Demo Scholarship Verifier",
        "email": "guided.verifier@sentinel.demo",
        "role": "verifier",
        "org_name": "Guided Demo Scholarship Board",
        "org_type": "verifier",
    },
}


class DemoSessionBody(BaseModel):
    role: Literal["citizen", "issuer", "verifier"]


def _ensure_demo_enabled() -> None:
    if not settings.ENABLE_GUIDED_DEMO:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Guided Demo mode is disabled in this environment",
        )


async def _ensure_org(name: str, org_type: str, allowed_schemas: list[str]) -> Organization:
    org = await Organization.find_one({"name": name})
    if org is None:
        org = Organization(
            name=name,
            org_type=org_type,
            status="active",
            allowed_schemas=allowed_schemas,
            description="Synthetic Guided Demo organization (local demo only).",
            is_demo=True,
        )
        org.org_ref = generate_org_ref(org.org_id)
        await org.insert()
    return org


async def _ensure_demo_user(role_key: str) -> User:
    spec = DEMO_ACCOUNTS[role_key]
    await ensure_default_schemas()

    org_id = None
    org_name = spec.get("org_name")
    if org_name:
        schemas = (
            ["academic_qualification_v1", "scholarship_eligibility_v1", "vocational_certificate_v1"]
            if spec["org_type"] == "issuer"
            else []
        )
        org = await _ensure_org(org_name, spec["org_type"], schemas)
        org_id = org.org_id

    user = await User.find_one({"email": spec["email"]})
    if user is None:
        # Random ephemeral bcrypt password — never hardcoded in source or exposed.
        random_pw = secrets.token_urlsafe(24)
        user = User(
            name=spec["name"],
            email=spec["email"],
            hashed_password=_pwd.hash(random_pw),
            role=spec["role"],
            org_id=org_id,
            institution_name=org_name,
            is_active=True,
            is_demo=True,
        )
        await user.insert()
        if org_id:
            await OrgMembership(
                user_id=str(user.id),
                org_id=org_id,
                role_in_org="issuer_officer" if role_key == "issuer" else "verifier_officer",
                assigned_by=str(user.id),
            ).insert()
    return user


@router.get("/status")
async def demo_status():
    return {
        "enabled": bool(settings.ENABLE_GUIDED_DEMO),
        "available_roles": ["citizen", "issuer", "verifier"],
        "admin_excluded": True,
        "note": "Issues real JWT tokens for separate synthetic MongoDB accounts. Disabled when ENABLE_GUIDED_DEMO=false.",
    }


@router.post("/session", response_model=TokenResponse)
async def create_demo_session(body: DemoSessionBody):
    """Switch into one of the three isolated synthetic demo accounts using a real JWT."""
    _ensure_demo_enabled()
    user = await _ensure_demo_user(body.role)
    norm_role = canonical_role(user.role)
    token = create_access_token(
        str(user.id),
        {"role": user.role, "canonical_role": norm_role, "org_id": getattr(user, "org_id", None)},
    )
    return TokenResponse(access_token=token, user=_to_public(user))
