"""Issuer-signed Verifiable Credential document (strictly distinct from uploaded PDFs / AI drafts)."""

from datetime import datetime, timezone
from typing import Any, Literal
from uuid import uuid4

from beanie import Document
from pydantic import Field


class VerifiableCredential(Document):
    credential_id: str = Field(default_factory=lambda: str(uuid4()))
    credential_ref: str = ""  # opaque 0x-prefixed bytes32 ref for on-chain registry
    schema_id: str
    schema_version: str = "1.0.0"
    schema_ref: str = ""

    issuer_org_id: str
    issuer_org_ref: str = ""
    issuer_name: str
    issuer_did: str

    holder_user_id: str
    holder_ref: str

    source_document_id: str | None = None
    source_document_sha256: str | None = None
    claims: dict[str, Any] = Field(default_factory=dict)

    # W3C VC Data Model 2.0-aligned JSON envelope + cryptographic proof
    credential_json: dict[str, Any] = Field(default_factory=dict)
    key_id: str = ""
    signing_mode: Literal["env", "ephemeral_dev"] = "ephemeral_dev"
    pqc_signed: bool = False
    pqc_algorithm: str | None = None
    payload_hash: str = ""
    commitment_nonce: str = ""  # kept off-chain; NEVER published to blockchain
    commitment_hash: str = ""   # safe salted bytes32 hash for on-chain anchoring

    status: Literal["ACTIVE", "REVOKED"] = "ACTIVE"
    revoked_at: datetime | None = None
    revoked_by: str | None = None
    revocation_reason: str | None = None

    chain_status: Literal["NOT_ANCHORED", "PENDING", "ANCHORED", "FAILED"] = "NOT_ANCHORED"
    chain_network: str | None = None
    chain_tx_hash: str | None = None
    contract_address: str | None = None
    explorer_url: str | None = None

    valid_from: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    valid_until: datetime | None = None
    is_demo: bool = False
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "verifiable_credentials"
        indexes = ["credential_id", "credential_ref", "holder_user_id", "issuer_org_id", "schema_id", "status"]
