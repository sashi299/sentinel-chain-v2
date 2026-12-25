"""Isolated DigiLocker connector adapter (STRICTLY MOCK/SANDBOX).

Sentinel Chain operates completely independently without DigiLocker.
Do NOT claim official government integration, partnership, or live access without
authorized API Setu / DigiLocker partner credentials.
"""

from typing import Any

from app.services.connectors.base import BaseExternalConnector


class DigiLockerConnector(BaseExternalConnector):
    provider_id = "digilocker"
    display_name = "DigiLocker (Optional Connector)"
    status = "Mock"
    notes = (
        "MOCK/SANDBOX adapter only — NOT a live government integration. "
        "Sentinel Chain works independently without DigiLocker."
    )

    async def get_status(self) -> dict[str, Any]:
        return {
            "provider_id": self.provider_id,
            "display_name": self.display_name,
            "status": self.status,
            "is_live_integration": False,
            "notes": self.notes,
            "disconnect_behavior": "Revoking local mock link removes stored DigiLockerSync records only.",
            "token_handling": "No live OAuth tokens are issued or stored in Mock mode.",
        }


digilocker_connector = DigiLockerConnector()
