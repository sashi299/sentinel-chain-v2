"""Encrypted off-chain document storage supporting true AES-256-GCM (primary) and legacy Fernet decrypt.

Format for new uploads:
  b"SCGCM1" (6 bytes) + 12-byte random nonce + AES-256-GCM ciphertext & 16-byte authentication tag.

Backward compatibility:
  Existing Fernet-encrypted `.enc` files (without the SCGCM1 prefix) still decrypt cleanly
  using DOCUMENT_ENCRYPTION_KEY.

Keys are NEVER logged or returned to clients.
"""

from __future__ import annotations

import base64
import logging
import os
from pathlib import Path
from typing import Any
from uuid import uuid4

from cryptography.fernet import Fernet
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import settings

logger = logging.getLogger("sentinel.encryption")

STORAGE_DIR = (Path(__file__).resolve().parent.parent.parent / "storage" / "encrypted_docs").resolve()
GCM_MAGIC = b"SCGCM1"
NONCE_LEN = 12

_DEV_FERNET_KEY: bytes | None = None
_DEV_AES256_KEY: bytes | None = None


def _get_fernet() -> tuple[Fernet, str]:
    global _DEV_FERNET_KEY
    env_key = (os.getenv("DOCUMENT_ENCRYPTION_KEY") or settings.DOCUMENT_ENCRYPTION_KEY or "").strip()
    if env_key:
        return Fernet(env_key.encode("ascii")), "env"
    if _DEV_FERNET_KEY is None:
        _DEV_FERNET_KEY = Fernet.generate_key()
        logger.warning("DOCUMENT_ENCRYPTION_KEY not set — using ephemeral per-process Fernet key.")
    return Fernet(_DEV_FERNET_KEY), "ephemeral_dev"


def _get_aes256_key() -> tuple[bytes, str]:
    global _DEV_AES256_KEY
    raw_b64 = (os.getenv("AES_256_GCM_KEY_B64") or settings.AES_256_GCM_KEY_B64 or "").strip()
    if raw_b64:
        key = base64.b64decode(raw_b64)
        if len(key) != 32:
            raise ValueError("AES_256_GCM_KEY_B64 must decode to exactly 32 bytes (256 bits)")
        return key, "env"
    if _DEV_AES256_KEY is None:
        _DEV_AES256_KEY = AESGCM.generate_key(bit_length=256)
        logger.warning("AES_256_GCM_KEY_B64 not set — using ephemeral per-process AES-256-GCM key.")
    return _DEV_AES256_KEY, "ephemeral_dev"


def _safe_path(storage_filename: str) -> Path:
    if "/" in storage_filename or "\\" in storage_filename or ".." in storage_filename:
        raise ValueError("Invalid storage filename")
    STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    candidate = (STORAGE_DIR / storage_filename).resolve()
    candidate.relative_to(STORAGE_DIR)
    return candidate


def encrypt_bytes_gcm(raw_bytes: bytes) -> tuple[bytes, str]:
    """Encrypt raw bytes using authenticated AES-256-GCM with a random 96-bit nonce."""
    key, mode = _get_aes256_key()
    nonce = os.urandom(NONCE_LEN)
    ct = AESGCM(key).encrypt(nonce, raw_bytes, GCM_MAGIC)
    return GCM_MAGIC + nonce + ct, mode


def decrypt_bytes_auto(blob: bytes) -> bytes:
    """Decrypt AES-256-GCM blobs (SCGCM1 prefix) or legacy Fernet tokens."""
    if blob.startswith(GCM_MAGIC):
        if len(blob) < len(GCM_MAGIC) + NONCE_LEN + 16:
            raise ValueError("Truncated AES-256-GCM payload")
        nonce = blob[len(GCM_MAGIC) : len(GCM_MAGIC) + NONCE_LEN]
        ct = blob[len(GCM_MAGIC) + NONCE_LEN :]
        key, _ = _get_aes256_key()
        return AESGCM(key).decrypt(nonce, ct, GCM_MAGIC)
    fernet, _ = _get_fernet()
    return fernet.decrypt(blob)


def encrypt_and_store(raw_bytes: bytes) -> tuple[str, str]:
    """Encrypt with AES-256-GCM and store under a random UUID filename."""
    encrypted, mode = encrypt_bytes_gcm(raw_bytes)
    storage_filename = f"{uuid4().hex}.enc"
    path = _safe_path(storage_filename)
    path.write_bytes(encrypted)
    return storage_filename, mode


def read_and_decrypt(storage_filename: str) -> bytes:
    """Read and decrypt a stored document (supports AES-256-GCM and legacy Fernet)."""
    path = _safe_path(storage_filename)
    if not path.is_file():
        raise FileNotFoundError("Encrypted file not found in vault")
    return decrypt_bytes_auto(path.read_bytes())


def delete_encrypted_file(storage_filename: str) -> bool:
    """Delete an encrypted file from off-chain storage if it exists."""
    path = _safe_path(storage_filename)
    if path.is_file():
        path.unlink()
        return True
    return False


def get_encryption_status() -> dict[str, Any]:
    _, aes_mode = _get_aes256_key()
    _, fernet_mode = _get_fernet()
    return {
        "primary_algorithm": "AES-256-GCM",
        "key_mode": aes_mode,
        "legacy_fernet_decrypt_supported": True,
        "fernet_key_mode": fernet_mode,
        "storage_dir_exists": STORAGE_DIR.exists(),
    }
