"""Practical, honest document intelligence pipeline (PDF text extraction + rule checks).

IMPORTANT:
- Extraction / OCR success is NOT authenticity verification.
- Anomaly flags are rule-based indicators for human review, NOT proof of fraud.
- Advanced ML document-forensics / forgery detection is NOT YET IMPLEMENTED.
"""

from __future__ import annotations

import hashlib
import io
import re
from typing import Any

from PIL import ExifTags, Image
from PyPDF2 import PdfReader

DOCUMENT_TYPES: dict[str, list[str]] = {
    "degree_certificate": ["degree", "bachelor", "master", "university", "graduated", "diploma", "b.tech", "m.sc"],
    "academic_marks_memo": ["marks", "memo", "semester", "cgpa", "gpa", "grade sheet", "transcript"],
    "income_certificate": ["income", "annual income", "revenue", "tahsildar", "financial year"],
    "residence_proof": ["residence", "domicile", "address proof", "resident of", "utility bill"],
    "experience_letter": ["experience", "employment", "relieving", "worked as", "designation"],
    "vocational_certificate": ["vocational", "nsqf", "skill", "training", "welding", "electrician", "plumbing"],
}

EXPECTED_FIELDS_BY_TYPE: dict[str, list[str]] = {
    "degree_certificate": ["holder_name", "institution", "program", "year"],
    "academic_marks_memo": ["holder_name", "institution", "cgpa", "year"],
    "income_certificate": ["holder_name", "doc_id", "year"],
    "residence_proof": ["holder_name", "doc_id"],
    "experience_letter": ["holder_name", "institution", "year"],
    "vocational_certificate": ["holder_name", "institution", "course_name", "year"],
}

FIELD_PATTERNS: list[tuple[str, str, float]] = [
    ("holder_name", r"(?:name|awarded to|certify that|student)[:\s-]+([A-Za-z][A-Za-z\s\.]{2,60})", 0.72),
    ("institution", r"(?:institution|university|college|issued by)[:\s-]+([A-Za-z0-9][A-Za-z0-9\s,\.&-]{2,80})", 0.70),
    ("program", r"(?:program|degree|course)[:\s-]+([A-Za-z0-9][A-Za-z0-9\s,\.&()\-]{2,80})", 0.68),
    ("course_name", r"(?:course|trade|skill)[:\s-]+([A-Za-z0-9][A-Za-z0-9\s,\.&()\-]{2,80})", 0.68),
    ("cgpa", r"(?:cgpa|gpa)[:\s-]+(\d{1,2}(?:\.\d{1,2})?)", 0.80),
    ("grade", r"(?:grade)[:\s-]+([A-F][+\-]?|Pass|Distinction|First Class)", 0.76),
    ("doc_id", r"(?:certificate\s*id|doc\s*id|ref(?:erence)?\s*no|id)[:\s#-]+([A-Za-z0-9\-_]{4,40})", 0.74),
    ("year", r"\b(19\d{2}|20\d{2})\b", 0.65),
]

SUSPICIOUS_SOFTWARE = ("photoshop", "gimp", "affinity", "paint", "canva", "pixlr")

REVIEW_STATUS_DEFINITIONS: dict[str, str] = {
    "EXTRACTED": "Text and candidate fields were extracted; still NOT issuer-verified.",
    "NEEDS_REVIEW": "Low confidence, missing expected fields, or no OCR text layer; human review required.",
    "POSSIBLE_ANOMALY": "Rule-based check flagged an item for human review; NOT proof of fraud.",
    "VERIFIED_BY_ISSUER": "Reviewed by an authorized issuer and linked to a signed Verifiable Credential.",
}


def compute_sha256(raw_bytes: bytes) -> str:
    return hashlib.sha256(raw_bytes).hexdigest()


