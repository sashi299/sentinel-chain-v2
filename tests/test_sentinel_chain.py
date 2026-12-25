"""End-to-end unit and API tests for SENTINEL CHAIN core flows (synthetic data only)."""

from __future__ import annotations

import io
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from cryptography.fernet import Fernet
from fastapi import HTTPException
from httpx import ASGITransport, AsyncClient
from PIL import Image
from reportlab.pdfgen import canvas

import main as app_main
from app.middleware.auth_middleware import get_current_user
from app.middleware.role_guard import canonical_role, require_active_org
from app.models.credential_schema import DEFAULT_SCHEMAS, CredentialSchema, generate_schema_ref
from app.models.organization import Organization, generate_org_ref
from app.models.user import User
from app.models.verifiable_credential import VerifiableCredential
from app.services.assistant_service import build_checklist
from app.services.connectors.digilocker_connector import digilocker_connector
from app.services.document_intelligence_service import analyze_document_bytes, compute_sha256
from app.services.encryption_service import (
    _safe_path,
    delete_encrypted_file,
    encrypt_and_store,
    read_and_decrypt,
)
from app.services.vc_crypto_service import (
    build_salted_commitment,
    export_public_key_pem,
    generate_nonce,
    get_or_create_issuer_key,
    sign_payload,
    verify_signature,
)
from app.services.vc_service import build_canonical_payload, validate_claims_against_schema, verify_credential
from app.utils.file_validation import validate_pdf_upload


def _make_synthetic_pdf(lines: list[str]) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf)
    y = 750
    for line in lines:
        c.drawString(60, y, line)
        y -= 24
    c.save()
    return buf.getvalue()


def _make_small_png() -> bytes:
    buf = io.BytesIO()
    img = Image.new("RGB", (120, 80), color=(240, 240, 240))
    img.save(buf, format="PNG")
    return buf.getvalue()


def _schema_obj(schema_id: str) -> SimpleNamespace:
    raw = next(s for s in DEFAULT_SCHEMAS if s["schema_id"] == schema_id)
    return SimpleNamespace(**raw, schema_ref=generate_schema_ref(raw["schema_id"], raw["version"]))


def _org_obj(org_id: str, name: str, org_type: str, status: str, allowed_schemas: list[str], pub_pem: str | None = None):
    return SimpleNamespace(
        org_id=org_id,
        org_ref=generate_org_ref(org_id),
        name=name,
        org_type=org_type,
        status=status,
        allowed_schemas=allowed_schemas,
        public_key_pem=pub_pem,
        key_id="test-key",
        is_demo=True,
    )


# ---------------------------------------------------------------------------
# 1. Cryptography, W3C VC-aligned signing, commitments & failure modes
# ---------------------------------------------------------------------------

def test_ed25519_sign_verify_and_tamper_detection():
    _, priv, _ = get_or_create_issuer_key("org-crypto-test")
    pub_pem = export_public_key_pem(priv)
    payload = build_canonical_payload(
        credential_id="cred-1",
        schema_id="academic_qualification_v1",
        schema_version="1.0.0",
        issuer_did="did:sentinel:org:org-crypto-test",
        holder_ref="did:sentinel:holder:abc123",
        claims={"program": "B.Tech CS", "institution": "Synthetic Univ", "graduation_year": 2026, "cgpa": 8.9},
        valid_from_iso=datetime.now(timezone.utc).isoformat(),
        valid_until_iso=None,
    )
    sig = sign_payload(priv, payload)
    assert verify_signature(pub_pem, payload, sig) is True

    tampered = dict(payload)
    tampered["credentialSubject"] = {**payload["credentialSubject"], "cgpa": 9.9}
    assert verify_signature(pub_pem, tampered, sig) is False


def test_salted_commitment_hides_pii_and_changes_with_nonce():
    payload = {"student": "Synthetic Learner", "cgpa": 8.5}
    h1, c1 = build_salted_commitment(payload, generate_nonce())
    h2, c2 = build_salted_commitment(payload, generate_nonce())
    assert h1 == h2
    assert c1 != c2
    assert c1.startswith("0x") and len(c1) == 66
    assert "Synthetic" not in c1


