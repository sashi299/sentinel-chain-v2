"""MongoDB connection and Beanie ODM initialization (PyMongo AsyncMongoClient for Beanie 2.x)."""

from beanie import init_beanie
from pymongo import AsyncMongoClient

from app.core.config import settings
from app.models.audit_log import AuditLog
from app.models.certificate import Certificate
from app.models.consent import PresentationToken, VerificationRequest
from app.models.credential_schema import CredentialSchema
from app.models.digilocker_sync import DigiLockerSync
from app.models.document_record import DocumentRecord
from app.models.fraud_alert import FraudAlert
from app.models.membership import OrgMembership
from app.models.organization import Organization
from app.models.user import User
from app.models.verifiable_credential import VerifiableCredential

_client: AsyncMongoClient | None = None


async def init_db() -> None:
    """Connect to MongoDB and register Beanie document models."""
    global _client
    _client = AsyncMongoClient(settings.MONGODB_URI)
    db = _client.get_default_database(default="skillchain")
    await init_beanie(
        database=db,
        document_models=[
            User,
            Organization,
            OrgMembership,
            CredentialSchema,
            VerifiableCredential,
            DocumentRecord,
            VerificationRequest,
            PresentationToken,
            Certificate,
            AuditLog,
            FraudAlert,
            DigiLockerSync,
        ],
    )


def get_client() -> AsyncMongoClient:
    if _client is None:
        raise RuntimeError("Database not initialized; call init_db() during app startup.")
    return _client
