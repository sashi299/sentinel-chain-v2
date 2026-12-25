# Sentinel Chain — Architecture & Data Flow

## High-Level Component Architecture

```mermaid
flowchart LR
  subgraph UI["React + Vite Frontend (:5173)"]
    LAND["Dashboard (/)"]
    ISS["Issuer Portal (/issuer)"]
    WAL["Citizen Wallet (/wallet)"]
    VER["Verify & Verifier (/verify, /verifier)"]
    DEMO["10-Step Guided Demo (/demo)"]
    ADV["Advanced / Admin (/admin, /assistant, /fraud)"]
  end

  UI --> API["FastAPI Backend (:8000)"]
  API --> AUTH["Auth, RBAC & Demo Sessions\n(JWT + Separate Synthetic Accounts)"]
  API --> DOCS["Document Intelligence\n(PyPDF2 + Rule Heuristics)"]
  API --> VAULT["Encrypted Vault\n(AES-256-GCM + Legacy Fernet)"]
  API --> VC["Hybrid VC Crypto Engine\n(Ed25519 + NIST ML-DSA-44 PQC)"]
  API --> CONSENT["Consent & QR Engine\n(Hashed 1x Tokens + Min Claims)"]
  API --> HEALTH["9-Point Admin Health & Audit"]
  API --> ASST["AI Checklist Assistant\n(Deterministic Demo Rules)"]
  API --> CONN["Connectors\n(DigiLocker: Mock | Storage: Fallback/Pinata)"]
  API --> DB["MongoDB 7.0 / Atlas\n(Beanie 2.2 + PyMongo AsyncMongoClient)"]
  API --> CHAIN["Polygon Amoy (80002) Adapter\n(NOT_ANCHORED until deployed)"]
```

## Credential Issuance, Selective Sharing & Revocation Flow

```mermaid
sequenceDiagram
  participant C as Citizen/Holder
  participant I as Active Issuer
  participant B as Sentinel Backend
  participant V as Active Verifier

  C->>B: Upload synthetic PDF (AES-256-GCM encrypted off-chain, UNVERIFIED_UPLOAD)
  B-->>C: SHA-256 fingerprint + rule-based classification (no auto-verification)
  I->>B: Issue VC referencing source_document_id
  B->>B: Bind source_document_sha256 + Hybrid Ed25519/ML-DSA-44 sign + salted commitment
  B-->>C: Signed VC delivered to Citizen Wallet (chain_status: NOT_ANCHORED)
  V->>B: Create verification request (purpose + 3 requested claims + expiry)
  C->>B: Approve 2 selected claims only (omitting PDF & extra claim)
  B-->>C: Short-lived opaque 1x QR token (NO PII inside QR)
  V->>B: Redeem opaque token
  B->>B: Check expiry, replay (max_uses=1), org, Ed25519 + ML-DSA-44, commitment, revocation
  B-->>V: VALID + 2 approved claims ONLY
  V->>B: Replay same QR token
  B-->>V: HTTP 409 Replay blocked
  I->>B: Revoke credential (with UI confirmation)
  V->>B: Re-verify credential
  B-->>V: REVOKED
```

## Standards Alignment & Honest Deviations

| Standard / Component | Current Implementation | Deviation / Upgrade Path |
|---|---|---|
| **W3C VC Data Model 2.0** | `@context`, `type`, `issuer`, `validFrom`, `validUntil`, `credentialSubject`, `credentialSchema`, `credentialStatus`, `evidence`, `proof` | Uses compact sorted-key UTF-8 JSON canonicalization rather than full JSON-LD URDNA2015. Not formally conformance-certified. |
| **Post-Quantum Cryptography** | Hybrid **`Ed25519 + NIST ML-DSA-44 (FIPS 204)`** via `dilithium-py`; both signatures verified | Pure-Python reference prototype (not side-channel hardened); migrate to `liboqs`/HSM for production. |
| **Document Encryption** | **`AES-256-GCM`** (`SCGCM1` + 96-bit nonce + 128-bit GCM tag) + legacy Fernet decrypt | Keys loaded from `.env`; migrate to KMS/vault rotation in production. |
| **Selective Disclosure** | `minimum_claims_server_enforced` 1× presentation token | Server-enforced, NOT zero-knowledge cryptographic selective disclosure (`BBS+` / `SD-JWT` recommended for production). |
| **Guided Demo Mode** | `/api/demo/session` issues real JWTs for 3 isolated synthetic accounts (`platform_admin` rejected) | Set `ENABLE_GUIDED_DEMO=false` in production environments. |
| **Blockchain Anchoring** | `SentinelChainTrustRegistry.sol` compiled (`solc 0.8.35`), Polygon Amoy RPC live (`80002`) | **NOT DEPLOYED** — credentials honestly display `NOT_ANCHORED` with no simulated tx hashes. |
| **Off-Chain Storage** | Pinata adapter + explicit **`LOCAL_STORAGE_DEV_FALLBACK`** when credentials are empty | `is_real_ipfs: false` in fallback mode. Configure Pinata keys for real IPFS pinning. |
| **DigiLocker** | Isolated adapter (`digilocker_connector.py`) | Strictly **Mock/Sandbox** — no live government API integration. |
| **Document Forensics** | PDF text extract + rule-based `anomaly_score` | Local raster OCR (Tesseract) and trained forgery ML models are **NOT YET IMPLEMENTED**. |