def test_schema_validation_accepts_valid_and_rejects_invalid():
    schema = _schema_obj("academic_qualification_v1")
    ok, errs = validate_claims_against_schema(
        {"program": "B.Tech", "institution": "Demo Tech", "graduation_year": 2026, "cgpa": 8.4},
        schema,
    )
    assert ok and not errs

    ok2, errs2 = validate_claims_against_schema({"program": "B.Tech", "cgpa": "not-a-number"}, schema)
    assert not ok2
    assert any("institution" in e for e in errs2)
    assert any("cgpa" in e for e in errs2)


@pytest.mark.asyncio
async def test_verify_credential_all_outcomes(monkeypatch):
    _, priv, _ = get_or_create_issuer_key("org-verify-1")
    pub_pem = export_public_key_pem(priv)
    schema = _schema_obj("academic_qualification_v1")
    active_org = _org_obj("org-verify-1", "Demo Univ", "issuer", "active", ["academic_qualification_v1"], pub_pem)

    future = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
    now_iso = datetime.now(timezone.utc).isoformat()
    unsigned = build_canonical_payload(
        credential_id="vc-100",
        schema_id="academic_qualification_v1",
        schema_version="1.0.0",
        issuer_did="did:sentinel:org:org-verify-1",
        holder_ref="did:sentinel:holder:h1",
        claims={"program": "B.Tech CS", "institution": "Demo Univ", "graduation_year": 2026, "cgpa": 8.8},
        valid_from_iso=now_iso,
        valid_until_iso=future,
    )
    env = {**unsigned, "proof": {"proofValue": sign_payload(priv, unsigned)}}
    vc_rec = SimpleNamespace(
        credential_id="vc-100",
        issuer_org_id="org-verify-1",
        schema_id="academic_qualification_v1",
        credential_json=env,
        status="ACTIVE",
        revocation_reason=None,
        chain_status="NOT_ANCHORED",
    )

    monkeypatch.setattr(Organization, "find_one", AsyncMock(return_value=active_org))
    monkeypatch.setattr(CredentialSchema, "find_one", AsyncMock(return_value=schema))

    # 1. VALID
    res = await verify_credential(vc_record=vc_rec)
    assert res["outcome"] == "VALID"

    # 2. INVALID_SIGNATURE
    bad_env = {**unsigned, "credentialSubject": {**unsigned["credentialSubject"], "cgpa": 10.0}, "proof": env["proof"]}
    res_bad = await verify_credential(envelope=bad_env)
    assert res_bad["outcome"] == "INVALID_SIGNATURE"

    # 3. EXPIRED
    res_exp = await verify_credential(vc_record=vc_rec, now=datetime.now(timezone.utc) + timedelta(days=40))
    assert res_exp["outcome"] == "EXPIRED"

    # 4. REVOKED
    vc_rev = SimpleNamespace(**{**vc_rec.__dict__, "status": "REVOKED", "revocation_reason": "Issued in error"})
    res_rev = await verify_credential(vc_record=vc_rev)
    assert res_rev["outcome"] == "REVOKED"

    # 5. SCHEMA_INVALID
    bad_schema_env = {**unsigned, "credentialSubject": {"id": "did:sentinel:holder:h1", "program": "B.Tech"}, "proof": env["proof"]}
    res_sch = await verify_credential(envelope=bad_schema_env)
    assert res_sch["outcome"] == "SCHEMA_INVALID"

    # 6. UNKNOWN_ISSUER (suspended)
    suspended_org = _org_obj("org-verify-1", "Demo Univ", "issuer", "suspended", ["academic_qualification_v1"], pub_pem)
    monkeypatch.setattr(Organization, "find_one", AsyncMock(return_value=suspended_org))
    res_unk = await verify_credential(vc_record=vc_rec)
    assert res_unk["outcome"] == "UNKNOWN_ISSUER"

    # 7. UNAVAILABLE
    res_unavail = await verify_credential(vc_record=None, envelope=None)
    assert res_unavail["outcome"] == "UNAVAILABLE"


# ---------------------------------------------------------------------------
# 2. Encrypted document vault & AI document intelligence
# ---------------------------------------------------------------------------

