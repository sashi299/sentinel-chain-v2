"""Request/response models for authentication."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field

SelfRegisterRole = Literal["citizen", "learner", "issuer", "institute", "verifier"]
PublicRole = Literal["citizen", "learner", "issuer", "institute", "verifier", "platform_admin"]


class RegisterBody(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: SelfRegisterRole = "citizen"
    institution_name: str | None = None
    organization_name: str | None = None


class LoginBody(BaseModel):
    email: EmailStr
    password: str


class UserPublic(BaseModel):
    id: str
    name: str
    email: EmailStr
    role: PublicRole
    canonical_role: str | None = None
    did: str | None = None
    holder_ref: str | None = None
    wallet_address: str | None = None
    institution_name: str | None = None
    org_id: str | None = None
    is_demo: bool = False
    created_at: datetime

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class MeResponse(BaseModel):
    user: UserPublic
