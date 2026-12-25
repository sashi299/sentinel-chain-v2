"""Platform administration routes: organization registry, role management, and audit logs.

NOTE: platform_admin manages organizations, issuer trust, schemas, and system health.
By design, platform_admin does NOT gain automatic access to citizen document contents.
"""

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.config import settings
from app.middleware.role_guard import canonical_role, require_roles
from app.models.audit_log import AuditLog
from app.models.membership import OrgMembership
from app.models.organization import Organization, generate_org_ref
from app.models.user import User

router = APIRouter(prefix="/api/admin", tags=["admin"])

_admin = Depends(require_roles("platform_admin"))


class CreateOrgBody(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    org_type: Literal["issuer", "verifier", "authority"]
    status: Literal["pending", "active", "suspended"] = "pending"
    allowed_schemas: list[str] = Field(default_factory=list)
    contact_email: str | None = None
    description: str | None = None
    wallet_address: str | None = None
    is_demo: bool = False


class UpdateOrgStatusBody(BaseModel):
    status: Literal["pending", "active", "suspended"]
    reason: str | None = None


class UpdateOrgSchemasBody(BaseModel):
    allowed_schemas: list[str]


class UpdateUserRoleBody(BaseModel):
    role: Literal["citizen", "learner", "issuer", "institute", "verifier", "platform_admin"]
    org_id: str | None = None
    is_active: bool = True


def _serialize_org(org: Organization) -> dict:
    return {
        "org_id": org.org_id,
        "org_ref": org.org_ref,
        "name": org.name,
        "org_type": org.org_type,
        "status": org.status,
        "allowed_schemas": org.allowed_schemas,
        "wallet_address": org.wallet_address,
        "key_id": org.key_id,
        "has_public_key": bool(org.public_key_pem),
        "contact_email": org.contact_email,
        "description": org.description,
        "is_demo": org.is_demo,
        "created_at": org.created_at.isoformat(),
        "updated_at": org.updated_at.isoformat(),
    }


@router.get("/organizations")
async def list_organizations(user: User = _admin):
    orgs = await Organization.find_all().to_list()
    return {"organizations": [_serialize_org(o) for o in orgs]}


@router.post("/organizations", status_code=status.HTTP_201_CREATED)
async def create_organization(body: CreateOrgBody, user: User = _admin):
    org = Organization(
        name=body.name,
        org_type=body.org_type,
        status=body.status,
        allowed_schemas=body.allowed_schemas,
        contact_email=body.contact_email,
        description=body.description,
        wallet_address=body.wallet_address,
        is_demo=body.is_demo,
    )
    org.org_ref = generate_org_ref(org.org_id)
    await org.insert()

    await AuditLog(
        action="ORG_CREATED",
        performed_by=str(user.id),
        org_id=org.org_id,
        metadata={"name": org.name, "org_type": org.org_type, "status": org.status},
    ).insert()
    return {"organization": _serialize_org(org)}


@router.patch("/organizations/{org_id}/status")
async def update_organization_status(org_id: str, body: UpdateOrgStatusBody, user: User = _admin):
    org = await Organization.find_one(Organization.org_id == org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="Organization not found")

    prev = org.status
    org.status = body.status
    org.updated_at = datetime.now(timezone.utc)
    await org.save()

    await AuditLog(
        action="ORG_STATUS_UPDATED",
        performed_by=str(user.id),
        org_id=org.org_id,
        metadata={"previous_status": prev, "new_status": body.status, "reason": body.reason},
    ).insert()
    return {"organization": _serialize_org(org)}


@router.patch("/organizations/{org_id}/schemas")
async def update_organization_schemas(org_id: str, body: UpdateOrgSchemasBody, user: User = _admin):
    org = await Organization.find_one(Organization.org_id == org_id)
    if org is None:
        raise HTTPException(status_code=404, detail="Organization not found")

    org.allowed_schemas = sorted(set(body.allowed_schemas))
    org.updated_at = datetime.now(timezone.utc)
    await org.save()

    await AuditLog(
        action="ORG_SCHEMAS_UPDATED",
        performed_by=str(user.id),
        org_id=org.org_id,
        metadata={"allowed_schemas": org.allowed_schemas},
    ).insert()
    return {"organization": _serialize_org(org)}


@router.get("/users")
async def list_users(user: User = _admin):
    users = await User.find_all().to_list()
    return {
        "users": [
            {
                "id": str(u.id),
                "name": u.name,
                "email": u.email,
                "role": u.role,
                "canonical_role": canonical_role(u.role),
                "org_id": getattr(u, "org_id", None),
                "is_active": bool(getattr(u, "is_active", True)),
                "is_demo": bool(getattr(u, "is_demo", False)),
                "created_at": u.created_at.isoformat(),
            }
            for u in users
        ]
    }


@router.patch("/users/{user_id}/role")
async def update_user_role(user_id: str, body: UpdateUserRoleBody, user: User = _admin):
    target = await User.get(user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")

    if body.org_id:
        org = await Organization.find_one(Organization.org_id == body.org_id)
        if org is None:
            raise HTTPException(status_code=404, detail="Target organization not found")

    prev_role = target.role
    target.role = body.role
    target.org_id = body.org_id
    target.is_active = body.is_active
    await target.save()

    if body.org_id:
        norm = canonical_role(body.role)
        role_in_org = (
            "platform_admin"
            if norm == "platform_admin"
            else "issuer_officer"
            if norm == "issuer"
            else "verifier_officer"
        )
        await OrgMembership(
            user_id=str(target.id),
            org_id=body.org_id,
            role_in_org=role_in_org,
            assigned_by=str(user.id),
        ).insert()

    await AuditLog(
        action="ROLE_UPDATED",
        performed_by=str(user.id),
        org_id=body.org_id,
        metadata={"target_user_id": str(target.id), "previous_role": prev_role, "new_role": body.role, "is_active": body.is_active},
    ).insert()
    return {"user_id": str(target.id), "role": target.role, "org_id": target.org_id, "is_active": target.is_active}


@router.get("/audit-logs")
async def list_audit_logs(limit: int = 100, user: User = _admin):
    safe_limit = max(1, min(limit, 500))
    logs = await AuditLog.find().sort(-AuditLog.timestamp).limit(safe_limit).to_list()
    return {
        "logs": [
            {
                "action": l.action,
                "certificate_id": l.certificate_id,
                "performed_by": l.performed_by,
                "org_id": getattr(l, "org_id", None),
                "timestamp": l.timestamp.isoformat(),
                "metadata": l.metadata,
            }
            for l in logs
        ]
    }


@router.get("/health")
async def admin_system_health(user: User = _admin):
    from app.core.database import get_client
    from app.models.verifiable_credential import VerifiableCredential
    from app.services.blockchain_service import blockchain_service
    from app.services.connectors.digilocker_connector import digilocker_connector
    from app.services.encryption_service import get_encryption_status
    from app.services.ipfs_service import ipfs_service
    from app.services.pqc_service import get_pqc_status

    mongo_connected = False
    last_tx = None
    try:
        pong = await get_client().admin.command("ping")
        mongo_connected = pong.get("ok") == 1
        anchored = await VerifiableCredential.find(
            {"chain_status": "ANCHORED", "chain_tx_hash": {"$ne": None}}
        ).sort(-VerifiableCredential.created_at).limit(1).to_list()
        if anchored:
            last_tx = {
                "tx_hash": anchored[0].chain_tx_hash,
                "contract_address": getattr(anchored[0], "contract_address", None),
                "explorer_url": getattr(anchored[0], "explorer_url", None),
                "network": anchored[0].chain_network,
            }
    except Exception:
        mongo_connected = False

    rpc_status = await blockchain_service.probe_rpc()
    enc_status = get_encryption_status()
    pqc_status = get_pqc_status()
    dl_status = await digilocker_connector.get_status()

    return {
        "mongo_connected": mongo_connected,
        "document_storage_mode": ipfs_service.storage_mode,
        "is_real_ipfs": ipfs_service.storage_mode == "PINATA_LIVE",
        "encryption_service": enc_status,
        "vc_signing_key": {
            "mode": "env" if bool(settings.VC_SIGNING_PRIVATE_KEY_B64) else "ephemeral_dev",
            "key_id": settings.VC_SIGNING_KEY_ID,
            "classical_algorithm": pqc_status["classical_algorithm"],
            "post_quantum_algorithm": pqc_status["post_quantum_algorithm"],
            "hybrid_mode": pqc_status["hybrid_mode"],
        },
        "polygon_rpc": rpc_status,
        "polygon_chain_id": settings.POLYGON_CHAIN_ID,
        "smart_contract_deployment": {
            "deployed": bool(settings.CONTRACT_ADDRESS),
            "contract_address": settings.CONTRACT_ADDRESS or None,
            "signer_configured": bool(settings.PRIVATE_KEY),
            "registry_ready": blockchain_service.registry_ready(),
        },
        "last_confirmed_tx": last_tx,
        "digilocker_status": {
            "status": dl_status["status"],
            "is_live_integration": dl_status["is_live_integration"],
        },
        "external_ai_provider": {
            "status": "Not Configured",
            "is_live_integration": False,
            "mode": "local_deterministic_rules",
        },
        "blockchain_ready": blockchain_service.registry_ready(),
        "ipfs_configured": bool(ipfs_service.auth),
        "read_only_mode": not bool(settings.PRIVATE_KEY),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