def test_encryption_roundtrip_and_path_traversal_guard(monkeypatch):
    monkeypatch.setenv("DOCUMENT_ENCRYPTION_KEY", Fernet.generate_key().decode("ascii"))
    secret_bytes = b"%PDF-1.4\nSynthetic confidential test payload"
    fname, mode = encrypt_and_store(secret_bytes)
    assert mode == "env"
    assert fname.endswith(".enc")
    try:
        assert read_and_decrypt(fname) == secret_bytes
    finally:
        assert delete_encrypted_file(fname) is True

    with pytest.raises(ValueError):
        _safe_path("../../etc/passwd")


def test_document_intelligence_pdf_extraction_and_anomaly_checks():
    pdf_bytes = _make_synthetic_pdf([
        "Degree Certificate",
        "Institution: Synthetic State University",
        "Student Name: Aarav Demo",
        "Program: B.Tech Computer Science",
        "CGPA: 8.95",
        "Graduation Year: 2026",
        "Certificate ID: DEMO-2026-001",
    ])
    res = analyze_document_bytes(pdf_bytes, "degree_synthetic.pdf", "application/pdf")
    assert res["classification"] == "degree_certificate"
    assert res["ocr_provider"] == "pypdf2_text_extract"
    assert res["review_status"] == "EXTRACTED"
    assert "NOT INTEGRATED" in res["advanced_forgery_detection"]
    field_names = {f["field"] for f in res["extracted_fields"]}
    assert {"holder_name", "institution", "program", "cgpa", "year"}.issubset(field_names)
    assert all(f["evidence_page"] >= 1 and f["evidence_line"] >= 1 for f in res["extracted_fields"])

    # Duplicate hash -> POSSIBLE_ANOMALY
    dup = analyze_document_bytes(pdf_bytes, "degree_synthetic.pdf", "application/pdf", is_duplicate_hash=True)
    assert dup["review_status"] == "POSSIBLE_ANOMALY"
    assert any(fl["code"] == "DUPLICATE_DOCUMENT_HASH" for fl in dup["anomaly_flags"])

    # Low-res image -> honest OCR unavailable + warning flag
    img_res = analyze_document_bytes(_make_small_png(), "scan.png", "image/png")
    assert img_res["ocr_provider"] == "image_metadata_only"
    assert any(fl["code"] == "LOW_RESOLUTION_IMAGE" for fl in img_res["anomaly_flags"])
    assert any(fl["code"] == "OCR_ENGINE_NOT_CONFIGURED" for fl in img_res["anomaly_flags"])

    # Bad PDF rejected
    with pytest.raises(HTTPException) as exc:
        validate_pdf_upload(b"NOT A PDF", "fake.pdf")
    assert exc.value.status_code == 400


# ---------------------------------------------------------------------------
# 3. RBAC enforcement via FastAPI app routes
# ---------------------------------------------------------------------------

def test_role_alias_normalization():
    assert canonical_role("learner") == "citizen"
    assert canonical_role("citizen") == "citizen"
    assert canonical_role("institute") == "issuer"
    assert canonical_role("issuer") == "issuer"
    assert canonical_role("verifier") == "verifier"
    assert canonical_role("platform_admin") == "platform_admin"


