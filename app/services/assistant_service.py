"""Deterministic, rule-based AI Service Assistant (DEMO CONFIGURATION).

No external LLM APIs are called by default. Suggestions are guidance only and never
represent official eligibility, deadlines, or government approval.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

WORKFLOW_TEMPLATES: dict[str, dict[str, Any]] = {
    "scholarship_application_v1": {
        "workflow_id": "scholarship_application_v1",
        "version": "1.0.0",
        "title": "Scholarship Application Preparation (DEMO CONFIGURATION)",
        "description": "Synthetic checklist rule set for preparing a student scholarship package.",
        "keywords": ["scholarship", "grant", "stipend", "financial aid", "fellowship"],
        "is_demo": True,
        "requirements": [
            {
                "id": "req_academic",
                "label": "Verified Academic Qualification Credential",
                "accepted_schemas": ["academic_qualification_v1"],
                "required_claims": ["program", "cgpa", "graduation_year"],
                "rule_source": "DEMO-SCHOL-RULE-01 (synthetic workflow config)",
            },
            {
                "id": "req_eligibility",
                "label": "Scholarship Eligibility Attestation",
                "accepted_schemas": ["scholarship_eligibility_v1"],
                "required_claims": ["scholarship_program", "eligibility_band", "academic_year"],
                "rule_source": "DEMO-SCHOL-RULE-02 (synthetic workflow config)",
            },
            {
                "id": "req_income_doc",
                "label": "Income Proof Draft (for Issuer Review if Required)",
                "accepted_doc_types": ["income_certificate"],
                "rule_source": "DEMO-SCHOL-RULE-03 (supporting upload — NOT issuer-verified)",
            },
        ],
    },
    "university_admission_v1": {
        "workflow_id": "university_admission_v1",
        "version": "1.0.0",
        "title": "University Admission Checklist (DEMO CONFIGURATION)",
        "description": "Synthetic admission preparation checklist.",
        "keywords": ["admission", "college", "university", "enroll", "degree", "apply"],
        "is_demo": True,
        "requirements": [
            {
                "id": "req_degree",
                "label": "Academic Qualification Credential",
                "accepted_schemas": ["academic_qualification_v1"],
                "required_claims": ["program", "institution", "graduation_year"],
                "rule_source": "DEMO-ADM-RULE-01 (synthetic workflow config)",
            },
            {
                "id": "req_marks_doc",
                "label": "Academic Marks Memo (Supporting Document)",
                "accepted_doc_types": ["academic_marks_memo"],
                "rule_source": "DEMO-ADM-RULE-02 (supporting upload — NOT issuer-verified)",
            },
        ],
    },
    "employment_verification_v1": {
        "workflow_id": "employment_verification_v1",
        "version": "1.0.0",
        "title": "Employment Verification Checklist (DEMO CONFIGURATION)",
        "description": "Synthetic checklist for employer credential verification.",
        "keywords": ["job", "employment", "employer", "interview", "hire", "work"],
        "is_demo": True,
        "requirements": [
            {
                "id": "req_skill",
                "label": "Vocational or Academic Credential",
                "accepted_schemas": ["vocational_certificate_v1", "academic_qualification_v1"],
                "required_claims": ["institution"],
                "rule_source": "DEMO-EMP-RULE-01 (synthetic workflow config)",
            },
            {
                "id": "req_exp",
                "label": "Experience Letter (Optional Supporting Upload)",
                "accepted_doc_types": ["experience_letter"],
                "rule_source": "DEMO-EMP-RULE-02 (supporting upload — NOT issuer-verified)",
            },
        ],
    },
}


def match_workflow(query: str, workflow_id: str | None = None) -> dict[str, Any]:
    if workflow_id and workflow_id in WORKFLOW_TEMPLATES:
        return WORKFLOW_TEMPLATES[workflow_id]
    q = (query or "").lower()
    best_id = "scholarship_application_v1"
    best_score = -1
    for wid, tpl in WORKFLOW_TEMPLATES.items():
        score = sum(1 for kw in tpl["keywords"] if kw in q)
        if score > best_score:
            best_score = score
            best_id = wid
    return WORKFLOW_TEMPLATES[best_id]


def build_checklist(
    *,
    query: str,
    workflow_id: str | None,
    credential_metadata: list[dict[str, Any]],
    document_metadata: list[dict[str, Any]],
    now: datetime | None = None,
) -> dict[str, Any]:
    check_now = now or datetime.now(timezone.utc)
    if check_now.tzinfo is None:
        check_now = check_now.replace(tzinfo=timezone.utc)

    tpl = match_workflow(query, workflow_id)
    items: list[dict[str, Any]] = []
    missing_count = 0
    expiring_soon_count = 0

    for req in tpl["requirements"]:
        accepted_schemas = req.get("accepted_schemas", [])
        accepted_doc_types = req.get("accepted_doc_types", [])

        status = "MISSING"
        matched_ref: str | None = None
        note = "No matching item found in approved metadata."

        if accepted_schemas:
            candidates = [c for c in credential_metadata if c.get("schema_id") in accepted_schemas]
            active = [c for c in candidates if c.get("status") == "ACTIVE"]
            if active:
                cred = active[0]
                matched_ref = cred.get("credential_id")
                exp_str = cred.get("valid_until")
                if exp_str:
                    try:
                        exp_dt = datetime.fromisoformat(exp_str.replace("Z", "+00:00"))
                        if exp_dt.tzinfo is None:
                            exp_dt = exp_dt.replace(tzinfo=timezone.utc)
                        if exp_dt <= check_now:
                            status = "EXPIRED"
                            note = f"Matched credential expired on {exp_dt.date().isoformat()}."
                            missing_count += 1
                        elif exp_dt <= check_now + timedelta(days=30):
                            status = "EXPIRING_SOON"
                            note = f"Matched credential expires within 30 days ({exp_dt.date().isoformat()})."
                            expiring_soon_count += 1
                        else:
                            status = "READY"
                            note = "Active issuer-signed credential matches schema requirement."
                    except ValueError:
                        status = "READY"
                        note = "Active issuer-signed credential matches schema requirement."
                else:
                    status = "READY"
                    note = "Active issuer-signed credential matches schema requirement."
            elif candidates:
                status = "REVOKED"
                matched_ref = candidates[0].get("credential_id")
                note = "Matching credential is REVOKED; request a replacement from the issuer."
                missing_count += 1
            else:
                missing_count += 1
        elif accepted_doc_types:
            docs = [d for d in document_metadata if d.get("classification") in accepted_doc_types]
            if docs:
                status = "UPLOADED_UNVERIFIED"
                matched_ref = docs[0].get("document_id")
                note = "Supporting document uploaded (unverified until reviewed/signed by an authorized issuer)."
            else:
                missing_count += 1

        items.append({
            "requirement_id": req["id"],
            "label": req["label"],
            "status": status,
            "matched_ref": matched_ref,
            "required_claims": req.get("required_claims", []),
            "rule_source": req["rule_source"],
            "note": note,
        })

    return {
        "workflow_id": tpl["workflow_id"],
        "workflow_version": tpl["version"],
        "title": tpl["title"],
        "is_demo_configuration": True,
        "external_llm_used": False,
        "provider_mode": "deterministic_rule_engine",
        "guidance_notice": "Guidance only — NOT official eligibility, deadline, or government approval.",
        "summary": {
            "total_requirements": len(items),
            "missing_or_invalid": missing_count,
            "expiring_soon": expiring_soon_count,
        },
        "checklist": items,
    }
