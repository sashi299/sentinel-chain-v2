"""Role-based access and active-organization enforcement dependencies."""

from typing import Annotated

from fastapi import Depends, HTTPException, status

from app.middleware.auth_middleware import get_current_user
from app.models.organization import Organization
from app.models.user import User

# Backward-compatible role alias map (SkillChain <-> Sentinel Chain)
ROLE_ALIASES: dict[str, str] = {
    "learner": "citizen",
    "citizen": "citizen",
    "institute": "issuer",
    "issuer": "issuer",
    "verifier": "verifier",
    "platform_admin": "platform_admin",
}


def canonical_role(role: str) -> str:
    return ROLE_ALIASES.get(role, role)


def is_citizen(user: User) -> bool:
    return canonical_role(user.role) == "citizen"


def is_issuer(user: User) -> bool:
    return canonical_role(user.role) == "issuer"


def is_verifier(user: User) -> bool:
    return canonical_role(user.role) == "verifier"


def is_platform_admin(user: User) -> bool:
    return canonical_role(user.role) == "platform_admin"


def require_roles(*allowed: str):
    """Factory: FastAPI Depends() checking normalized role aliases."""
    allowed_canonical = {canonical_role(r) for r in allowed}

    async def _guard(user: Annotated[User, Depends(get_current_user)]) -> User:
        if not getattr(user, "is_active", True):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is suspended",
            )
        if canonical_role(user.role) not in allowed_canonical:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this action",
            )
        return user

    return _guard


async def require_active_org(user: User, expected_type: str | None = None, schema_id: str | None = None) -> Organization:
    """Ensure the user belongs to an ACTIVE organization (and is authorized for schema_id if provided)."""
    if not user.org_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User is not linked to an authorized organization",
        )
    org = await Organization.find_one({"org_id": user.org_id})
    if org is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Organization not found",
        )
    if org.status != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Organization is {org.status}; only active organizations may perform this action",
        )
    if expected_type and org.org_type != expected_type:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Organization type '{org.org_type}' cannot perform '{expected_type}' actions",
        )
    if schema_id and schema_id not in (org.allowed_schemas or []):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Organization is not authorized to issue schema '{schema_id}'",
        )
    return org