def extract_text_pages(raw_bytes: bytes, mime_type: str) -> tuple[list[str], str, list[dict[str, Any]]]:
    """Extract text pages from PDF or inspect image metadata honestly (no external LLM calls)."""
    flags: list[dict[str, Any]] = []
    if mime_type == "application/pdf":
        try:
            reader = PdfReader(io.BytesIO(raw_bytes))
            pages = [(page.extract_text() or "").strip() for page in reader.pages]
            if not any(pages):
                flags.append({
                    "code": "NO_EMBEDDED_TEXT",
                    "severity": "info",
                    "message": "PDF has no embedded text layer; local raster OCR engine is not configured. Manual review required.",
                })
            return pages, "pypdf2_text_extract", flags
        except Exception as e:
            flags.append({
                "code": "PDF_PARSE_WARNING",
                "severity": "warning",
                "message": f"Could not extract PDF text cleanly: {e}",
            })
            return [], "pypdf2_failed", flags

    # Image file: check dimensions & EXIF metadata honestly; no local Tesseract binary claimed.
    try:
        img = Image.open(io.BytesIO(raw_bytes))
        w, h = img.size
        if w < 400 or h < 300:
            flags.append({
                "code": "LOW_RESOLUTION_IMAGE",
                "severity": "warning",
                "message": f"Image resolution ({w}x{h}) is low; manual inspection recommended.",
            })
        exif = getattr(img, "_getexif", lambda: None)()
        if exif:
            for k, v in exif.items():
                tag = ExifTags.TAGS.get(k, str(k))
                if tag == "Software":
                    sw = str(v).lower()
                    if any(s in sw for s in SUSPICIOUS_SOFTWARE):
                        flags.append({
                            "code": "EDITING_SOFTWARE_EXIF",
                            "severity": "warning",
                            "message": f"EXIF Software tag mentions '{v}'. Indicator for human review only — not proof of tampering.",
                        })
        flags.append({
            "code": "OCR_ENGINE_NOT_CONFIGURED",
            "severity": "info",
            "message": "Image text OCR (e.g., Tesseract) is not configured locally; enter or review fields manually.",
        })
    except Exception as e:
        flags.append({
            "code": "IMAGE_PARSE_WARNING",
            "severity": "warning",
            "message": f"Could not inspect image metadata: {e}",
        })
    return [], "image_metadata_only", flags


def classify_document(full_text: str, filename: str) -> tuple[str, float]:
    haystack = f"{filename} {full_text}".lower()
    best_type = "unknown"
    best_hits = 0
    for doc_type, keywords in DOCUMENT_TYPES.items():
        hits = sum(1 for kw in keywords if kw in haystack)
        if hits > best_hits:
            best_hits = hits
            best_type = doc_type
    if best_hits == 0:
        return "unknown", 0.0
    confidence = min(0.92, 0.35 + best_hits * 0.18)
    return best_type, round(confidence, 2)


def extract_fields_with_evidence(pages: list[str]) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    seen: set[str] = set()
    for page_idx, text in enumerate(pages, start=1):
        for line_idx, line in enumerate(text.splitlines(), start=1):
            clean = line.strip()
            if not clean:
                continue
            for field_name, pattern, base_conf in FIELD_PATTERNS:
                if field_name in seen:
                    continue
                m = re.search(pattern, clean, flags=re.IGNORECASE)
                if m:
                    val = m.group(1).strip(" .,;:")
                    seen.add(field_name)
                    results.append({
                        "field": field_name,
                        "value": val,
                        "confidence": base_conf,
                        "evidence_page": page_idx,
                        "evidence_line": line_idx,
                        "evidence_snippet": clean[:120],
                    })
    return results


