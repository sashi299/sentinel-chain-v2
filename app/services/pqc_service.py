"""Post-Quantum Cryptography (PQC) service using NIST FIPS 204 ML-DSA-44 (Dilithium).

Implements genuine lattice-based digital signatures to pair with classical Ed25519
in a Hybrid Signature scheme (`Ed25519 + ML-DSA-44`).

HONEST IMPLEMENTATION NOTE:
  Uses `dilithium-py` (pure-Python reference implementation of FIPS 204 ML-DSA-44).
  Suitable for prototypes and verifiable hackathon demos. For production deployments,
  migrate to a constant-time C/Rust library (e.g., liboqs / OpenSSL PQC / HSM).

Secret keys are NEVER logged, exposed in API responses, or stored in plaintext.
They are encrypted with the configured Fernet vault key (`DOCUMENT_ENCRYPTION_KEY`)
under `storage/pqc_keys/<org_id>.enc` so PQC identities persist across restarts.
"""

from __future__ import annotations

import base64
import hashlib
import json
from pathlib import Path
from typing import Any

from dilithium_py.ml_dsa import ML_DSA_44

from app.services.encryption_service import _get_fernet

PQC_ALGORITHM = "ML-DSA-44 (NIST FIPS 204)"
PQC_PROOF_TYPE = "MlDsa44CanonicalJsonProof2026"
PQC_IMPLEMENTATION_NOTE = (
    "Pure-Python dilithium-py reference implementation (prototype); "
    "use constant-time liboqs/HSM for production side-channel hardening."
)

PQC_KEY_DIR = (Path(__file__).resolve().parent.parent.parent / "storage" / "pqc_keys").resolve()


def _key_file_path(org_id: str) -> Path:
    digest = hashlib.sha256(f"sentinel-pqc:{org_id}".encode("utf-8")).hexdigest()[:32]
    PQC_KEY_DIR.mkdir(parents=True, exist_ok=True)
    path = (PQC_KEY_DIR / f"{digest}.enc").resolve()
    path.relative_to(PQC_KEY_DIR)
    return path


def _b64u_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")


def _b64u_decode(val: str) -> bytes:
    padded = val + "=" * (-len(val) % 4)
    return base64.urlsafe_b64decode(padded.encode("ascii"))


def get_or_create_pqc_keypair(org_id: str) -> tuple[str, bytes, str]:
    """Return (public_key_b64url, secret_key_bytes, storage_mode).

    Persists secret key encrypted via Fernet when `DOCUMENT_ENCRYPTION_KEY` is set.
    """
    fernet, enc_mode = _get_fernet()
    key_path = _key_file_path(org_id)

    if enc_mode == "env" and key_path.is_file():
        try:
            decrypted = json.loads(fernet.decrypt(key_path.read_bytes()).decode("utf-8"))
            pk_b64 = decrypted["pk_b64"]
            sk_bytes = _b64u_decode(decrypted["sk_b64"])
            return pk_b64, sk_bytes, "encrypted_disk"
        except Exception:
            # Key rotated or unreadable — regenerate cleanly for this org
            pass

    pk_bytes, sk_bytes = ML_DSA_44.keygen()
    pk_b64 = _b64u_encode(pk_bytes)

    if enc_mode == "env":
        blob = json.dumps({"pk_b64": pk_b64, "sk_b64": _b64u_encode(sk_bytes)}).encode("utf-8")
        key_path.write_bytes(fernet.encrypt(blob))
        return pk_b64, sk_bytes, "encrypted_disk"

    return pk_b64, sk_bytes, "ephemeral_dev"


def sign_pqc_bytes(secret_key: bytes, message_bytes: bytes) -> str:
    """Create a real NIST FIPS 204 ML-DSA-44 signature encoded as base64url."""
    sig_bytes = ML_DSA_44.sign(secret_key, message_bytes)
    return _b64u_encode(sig_bytes)


def verify_pqc_bytes(public_key_b64: str, message_bytes: bytes, signature_b64: str) -> bool:
    """Verify a NIST FIPS 204 ML-DSA-44 signature."""
    try:
        pk_bytes = _b64u_decode(public_key_b64)
        sig_bytes = _b64u_decode(signature_b64)
        return bool(ML_DSA_44.verify(pk_bytes, message_bytes, sig_bytes))
    except Exception:
        return False


def get_pqc_status() -> dict[str, Any]:
    return {
        "hybrid_mode": True,
        "classical_algorithm": "Ed25519",
        "post_quantum_algorithm": PQC_ALGORITHM,
        "proof_type": PQC_PROOF_TYPE,
        "security_standard": "NIST FIPS 204 (Security Level 2)",
        "public_key_bytes": 1312,
        "signature_bytes": 2420,
        "library": "dilithium-py",
        "implementation_note": PQC_IMPLEMENTATION_NOTE,
    }
