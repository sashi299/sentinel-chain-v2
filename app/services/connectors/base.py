"""Abstract external credential/document connector adapter."""

from abc import ABC, abstractmethod
from typing import Any, Literal

ConnectorStatus = Literal["Connected", "Sandbox", "Mock", "Not Configured"]


class BaseExternalConnector(ABC):
    provider_id: str
    display_name: str
    status: ConnectorStatus
    notes: str

    @abstractmethod
    async def get_status(self) -> dict[str, Any]:
        raise NotImplementedError
