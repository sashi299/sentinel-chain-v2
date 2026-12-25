"""External connectors status routes (strictly honest labels)."""

from fastapi import APIRouter

from app.core.config import settings
from app.services.connectors.digilocker_connector import digilocker_connector

router = APIRouter(prefix="/api/connectors", tags=["connectors"])


@router.get("")
async def list_connectors():
    pinata_configured = bool(settings.PINATA_API_KEY and settings.PINATA_SECRET_KEY)
    return {
        "connectors": [
            await digilocker_connector.get_status(),
            {
                "provider_id": "pinata_ipfs",
                "display_name": "Pinata IPFS Storage (Legacy SkillChain)",
                "status": "Connected" if pinata_configured else "Mock",
                "is_live_integration": pinata_configured,
                "storage_mode": "PINATA_LIVE" if pinata_configured else "LOCAL_STORAGE_DEV_FALLBACK",
                "notes": (
                    "API credentials present in local .env (live ping available via /health)."
                    if pinata_configured
                    else "LOCAL_STORAGE_DEV_FALLBACK active — Pinata credentials not set in .env (NOT real IPFS)."
                ),
            },
            {
                "provider_id": "external_llm",
                "display_name": "External LLM Assistant Provider",
                "status": "Not Configured",
                "is_live_integration": False,
                "notes": "Disabled by default for privacy. Assistant uses local deterministic rules.",
            },
        ]
    }
