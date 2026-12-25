"""Versioned credential schema model."""

from datetime import datetime, timezone
from hashlib import sha256

from beanie import Document
from pydantic import Field


def generate_schema_ref(schema_id: str, version: str) -> str:
    return "0x" + sha256(f"sentinel-schema:{schema_id}:{version}".encode("utf-8")).hexdigest()


class CredentialSchema(Document):
    schema_id: str
    version: str = "1.0.0"
    schema_ref: str = ""
    name: str
    description: str
    required_fields: list[str] = Field(default_factory=list)
    optional_fields: list[str] = Field(default_factory=list)
    field_types: dict[str, str] = Field(default_factory=dict)  # field -> "str" | "number" | "bool"
    is_active: bool = True
    is_demo: bool = True
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    class Settings:
        name = "credential_schemas"
        indexes = ["schema_id", "is_active"]


DEFAULT_SCHEMAS: list[dict] = [
    {
        "schema_id": "academic_qualification_v1",
        "version": "1.0.0",
        "name": "Academic Qualification Credential (Demo Schema)",
        "description": "Synthetic academic degree/diploma credential for Sentinel Chain workflows.",
        "required_fields": ["program", "institution", "graduation_year", "cgpa"],
        "optional_fields": ["honors", "department", "student_ref"],
        "field_types": {
            "program": "str",
            "institution": "str",
            "graduation_year": "number",
            "cgpa": "number",
            "honors": "str",
            "department": "str",
            "student_ref": "str",
        },
        "is_active": True,
        "is_demo": True,
    },
    {
        "schema_id": "scholarship_eligibility_v1",
        "version": "1.0.0",
        "name": "Scholarship Eligibility Credential (Demo Schema)",
        "description": "Synthetic scholarship eligibility attestation issued by an authorized organization.",
        "required_fields": ["scholarship_program", "eligibility_band", "academic_year", "institution"],
        "optional_fields": ["remarks", "applicant_ref"],
        "field_types": {
            "scholarship_program": "str",
            "eligibility_band": "str",
            "academic_year": "str",
            "institution": "str",
            "remarks": "str",
            "applicant_ref": "str",
        },
        "is_active": True,
        "is_demo": True,
    },
    {
        "schema_id": "vocational_certificate_v1",
        "version": "1.0.0",
        "name": "Vocational Skill Certificate (Legacy SkillChain Compatible)",
        "description": "Vocational training credential compatible with original SkillChain course records.",
        "required_fields": ["course_name", "grade", "completion_date", "institution"],
        "optional_fields": ["nsqf_level", "batch_code"],
        "field_types": {
            "course_name": "str",
            "grade": "str",
            "completion_date": "str",
            "institution": "str",
            "nsqf_level": "str",
            "batch_code": "str",
        },
        "is_active": True,
        "is_demo": True,
    },
]
