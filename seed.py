"""Seed synthetic development data for SENTINEL CHAIN (no real PII, no blockchain writes).

Run from SkillChain-main/:
  python seed.py          # idempotent; skips already-existing demo records
  python seed.py --reset  # wipes demo collections before seeding

Passwords:
  - Set DEMO_SEED_PASSWORD and DEMO_ADMIN_PASSWORD in your local .env or shell.
  - No universal admin password is hardcoded in source code. If DEMO_ADMIN_PASSWORD is unset,
    the platform_admin account is skipped. If DEMO_SEED_PASSWORD is unset, a random ephemeral
    password is generated and printed ONCE for local testing.
"""

import argparse
import asyncio
import os
import secrets
import sys
from datetime import datetime, timedelta, timezone

from colorama import Fore, Style
from passlib.context import CryptContext

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.core.database import init_db
from app.models.audit_log import AuditLog
from app.models.certificate import Certificate
from app.models.consent import PresentationToken, VerificationRequest
from app.models.credential_schema import CredentialSchema
from app.models.digilocker_sync import DigiLockerSync
from app.models.document_record import DocumentRecord
from app.models.fraud_alert import FraudAlert
from app.models.membership import OrgMembership
from app.models.organization import Organization, generate_org_ref
from app.models.user import User
from app.models.verifiable_credential import VerifiableCredential
from app.routers.credentials import ensure_default_schemas
from app.services.vc_service import create_signed_credential

_pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")


async def _ensure_org(org_name: str, org_type: str, status: str, allowed_schemas: list[str], desc: str) -> Organization:
    existing = await Organization.find_one(Organization.name == org_name)
    if existing:
        return existing
    org = Organization(
        name=org_name,
        org_type=org_type,
        status=status,
        allowed_schemas=allowed_schemas,
        description=desc,
        is_demo=True,
    )
    org.org_ref = generate_org_ref(org.org_id)
    await org.insert()
    return org


async def _ensure_user(name: str, email: str, password: str, role: str, org_id: str | None = None, institution_name: str | None = None) -> tuple[User, bool]:
    existing = await User.find_one(User.email == email)
    if existing:
        return existing, False
    u = User(
        name=name,
        email=email,
        hashed_password=_pwd.hash(password),
        role=role,
        org_id=org_id,
        institution_name=institution_name,
        is_demo=True,
    )
    await u.insert()
    if org_id:
        role_in_org = (
            "platform_admin" if role == "platform_admin" else "issuer_officer" if role in ("issuer", "institute") else "verifier_officer"
        )
        await OrgMembership(user_id=str(u.id), org_id=org_id, role_in_org=role_in_org, assigned_by=str(u.id)).insert()
    return u, True


async def run(reset: bool = False) -> None:
    await init_db()

    if reset:
        for model in (User, Organization, OrgMembership, CredentialSchema, VerifiableCredential, DocumentRecord, VerificationRequest, PresentationToken, Certificate, AuditLog, FraudAlert, DigiLockerSync):
            await model.find_all().delete()

    await ensure_default_schemas()

    seed_pw = os.getenv("DEMO_SEED_PASSWORD", "").strip()
    generated_seed_pw = False
    if not seed_pw:
        seed_pw = secrets.token_urlsafe(12)
        generated_seed_pw = True

    issuer_org = await _ensure_org(
        "Demo National Institute of Technology",
        "issuer",
        "active",
        ["academic_qualification_v1", "scholarship_eligibility_v1", "vocational_certificate_v1"],
        "DEMO synthetic university issuer for local testing.",
    )
    suspended_org = await _ensure_org(
        "Demo Suspended College",
        "issuer",
        "suspended",
        ["academic_qualification_v1"],
        "DEMO suspended issuer to demonstrate trust enforcement.",
    )
    verifier_org = await _ensure_org(
        "Demo Scholarship Portal",
        "verifier",
        "active",
        [],
        "DEMO verifier organization requesting minimal claims.",
    )

    citizen, _ = await _ensure_user("Aarav Demo Citizen", "citizen@sentinel.demo", seed_pw, "citizen")
    issuer_user, _ = await _ensure_user("Demo Issuer Officer", "issuer@sentinel.demo", seed_pw, "issuer", org_id=issuer_org.org_id, institution_name=issuer_org.name)
    await _ensure_user("Suspended Issuer User", "suspended@sentinel.demo", seed_pw, "issuer", org_id=suspended_org.org_id, institution_name=suspended_org.name)
    await _ensure_user("Demo Verifier Officer", "verifier@sentinel.demo", seed_pw, "verifier", org_id=verifier_org.org_id, institution_name=verifier_org.name)

    admin_pw = os.getenv("DEMO_ADMIN_PASSWORD", "").strip()
    if admin_pw:
        await _ensure_user("Sentinel Platform Admin", "admin@sentinel.demo", admin_pw, "platform_admin")
    else:
        print(Fore.YELLOW + "Skipped admin@sentinel.demo (set DEMO_ADMIN_PASSWORD env var to create local admin)." + Style.RESET_ALL)

    existing_vc = await VerifiableCredential.find_one(VerifiableCredential.holder_user_id == str(citizen.id))
    if existing_vc is None:
        schema = await CredentialSchema.find_one(CredentialSchema.schema_id == "academic_qualification_v1")
        if schema:
            vc = await create_signed_credential(
                org=issuer_org,
                schema=schema,
                holder_user_id=str(citizen.id),
                holder_ref=citizen.holder_ref,
                claims={
                    "program": "B.Tech Computer Science (Synthetic)",
                    "institution": issuer_org.name,
                    "graduation_year": 2026,
                    "cgpa": 8.92,
                    "honors": "First Class with Distinction",
                },
                valid_until=datetime.now(timezone.utc) + timedelta(days=365),
                is_demo=True,
            )
            await vc.insert()
            await AuditLog(
                action="VC_ISSUED",
                certificate_id=vc.credential_id,
                performed_by=str(issuer_user.id),
                org_id=issuer_org.org_id,
                metadata={"seed_demo": True, "schema_id": vc.schema_id},
            ).insert()

    print(Fore.GREEN + "Sentinel Chain synthetic seed complete (no PII, no fake on-chain tx)." + Style.RESET_ALL)
    if generated_seed_pw:
        print(Fore.CYAN + f"Generated ephemeral password for demo accounts: {seed_pw}" + Style.RESET_ALL)
    else:
        print(Fore.CYAN + "Used DEMO_SEED_PASSWORD from environment for demo accounts." + Style.RESET_ALL)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed Sentinel Chain synthetic development data")
    parser.add_argument("--reset", action="store_true", help="Delete existing documents before seeding")
    args = parser.parse_args()
    asyncio.run(run(reset=args.reset))