@pytest.mark.asyncio
async def test_rbac_blocks_citizen_issuer_verifier_and_admin_misuse(monkeypatch):
    citizen = SimpleNamespace(id="u-cit", role="citizen", org_id=None, is_active=True, email="c@demo")
    verifier = SimpleNamespace(id="u-ver", role="verifier", org_id="org-v", is_active=True, email="v@demo")
    admin = SimpleNamespace(id="u-adm", role="platform_admin", org_id=None, is_active=True, email="a@demo")

    transport = ASGITransport(app=app_main.app)
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            # Citizen cannot issue VC
            app_main.app.dependency_overrides[get_current_user] = lambda: citizen
            r1 = await client.post("/api/credentials/issue", json={"schema_id": "academic_qualification_v1", "holder_email": "c@demo", "claims": {}})
            assert r1.status_code == 403

            # Verifier cannot read citizen wallet
            app_main.app.dependency_overrides[get_current_user] = lambda: verifier
            r2 = await client.get("/api/credentials/wallet")
            assert r2.status_code == 403

            # Admin cannot list citizen personal documents
            app_main.app.dependency_overrides[get_current_user] = lambda: admin
            r3 = await client.get("/api/documents/my")
            assert r3.status_code == 403

            # Citizen cannot hit admin registry
            app_main.app.dependency_overrides[get_current_user] = lambda: citizen
            r4 = await client.get("/api/admin/organizations")
            assert r4.status_code == 403
    finally:
        app_main.app.dependency_overrides.clear()

    # Suspended issuer blocked by require_active_org
    susp_org = _org_obj("org-s", "Suspended College", "issuer", "suspended", ["academic_qualification_v1"])
    susp_user = SimpleNamespace(id="u-s", role="issuer", org_id="org-s", is_active=True)
    monkeypatch.setattr(Organization, "find_one", AsyncMock(return_value=susp_org))
    with pytest.raises(HTTPException) as exc:
        await require_active_org(susp_user, expected_type="issuer", schema_id="academic_qualification_v1")
    assert exc.value.status_code == 403


# ---------------------------------------------------------------------------
# 4. AI Assistant & Mock DigiLocker connector honesty
# ---------------------------------------------------------------------------

def test_assistant_scholarship_checklist_deterministic():
    soon = (datetime.now(timezone.utc) + timedelta(days=10)).isoformat()
    result = build_checklist(
        query="Help me prepare a scholarship application",
        workflow_id=None,
        credential_metadata=[{"credential_id": "c-1", "schema_id": "academic_qualification_v1", "status": "ACTIVE", "valid_until": soon}],
        document_metadata=[{"document_id": "d-1", "classification": "income_certificate"}],
    )
    assert result["workflow_id"] == "scholarship_application_v1"
    assert result["is_demo_configuration"] is True
    assert result["external_llm_used"] is False
    by_id = {i["requirement_id"]: i for i in result["checklist"]}
    assert by_id["req_academic"]["status"] == "EXPIRING_SOON"
    assert by_id["req_eligibility"]["status"] == "MISSING"
    assert by_id["req_income_doc"]["status"] == "UPLOADED_UNVERIFIED"


@pytest.mark.asyncio
async def test_digilocker_connector_is_explicitly_mock():
    st = await digilocker_connector.get_status()
    assert st["status"] == "Mock"
    assert st["is_live_integration"] is False
    assert "MOCK" in st["notes"].upper()


# ---------------------------------------------------------------------------
# 5. On-chain privacy policy check on compiled ABI
# ---------------------------------------------------------------------------

def test_trust_registry_abi_contains_zero_pii_fields():
    abi_path = Path(__file__).resolve().parent.parent / "app" / "contracts" / "SentinelChainTrustRegistry.abi.json"
    assert abi_path.is_file()
    abi = json.loads(abi_path.read_text(encoding="utf-8"))
    banned = {"name", "email", "aadhaar", "pan", "phone", "dob", "marks", "cgpa", "pdf"}
    param_names = set()
    for entry in abi:
        for inp in entry.get("inputs", []):
            param_names.add(inp.get("name", "").lower())
        for out in entry.get("outputs", []):
            param_names.add(out.get("name", "").lower())
    assert param_names.isdisjoint(banned), f"Unexpected PII-like ABI fields: {param_names & banned}"


# ---------------------------------------------------------------------------
# 6. Post-Quantum Cryptography (NIST FIPS 204 ML-DSA-44 Hybrid Signatures)
# ---------------------------------------------------------------------------

def test_pqc_ml_dsa_44_sign_verify_and_tamper_detection():
    from app.services.pqc_service import get_or_create_pqc_keypair, sign_pqc_bytes, verify_pqc_bytes

    pk_b64, sk_bytes, _ = get_or_create_pqc_keypair("org-pqc-unit")
    msg = b'{"claim":"synthetic-degree","cgpa":9.1}'
    sig_b64 = sign_pqc_bytes(sk_bytes, msg)
    assert verify_pqc_bytes(pk_b64, msg, sig_b64) is True
    assert verify_pqc_bytes(pk_b64, b'{"claim":"synthetic-degree","cgpa":9.9}', sig_b64) is False