def run_rule_checks(
    *,
    doc_type: str,
    extracted_fields: list[dict[str, Any]],
    existing_flags: list[dict[str, Any]],
    is_duplicate_hash: bool,
) -> tuple[str, list[dict[str, Any]]]:
    flags = list(existing_flags)
    field_map = {f["field"]: f["value"] for f in extracted_fields}

    if is_duplicate_hash:
        flags.append({
            "code": "DUPLICATE_DOCUMENT_HASH",
            "severity": "warning",
            "message": "An identical file (matching SHA-256 hash) already exists in your vault.",
        })

    if "cgpa" in field_map:
        try:
            cgpa_val = float(field_map["cgpa"])
            if cgpa_val < 0 or cgpa_val > 10.0:
                flags.append({
                    "code": "IMPLAUSIBLE_CGPA",
                    "severity": "warning",
                    "message": f"Extracted CGPA ({cgpa_val}) is outside the standard 0.0–10.0 scale.",
                })
        except ValueError:
            pass

    if "year" in field_map:
        try:
            yr = int(field_map["year"])
            if yr < 1950 or yr > 2030:
                flags.append({
                    "code": "IMPLAUSIBLE_YEAR",
                    "severity": "warning",
                    "message": f"Extracted year ({yr}) looks unusual; please verify manually.",
                })
        except ValueError:
            pass

    expected = EXPECTED_FIELDS_BY_TYPE.get(doc_type, [])
    missing = [f for f in expected if f not in field_map]
    if expected and missing:
        flags.append({
            "code": "MISSING_EXPECTED_FIELDS",
            "severity": "info",
            "message": f"Expected fields not auto-extracted for '{doc_type}': {', '.join(missing)}.",
        })

    has_warning = any(f["severity"] == "warning" for f in flags)
    # Rule-based heuristic score (0.0 - 1.0): assists human review ONLY, NOT proof of fraud.
    score = 0.0
    for fl in flags:
        if fl["code"] == "DUPLICATE_DOCUMENT_HASH":
            score += 0.35
        elif fl["code"] == "EDITING_SOFTWARE_EXIF":
            score += 0.30
        elif fl["code"] in ("IMPLAUSIBLE_CGPA", "IMPLAUSIBLE_YEAR"):
            score += 0.25
        elif fl["code"] in ("LOW_RESOLUTION_IMAGE", "EXTREME_ASPECT_RATIO", "PDF_PARSE_WARNING"):
            score += 0.15
        elif fl["code"] == "MISSING_EXPECTED_FIELDS":
            score += 0.08
    anomaly_score = round(min(1.0, score), 2)

    if has_warning:
        return "POSSIBLE_ANOMALY", flags, anomaly_score
    if not extracted_fields or doc_type == "unknown":
        return "NEEDS_REVIEW", flags, anomaly_score
    return "EXTRACTED", flags, anomaly_score


def analyze_document_bytes(raw_bytes: bytes, filename: str, mime_type: str, is_duplicate_hash: bool = False) -> dict[str, Any]:
    pages, ocr_provider, base_flags = extract_text_pages(raw_bytes, mime_type)
    # Normalize whitespace across extracted pages for cleaner matching
    norm_pages = [re.sub(r"[ \t]+", " ", p).strip() for p in pages]
    full_text = "\n".join(norm_pages)
    doc_type, class_conf = classify_document(full_text, filename)
    fields = extract_fields_with_evidence(norm_pages)
    review_status, flags, anomaly_score = run_rule_checks(
        doc_type=doc_type,
        extracted_fields=fields,
        existing_flags=base_flags,
        is_duplicate_hash=is_duplicate_hash,
    )
    return {
        "classification": doc_type,
        "classification_confidence": class_conf,
        "ocr_provider": ocr_provider,
        "extracted_text_preview": full_text[:600],
        "extracted_fields": fields,
        "review_status": review_status,
        "review_status_definition": REVIEW_STATUS_DEFINITIONS[review_status],
        "anomaly_score": anomaly_score,
        "anomaly_flags": flags,
        "advanced_forgery_detection": "NOT INTEGRATED (rule-based heuristics only)",
        "disclaimer": (
            "Classification and rule-based anomaly scores assist human review only. "
            "They are NOT authenticity verification or proof of fraud."
        ),
    }
