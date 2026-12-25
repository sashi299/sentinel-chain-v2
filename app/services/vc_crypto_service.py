"""Cryptographic signing, canonicalization, and salted commitment helpers for Verifiable Credentials.

Uses Ed25519 (via Python `cryptography`) over deterministic canonical JSON (RFC-8785-inspired
sorted-key compact UTF-8 JSON). Deviations from full W3C Data Integrity / JSON-LD URDNA2015
canonicalization are documented in docs/ARCHITECTURE.md.

Private keys are NEVER logged, serialized into API responses, or sent to the frontend.
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import secrets
from typing import Any

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import (
    Ed25519PrivateKey,
    Ed25519PublicKey,
)

from app.core.config import settings

# Per-process ephemeral dev keys keyed by issuer_org_id (never persisted or exposed).
# In production, load issuer private keys from a KMS/HSM or dedicated secret manager.
_DEV_ORG_KEYS: dict[str, tuple[str, Ed25519PrivateKey]] = {}


def canonical_json_bytes(data: Any) -> bytes:
    """Serialize data deterministically to UTF-8 JSON bytes."""
    return json.dumps(data, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def generate_nonce() -> str:
    """Generate a 256-bit unpredictable random nonce (hex)."""
    return secrets.token_hex(32)


def build_credential_ref(credential_id: str) -> str:
    """Derive a non-identifying opaque bytes32-compatible hex reference."""
    return "0x" + sha256_hex(f"sentinel-vc:{credential_id}".encode("utf-8"))


def build_salted_commitment(canonical_payload: dict[str, Any], nonce_hex: str) -> tuple[str, str]:
    """Compute payload hash and salted on-chain commitment (0x-prefixed bytes32 hex).

    The nonce reduces dictionary/guessing attacks on low-entropy claims if only the
    commitment is placed on a public ledger.
    """
    payload_digest = sha256_hex(canonical_json_bytes(canonical_payload))
    commitment = "0x" + sha256_hex(f"{payload_digest}:{nonce_hex}".encode("utf-8"))
    return payload_digest, commitment


def _load_env_signing_key() -> tuple[str, Ed25519PrivateKey] | None:
    """Load optional base64-encoded raw 32-byte Ed25519 seed from env or .env settings."""
    raw_b64 = (os.getenv("VC_SIGNING_PRIVATE_KEY_B64") or settings.VC_SIGNING_PRIVATE_KEY_B64 or "").strip()
    if not raw_b64:
        return None
    seed = base64.b64decode(raw_b64)
    if len(seed) != 32:
        raise ValueError("VC_SIGNING_PRIVATE_KEY_B64 must decode to exactly 32 raw Ed25519 seed bytes")
    key_id = (os.getenv("VC_SIGNING_KEY_ID") or settings.VC_SIGNING_KEY_ID or "env-key-1").strip() or "env-key-1"
    return key_id, Ed25519PrivateKey.from_private_bytes(seed)


def get_or_create_issuer_key(issuer_org_id: str) -> tuple[str, Ed25519PrivateKey, str]:
    """Return (key_id, private_key, mode) where mode is 'env' or 'ephemeral_dev'.

    Never returns private key material in API responses or logs.
    """
    env_key = _load_env_signing_key()
    if env_key is not None:
        return env_key[0], env_key[1], "env"

    if issuer_org_id not in _DEV_ORG_KEYS:
        priv = Ed25519PrivateKey.generate()
        key_id = f"dev-{issuer_org_id[:8]}-{secrets.token_hex(3)}"
        _DEV_ORG_KEYS[issuer_org_id] = (key_id, priv)
    key_id, priv = _DEV_ORG_KEYS[issuer_org_id]
    return key_id, priv, "ephemeral_dev"


def export_public_key_pem(private_key: Ed25519PrivateKey) -> str:
    return (
        private_key.public_key()
        .public_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PublicFormat.SubjectPublicKeyInfo,
        )
        .decode("ascii")
    )


def sign_payload(private_key: Ed25519PrivateKey, canonical_payload: dict[str, Any]) -> str:
    """Sign canonical JSON bytes with Ed25519 and return base64url signature."""
    sig = private_key.sign(canonical_json_bytes(canonical_payload))
    return base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")


def verify_signature(public_key_pem: str, canonical_payload: dict[str, Any], signature_b64url: str) -> bool:
    """Verify Ed25519 signature over canonical JSON bytes."""
    try:
        pub = serialization.load_pem_public_key(public_key_pem.encode("ascii"))
        if not isinstance(pub, Ed25519PublicKey):
            return False
        padded = signature_b64url + "=" * (-len(signature_b64url) % 4)
        sig = base64.urlsafe_b64decode(padded.encode("ascii"))
        pub.verify(sig, canonical_json_bytes(canonical_payload))
        return True
    except (InvalidSignature, ValueError, TypeError):
        return False