@pytest.mark.asyncio
async def test_hybrid_vc_verifies_both_ed25519_and_pqc_and_rejects_pqc_tamper(monkeypatch):
    from app.services.pqc_service import PQC_ALGORITHM, PQC_PROOF_TYPE, get_or_create_pqc_keypair, sign_pqc_bytes
    from app.services.vc_crypto_service import canonical_json_bytes

    _, ed_priv, _ = get_or_create_issuer_key("org-hybrid-1")
    ed_pub_pem = export_public_key_pem(ed_priv)
    pqc_pub_b64, pqc_sk, _ = get_or_create_pqc_keypair("org-hybrid-1")

    schema = _schema_obj("academic_qualification_v1")
    org = _org_obj("org-hybrid-1", "PQC Demo Univ", "issuer", "active", ["academic_qualification_v1"], ed_pub_pem)
    org.pqc_public_key_b64 = pqc_pub_b64
    org.pqc_algorithm = PQC_ALGORITHM

    now_iso = datetime.now(timezone.utc).isoformat()
    unsigned = build_canonical_payload(
        credential_id="vc-pqc-1",
        schema_id="academic_qualification_v1",
        schema_version="1.0.0",
        issuer_did="did:sentinel:org:org-hybrid-1",
        holder_ref="did:sentinel:holder:h-pqc",
        claims={"program": "M.Tech PQC Demo", "institution": "PQC Demo Univ", "graduation_year": 2026, "cgpa": 9.2},
        valid_from_iso=now_iso,
        valid_until_iso=(datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
    )
    ed_sig = sign_payload(ed_priv, unsigned)
    pqc_sig = sign_pqc_bytes(pqc_sk, canonical_json_bytes(unsigned))

    env = {
        **unsigned,
        "proof": {"proofValue": ed_sig},
        "pqcProof": {"type": PQC_PROOF_TYPE, "algorithm": PQC_ALGORITHM, "proofValue": pqc_sig},
    }
    vc_rec = SimpleNamespace(
        credential_id="vc-pqc-1",
        issuer_org_id="org-hybrid-1",
        schema_id="academic_qualification_v1",
        credential_json=env,
        status="ACTIVE",
        revocation_reason=None,
        chain_status="NOT_ANCHORED",
    )
    monkeypatch.setattr(Organization, "find_one", AsyncMock(return_value=org))
    monkeypatch.setattr(CredentialSchema, "find_one", AsyncMock(return_value=schema))

    ok_res = await verify_credential(vc_record=vc_rec)
    assert ok_res["outcome"] == "VALID"
    assert ok_res["checks"]["signature_valid"] is True
    assert ok_res["checks"]["pqc_verified"] is True

    # Corrupt ONLY the post-quantum signature while Ed25519 stays valid -> MUST fail!
    bad_pqc_env = {**env, "pqcProof": {**env["pqcProof"], "proofValue": "A" * len(pqc_sig)}}
    bad_res = await verify_credential(envelope=bad_pqc_env)
    assert bad_res["outcome"] == "INVALID_SIGNATURE"
    assert bad_res["checks"]["signature_valid"] is True
    assert bad_res["checks"]["pqc_verified"] is False


# ---------------------------------------------------------------------------
# 7. AES-256-GCM Tamper Detection & Document-Hash Commitment Binding
# ---------------------------------------------------------------------------

def test_aes_256_gcm_roundtrip_and_ciphertext_tamper_rejection(monkeypatch):
    import base64
    from cryptography.exceptions import InvalidTag
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    from app.services.encryption_service import GCM_MAGIC, decrypt_bytes_auto, encrypt_bytes_gcm

    monkeypatch.setenv("AES_256_GCM_KEY_B64", base64.b64encode(AESGCM.generate_key(bit_length=256)).decode("ascii"))
    raw = b"%PDF-1.4\nSynthetic AES-256-GCM confidential document"
    blob, mode = encrypt_bytes_gcm(raw)
    assert mode == "env"
    assert blob.startswith(GCM_MAGIC)
    assert decrypt_bytes_auto(blob) == raw

    # Flip 1 byte in ciphertext/tag -> authenticated GCM decryption MUST reject!
    tampered = bytearray(blob)
    tampered[-1] ^= 0x01
    with pytest.raises(InvalidTag):
        decrypt_bytes_auto(bytes(tampered))


@pytest.mark.asyncio
async def test_document_sha256_bound_and_commitment_tamper_rejected(monkeypatch):
    from app.services.pqc_service import PQC_ALGORITHM, PQC_PROOF_TYPE, get_or_create_pqc_keypair, sign_pqc_bytes
    from app.services.vc_crypto_service import canonical_json_bytes

    _, ed_priv, _ = get_or_create_issuer_key("org-commit-1")
    ed_pub_pem = export_public_key_pem(ed_priv)
    pqc_pub_b64, pqc_sk, _ = get_or_create_pqc_keypair("org-commit-1")

    schema = _schema_obj("academic_qualification_v1")
    org = _org_obj("org-commit-1", "Commit Univ", "issuer", "active", ["academic_qualification_v1"], ed_pub_pem)
    org.pqc_public_key_b64 = pqc_pub_b64
    org.pqc_algorithm = PQC_ALGORITHM

    doc_hash = compute_sha256(b"%PDF-1.4 synthetic source doc")
    unsigned = build_canonical_payload(
        credential_id="vc-commit-1",
        schema_id="academic_qualification_v1",
        schema_version="1.0.0",
        issuer_did="did:sentinel:org:org-commit-1",
        holder_ref="did:sentinel:holder:hc1",
        claims={"program": "B.Tech AI", "institution": "Commit Univ", "graduation_year": 2026, "cgpa": 9.0},
        valid_from_iso=datetime.now(timezone.utc).isoformat(),
        valid_until_iso=(datetime.now(timezone.utc) + timedelta(days=30)).isoformat(),
        source_document_sha256=doc_hash,
    )
    nonce = generate_nonce()
    _, commitment = build_salted_commitment(unsigned, nonce)
    env = {
        **unsigned,
        "proof": {"proofValue": sign_payload(ed_priv, unsigned)},
        "pqcProof": {"type": PQC_PROOF_TYPE, "algorithm": PQC_ALGORITHM, "proofValue": sign_pqc_bytes(pqc_sk, canonical_json_bytes(unsigned))},
    }
    vc_rec = SimpleNamespace(
        credential_id="vc-commit-1",
        issuer_org_id="org-commit-1",
        schema_id="academic_qualification_v1",
        credential_json=env,
        commitment_nonce=nonce,
        commitment_hash=commitment,
        status="ACTIVE",
        revocation_reason=None,
        chain_status="NOT_ANCHORED",
    )
    monkeypatch.setattr(Organization, "find_one", AsyncMock(return_value=org))
    monkeypatch.setattr(CredentialSchema, "find_one", AsyncMock(return_value=schema))

    ok = await verify_credential(vc_record=vc_rec)
    assert ok["outcome"] == "VALID"
    assert ok["checks"]["commitment_verified"] is True
    assert ok["checks"]["document_digest_bound"] is True

    # Tamper stored commitment hash -> MUST fail verification!
    bad_vc = SimpleNamespace(**{**vc_rec.__dict__, "commitment_hash": "0x" + "00" * 32})
    bad = await verify_credential(vc_record=bad_vc)
    assert bad["outcome"] == "INVALID_SIGNATURE"
    assert bad["checks"]["commitment_verified"] is False


def test_document_intelligence_anomaly_score_and_honest_labels():
    pdf_bytes = _make_synthetic_pdf([
        "Degree Certificate",
        "Institution: Demo Univ",
        "Student Name: Test Citizen",
        "Program: B.Tech CS",
        "CGPA: 12.5",  # implausible CGPA!
        "Graduation Year: 2026",
    ])
    res = analyze_document_bytes(pdf_bytes, "bad_cgpa.pdf", "application/pdf")
    assert res["review_status"] == "POSSIBLE_ANOMALY"
    assert res["anomaly_score"] > 0.0
    assert "NOT INTEGRATED" in res["advanced_forgery_detection"]
    assert any(fl["code"] == "IMPLAUSIBLE_CGPA" for fl in res["anomaly_flags"])

