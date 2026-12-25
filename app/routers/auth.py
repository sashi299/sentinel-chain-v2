"""Registration, login, and current user profile (SkillChain + Sentinel Chain roles)."""

from hashlib import sha256

from fastapi import APIRouter, Depends, HTTPException, status
from passlib.context import CryptContext

from app.middleware.auth_middleware import get_current_user
from app.middleware.role_guard import canonical_role
from app.models.audit_log import AuditLog
from app.models.membership import OrgMembership
from app.models.organization import Organization, generate_org_ref
from app.models.user import User
from app.schemas.auth_schemas import LoginBody, MeResponse, RegisterBody, TokenResponse, UserPublic
from app.utils.jwt_utils import create_access_token

router = APIRouter(prefix="/api/auth", tags=["auth"])

_pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")


def _hash_password(password: str) -> str:
    return _pwd.hash(password)


def _verify_password(plain: str, hashed: str) -> bool:
    return _pwd.verify(plain, hashed)


def _to_public(user: User) -> UserPublic:
    return UserPublic(
        id=str(user.id),
        name=user.name,
        email=user.email,
        role=user.role,
        canonical_role=canonical_role(user.role),
        did="did:sentinel:" + sha256(str(user.id).encode()).hexdigest()[:32],
        holder_ref=getattr(user, "holder_ref", None),
        wallet_address=user.wallet_address,
        institution_name=user.institution_name,
        org_id=getattr(user, "org_id", None),
        is_demo=bool(getattr(user, "is_demo", False)),
        created_at=user.created_at,
    )


@router.post("/register", response_model=TokenResponse)
async def register(body: RegisterBody):
    existing = await User.find_one(User.email == body.email)
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")

    norm_role = canonical_role(body.role)
    org_name = body.organization_name or body.institution_name

    if norm_role == "issuer" and not org_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="institution_name (or organization_name) is required for issuer accounts",
        )

    org_id = None
    if norm_role in ("issuer", "verifier") and org_name:
        # Newly self-registered organizations start as PENDING until approved by a platform admin.
        org = Organization(
            name=org_name,
            org_type="issuer" if norm_role == "issuer" else "verifier",
            status="pending",
            allowed_schemas=[],
            contact_email=body.email,
        )
        org.org_ref = generate_org_ref(org.org_id)
        await org.insert()
        org_id = org.org_id

    user = User(
        name=body.name,
        email=body.email,
        hashed_password=_hash_password(body.password),
        role=body.role,
        institution_name=org_name,
        org_id=org_id,
    )
    await user.insert()

    if org_id:
        await OrgMembership(
            user_id=str(user.id),
            org_id=org_id,
            role_in_org="issuer_admin" if norm_role == "issuer" else "verifier_officer",
            assigned_by=str(user.id),
        ).insert()

    await AuditLog(
        action="USER_REGISTERED",
        performed_by=str(user.id),
        metadata={"role": norm_role, "org_id": org_id},
    ).insert()

    token = create_access_token(str(user.id), {"role": user.role, "canonical_role": norm_role, "org_id": org_id})
    return TokenResponse(access_token=token, user=_to_public(user))


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginBody):
    user = await User.find_one(User.email == body.email)
    if user is None or not _verify_password(body.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    if not getattr(user, "is_active", True):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended")

    norm_role = canonical_role(user.role)
    token = create_access_token(str(user.id), {"role": user.role, "canonical_role": norm_role, "org_id": getattr(user, "org_id", None)})
    return TokenResponse(access_token=token, user=_to_public(user))


@router.get("/me", response_model=MeResponse)
async def me(user: User = Depends(get_current_user)):
    return MeResponse(user=_to_public(user))
