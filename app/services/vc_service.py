"""Verifiable Credential validation, signing, and verification service."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.models.credential_schema import CredentialSchema, generate_schema_ref
from app.models.organization import Organization
from app.models.verifiable_credential import VerifiableCredential
from app.services.pqc_service import (
    PQC_ALGORITHM,
    PQC_PROOF_TYPE,
    get_or_create_pqc_keypair,
    sign_pqc_bytes,
    verify_pqc_bytes,
)
from app.services.vc_crypto_service import (
    build_credential_ref,
    build_salted_commitment,
    canonical_json_bytes,
    export_public_key_pem,
    generate_nonce,
    get_or_create_issuer_key,
    sign_payload,
    verify_signature,
)


def _check_type(value: Any, expected: str) -> bool:
    if expected == "str":
        return isinstance(value, str) and len(value.strip()) > 0
    if expected == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    if expected == "bool":
        return isinstance(value, bool)
    return True


def validate_claims_against_schema(claims: dict[str, Any], schema: CredentialSchema) -> tuple[bool, list[str]]:
    errors: list[str] = []
    if not isinstance(claims, dict):
        return False, ["claims must be an object"]

    allowed = set(schema.required_fields) | set(schema.optional_fields)
    for req in schema.required_fields:
        if req not in claims or claims[req] is None or (isinstance(claims[req], str) and not claims[req].strip()):
            errors.append(f"Missing required claim: {req}")

    for key, val in claims.items():
        if allowed and key not in allowed:
            errors.append(f"Unexpected claim not in schema '{schema.schema_id}': {key}")
            continue
        expected_type = schema.field_types.get(key)
        if expected_type and val is not None and not _check_type(val, expected_type):
            errors.append(f"Claim '{key}' must be of type {expected_type}")

    return len(errors) == 0, errors


def build_canonical_payload(
    *,
    credential_id: str,
    schema_id: str,
    schema_version: str,
    issuer_did: str,
    holder_ref: str,
    claims: dict[str, Any],
    valid_from_iso: str,
    valid_until_iso: str | None,
    source_document_sha256: str | None = None,
) -> dict[str, Any]:
    """Build the W3C VC Data Model 2.0-aligned unsigned credential payload."""
    payload: dict[str, Any] = {
        "@context": [
            "https://www.w3.org/ns/credentials/v2",
            f"https://sentinelchain.local/schemas/{schema_id}/{schema_version}",
        ],
        "id": f"urn:uuid:{credential_id}",
        "type": ["VerifiableCredential", schema_id],
        "issuer": {"id": issuer_did},
        "validFrom": valid_from_iso,
        "credentialSchema": {
            "id": f"sentinel:schema:{schema_id}:{schema_version}",
            "type": "SentinelJsonSchema2026",
        },
        "credentialSubject": {
            "id": holder_ref,
            **claims,
        },
        "credentialStatus": {
            "id": f"sentinel:status:{credential_id}",
            "type": "SentinelRegistryStatus",
        },
    }
    if valid_until_iso:
        payload["validUntil"] = valid_until_iso
    if source_document_sha256:
        payload["evidence"] = [
            {
                "type": "DocumentSha256Digest",
                "digestAlgorithm": "SHA-256",
                "digestValue": source_document_sha256,
            }
        ]
    return payload


def extract_unsigned_payload(envelope: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in envelope.items() if k not in ("proof", "pqcProof")}


async def create_signed_credential(
    *,
    org: Organization,
    schema: CredentialSchema,
    holder_user_id: str,
    holder_ref: str,
    claims: dict[str, Any],
    valid_until: datetime | None = None,
    source_document_id: str | None = None,
    source_document_sha256: str | None = None,
    is_demo: bool = False,
) -> VerifiableCredential:
    ok, errors = validate_claims_against_schema(claims, schema)
    if not ok:
        raise ValueError("; ".join(errors))

    key_id, priv_key, signing_mode = get_or_create_issuer_key(org.org_id)
    pqc_pub_b64, pqc_sk_bytes, _ = get_or_create_pqc_keypair(org.org_id)
    org_dirty = False
    if not org.public_key_pem or org.key_id != key_id:
        org.public_key_pem = export_public_key_pem(priv_key)
        org.key_id = key_id
        org_dirty = True
    if getattr(org, "pqc_public_key_b64", None) != pqc_pub_b64:
        org.pqc_public_key_b64 = pqc_pub_b64
        org.pqc_algorithm = PQC_ALGORITHM
        org_dirty = True
    if org_dirty:
        org.updated_at = datetime.now(timezone.utc)
        await org.save()

    vc = VerifiableCredential(
        schema_id=schema.schema_id,
        schema_version=schema.version,
        schema_ref=schema.schema_ref or generate_schema_ref(schema.schema_id, schema.version),
        issuer_org_id=org.org_id,
        issuer_org_ref=org.org_ref,
        issuer_name=org.name,
        issuer_did=f"did:sentinel:org:{org.org_id}",
        holder_user_id=holder_user_id,
        holder_ref=holder_ref,
        source_document_id=source_document_id,
        source_document_sha256=source_document_sha256,
        claims=claims,
        valid_until=valid_until,
        is_demo=is_demo,
        key_id=key_id,
        signing_mode=signing_mode,
    )
    vc.credential_ref = build_credential_ref(vc.credential_id)

    valid_from_iso = vc.valid_from.replace(tzinfo=timezone.utc).isoformat()
    valid_until_iso = vc.valid_until.replace(tzinfo=timezone.utc).isoformat() if vc.valid_until else None

    unsigned = build_canonical_payload(
        credential_id=vc.credential_id,
        schema_id=schema.schema_id,
        schema_version=schema.version,
        issuer_did=vc.issuer_did,
        holder_ref=holder_ref,
        claims=claims,
        valid_from_iso=valid_from_iso,
        valid_until_iso=valid_until_iso,
        source_document_sha256=source_document_sha256,
    )

    sig = sign_payload(priv_key, unsigned)
    pqc_sig = sign_pqc_bytes(pqc_sk_bytes, canonical_json_bytes(unsigned))
    nonce = generate_nonce()
    payload_hash, commitment_hash = build_salted_commitment(unsigned, nonce)

    vc.credential_json = {
        **unsigned,
        "proof": {
            "type": "Ed25519CanonicalJsonProof2026",
            "created": valid_from_iso,
            "verificationMethod": f"{vc.issuer_did}#{key_id}",
            "proofPurpose": "assertionMethod",
            "proofValue": sig,
        },
        "pqcProof": {
            "type": PQC_PROOF_TYPE,
            "algorithm": PQC_ALGORITHM,
            "created": valid_from_iso,
            "verificationMethod": f"{vc.issuer_did}#pqc-mldsa44",
            "proofPurpose": "assertionMethod",
            "proofValue": pqc_sig,
        },
    }
    vc.pqc_signed = True
    vc.pqc_algorithm = PQC_ALGORITHM
    vc.payload_hash = payload_hash
    vc.commitment_nonce = nonce
    vc.commitment_hash = commitment_hash
    return vc


def _parse_iso(ts: str | None) -> datetime | None:
    if not ts:
        return None
    try:
        dt = datetime.fromisoformat(ts.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


async def verify_credential(
    *,
    vc_record: VerifiableCredential | None = None,
    envelope: dict[str, Any] | None = None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """Verify a credential server-side and return one exact outcome code.

    Possible outcomes:
      VALID | INVALID_SIGNATURE | UNKNOWN_ISSUER | EXPIRED | REVOKED | SCHEMA_INVALID | UNAVAILABLE
    """
    check_time = now or datetime.now(timezone.utc)
    if check_time.tzinfo is None:
        check_time = check_time.replace(tzinfo=timezone.utc)

    checks: dict[str, Any] = {
        "issuer_trusted": False,
        "schema_valid": False,
        "signature_valid": False,
        "pqc_verified": False,
        "pqc_algorithm": None,
        "commitment_verified": None,
        "document_digest_bound": False,
        "not_expired": False,
        "not_revoked": False,
        "blockchain_status": "NOT_ANCHORED",
    }

    target_env = envelope or (vc_record.credential_json if vc_record else None)
    if not target_env or not isinstance(target_env, dict):
        return {"outcome": "UNAVAILABLE", "reason": "Credential data not available", "checks": checks}

    unsigned = extract_unsigned_payload(target_env)
    checks["document_digest_bound"] = bool(unsigned.get("evidence"))
    proof = target_env.get("proof") or {}
    sig_val = proof.get("proofValue", "")

    # 1) Issuer trust check
    issuer_did = (unsigned.get("issuer") or {}).get("id", "")
    issuer_org_id = (
        vc_record.issuer_org_id
        if vc_record is not None
        else issuer_did.replace("did:sentinel:org:", "") if issuer_did.startswith("did:sentinel:org:") else ""
    )
    org = await Organization.find_one({"org_id": issuer_org_id}) if issuer_org_id else None
    if org is None or org.org_type != "issuer" or org.status != "active" or not org.public_key_pem:
        return {
            "outcome": "UNKNOWN_ISSUER",
            "reason": f"Issuer organization is unknown, suspended, or lacks a registered public key",
            "checks": checks,
        }
    checks["issuer_trusted"] = True

    # 2) Schema check
    types = unsigned.get("type") or []
    schema_id = vc_record.schema_id if vc_record else (types[1] if len(types) > 1 else "")
    schema = await CredentialSchema.find_one({"schema_id": schema_id, "is_active": True})
    if schema is None:
        return {"outcome": "SCHEMA_INVALID", "reason": f"Unknown or inactive schema '{schema_id}'", "checks": checks}
    if schema_id not in (org.allowed_schemas or []):
        return {"outcome": "UNKNOWN_ISSUER", "reason": f"Issuer is not authorized for schema '{schema_id}'", "checks": checks}

    subject = dict(unsigned.get("credentialSubject") or {})
    subject.pop("id", None)
    schema_ok, schema_errors = validate_claims_against_schema(subject, schema)
    if not schema_ok:
        return {"outcome": "SCHEMA_INVALID", "reason": "; ".join(schema_errors), "checks": checks}
    checks["schema_valid"] = True

    # 3) Cryptographic signature check (classical Ed25519 + optional/hybrid NIST ML-DSA-44)
    if not sig_val or not verify_signature(org.public_key_pem, unsigned, sig_val):
        return {"outcome": "INVALID_SIGNATURE", "reason": "Ed25519 signature verification failed", "checks": checks}
    checks["signature_valid"] = True

    pqc_proof = target_env.get("pqcProof")
    if pqc_proof is not None:
        checks["pqc_algorithm"] = pqc_proof.get("algorithm") or PQC_ALGORITHM
        org_pqc_pub = getattr(org, "pqc_public_key_b64", None)
        pqc_sig_val = pqc_proof.get("proofValue", "")
        if not org_pqc_pub or not pqc_sig_val or not verify_pqc_bytes(org_pqc_pub, canonical_json_bytes(unsigned), pqc_sig_val):
            return {"outcome": "INVALID_SIGNATURE", "reason": "Post-quantum ML-DSA-44 signature verification failed", "checks": checks}
        checks["pqc_verified"] = True

    # 4) Verify salted commitment hash matches canonical payload + stored nonce
    if vc_record is not None and getattr(vc_record, "commitment_nonce", "") and getattr(vc_record, "commitment_hash", ""):
        _, recomputed_commitment = build_salted_commitment(unsigned, vc_record.commitment_nonce)
        checks["commitment_verified"] = (recomputed_commitment == vc_record.commitment_hash)
        if not checks["commitment_verified"]:
            return {"outcome": "INVALID_SIGNATURE", "reason": "Salted credential commitment hash mismatch", "checks": checks}

    # 5) Expiry check
    valid_until_dt = _parse_iso(unsigned.get("validUntil"))
    if valid_until_dt is not None and valid_until_dt <= check_time:
        return {"outcome": "EXPIRED", "reason": f"Credential expired at {valid_until_dt.isoformat()}", "checks": checks}
    checks["not_expired"] = True

    # 5) Revocation check (server-side authoritative record)
    if vc_record is not None:
        checks["blockchain_status"] = vc_record.chain_status
        if vc_record.status == "REVOKED":
            return {"outcome": "REVOKED", "reason": vc_record.revocation_reason or "Credential has been revoked by issuer", "checks": checks}
    checks["not_revoked"] = True

    reason = (
        "Issuer trusted, schema valid, Hybrid Ed25519 + ML-DSA-44 (NIST FIPS 204) signatures verified, not expired, not revoked"
        if checks["pqc_verified"]
        else "Issuer trusted, schema valid, Ed25519 signature verified, not expired, not revoked"
    )
    return {
        "outcome": "VALID",
        "reason": reason,
        "checks": checks,
        "issuer_name": org.name,
        "schema_id": schema.schema_id,
    }
