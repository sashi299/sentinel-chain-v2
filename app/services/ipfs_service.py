"""Async IPFS helper using Pinata API with explicit LOCAL_STORAGE_DEV_FALLBACK.

When PINATA_API_KEY and PINATA_SECRET_KEY are set in .env, uploads go to Pinata IPFS.
When credentials are absent, files are persisted locally under
`<project>/storage/local_ipfs_fallback/` and explicitly tagged:
  storage_mode = "LOCAL_STORAGE_DEV_FALLBACK", is_real_ipfs = False
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
from pathlib import Path
from typing import Dict

import aiohttp

from app.core.config import settings

logger = logging.getLogger("sentinel.ipfs")

FALLBACK_DIR = (Path(__file__).resolve().parent.parent.parent / "storage" / "local_ipfs_fallback").resolve()


class IPFSService:
    BASE_URL = "https://api.pinata.cloud"

    def __init__(self):
        self.gateway = settings.PINATA_GATEWAY.rstrip("/") + "/"
        if not settings.PINATA_API_KEY or not settings.PINATA_SECRET_KEY:
            self.auth = None
            self.storage_mode = "LOCAL_STORAGE_DEV_FALLBACK"
            logger.warning(
                "IPFSService running in LOCAL_STORAGE_DEV_FALLBACK mode (Pinata credentials missing; NOT real IPFS)."
            )
        else:
            self.auth = (settings.PINATA_API_KEY, settings.PINATA_SECRET_KEY)
            self.storage_mode = "PINATA_LIVE"

    def _safe_fallback_path(self, ref_id: str) -> Path:
        if "/" in ref_id or "\\" in ref_id or ".." in ref_id:
            raise ValueError("Invalid local fallback reference id")
        FALLBACK_DIR.mkdir(parents=True, exist_ok=True)
        path = (FALLBACK_DIR / ref_id).resolve()
        path.relative_to(FALLBACK_DIR)
        return path

    async def _request(self, method: str, path: str, **kwargs):
        url = f"{self.BASE_URL}{path}"
        headers = kwargs.pop("headers", {}) or {}
        if self.auth:
            headers.update({"pinata_api_key": self.auth[0], "pinata_secret_api_key": self.auth[1]})

        timeout = aiohttp.ClientTimeout(total=60)
        async with aiohttp.ClientSession(timeout=timeout) as session:
            async with session.request(method, url, headers=headers, **kwargs) as resp:
                text = await resp.text()
                if resp.status >= 400:
                    raise RuntimeError(f"Pinata API error {resp.status}: {text}")
                try:
                    return await resp.json()
                except Exception:
                    return text

    async def upload_file(self, file_bytes: bytes, filename: str, mime_type: str) -> Dict[str, any]:
        """Upload file to Pinata IPFS or explicit LOCAL_STORAGE_DEV_FALLBACK when unconfigured."""
        if not self.auth:
            digest = hashlib.sha256(file_bytes).hexdigest()
            ref_id = f"local-dev-{digest[:24]}"
            path = self._safe_fallback_path(ref_id)
            path.write_bytes(file_bytes)
            return {
                "ipfs_hash": ref_id,
                "ipfs_url": f"local-dev://{ref_id}",
                "size_bytes": len(file_bytes),
                "storage_mode": "LOCAL_STORAGE_DEV_FALLBACK",
                "is_real_ipfs": False,
            }

        path = "/pinning/pinFileToIPFS"
        for attempt in range(1, 4):
            try:
                data = aiohttp.FormData()
                data.add_field("file", file_bytes, filename=filename, content_type=mime_type)
                resp = await self._request("POST", path, data=data)
                ipfs_hash = resp.get("IpfsHash") or resp.get("ipfs_hash")
                if not ipfs_hash:
                    raise RuntimeError(f"Unexpected Pinata response: {resp}")
                return {
                    "ipfs_hash": ipfs_hash,
                    "ipfs_url": f"{self.gateway}{ipfs_hash}",
                    "size_bytes": len(file_bytes),
                    "storage_mode": "PINATA_LIVE",
                    "is_real_ipfs": True,
                }
            except Exception:
                if attempt == 3:
                    raise
                await asyncio.sleep(2 ** attempt)

    async def upload_json(self, data: dict, name: str) -> Dict[str, str]:
        """Upload JSON metadata to Pinata IPFS or explicit LOCAL_STORAGE_DEV_FALLBACK."""
        if not self.auth:
            raw = json.dumps(data, sort_keys=True, separators=(",", ":")).encode("utf-8")
            digest = hashlib.sha256(raw).hexdigest()
            ref_id = f"local-dev-meta-{digest[:24]}"
            path = self._safe_fallback_path(ref_id)
            path.write_bytes(raw)
            return {
                "ipfs_hash": ref_id,
                "ipfs_url": f"local-dev://{ref_id}",
                "storage_mode": "LOCAL_STORAGE_DEV_FALLBACK",
                "is_real_ipfs": False,
            }

        path = "/pinning/pinJSONToIPFS"
        payload = {"pinataMetadata": {"name": name}, "pinataContent": data}
        resp = await self._request("POST", path, json=payload)
        ipfs_hash = resp.get("IpfsHash") or resp.get("ipfs_hash")
        if not ipfs_hash:
            raise RuntimeError(f"Unexpected Pinata response: {resp}")
        return {
            "ipfs_hash": ipfs_hash,
            "ipfs_url": f"{self.gateway}{ipfs_hash}",
            "storage_mode": "PINATA_LIVE",
            "is_real_ipfs": True,
        }

    def retrieve_local_fallback(self, ref_id: str) -> bytes:
        """Read bytes stored under LOCAL_STORAGE_DEV_FALLBACK."""
        path = self._safe_fallback_path(ref_id)
        if not path.is_file():
            raise FileNotFoundError(f"Local fallback object not found: {ref_id}")
        return path.read_bytes()

    async def build_certificate_metadata(self, cert_data: dict, pdf_ipfs_hash: str) -> dict:
        """Build OpenSea-compatible NFT metadata JSON for a certificate."""
        name = f"SkillChain Certificate — {cert_data.get('course_name', '')}"
        description = (
            cert_data.get("description")
            or f"Certificate for {cert_data.get('course_name')} awarded to {cert_data.get('learner_name')} by {cert_data.get('institution_name')}"
        )
        external_url = f"{settings.FRONTEND_URL.rstrip('/')}/certificate/{cert_data.get('certificate_id')}"
        attributes = [
            {"trait_type": "Learner Name", "value": cert_data.get("learner_name")},
            {"trait_type": "Course Name", "value": cert_data.get("course_name")},
            {"trait_type": "Institution", "value": cert_data.get("institution_name")},
            {"trait_type": "Completion Date", "value": cert_data.get("completion_date")},
            {"trait_type": "Grade", "value": cert_data.get("grade")},
            {"trait_type": "NSQF Level", "value": cert_data.get("nsqf_level")},
            {"trait_type": "Certificate ID", "value": cert_data.get("certificate_id")},
            {"trait_type": "Issued By", "value": cert_data.get("issued_by")},
            {"display_type": "date", "trait_type": "Issue Timestamp", "value": cert_data.get("issued_at_unix")},
        ]
        return {
            "name": name,
            "description": description,
            "image": f"ipfs://{pdf_ipfs_hash}",
            "external_url": external_url,
            "attributes": attributes,
        }

    async def pin_exists(self, ipfs_hash: str) -> bool:
        if not self.auth:
            try:
                return self._safe_fallback_path(ipfs_hash).is_file()
            except Exception:
                return False
        path = f"/data/pinList?hashContains={ipfs_hash}"
        try:
            resp = await self._request("GET", path)
            rows = resp.get("rows") if isinstance(resp, dict) else []
            return any(r.get("ipfs_pin_hash") == ipfs_hash or r.get("IpfsHash") == ipfs_hash for r in rows)
        except Exception:
            return False

    async def unpin(self, ipfs_hash: str) -> bool:
        if not self.auth:
            try:
                p = self._safe_fallback_path(ipfs_hash)
                if p.is_file():
                    p.unlink()
                return True
            except Exception:
                return False
        path = f"/pinning/unpin/{ipfs_hash}"
        try:
            await self._request("DELETE", path)
            return True
        except Exception:
            return False


ipfs_service = IPFSService()
