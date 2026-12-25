# SENTINEL CHAIN

**Your Identity. Your Documents. Your Trust.**

An independent post-quantum digital identity, credential, and document verification platform evolved incrementally from the downloaded SkillChain repository. Works independently without DigiLocker (optional DigiLocker adapter is strictly labeled **Mock/Sandbox**).

## Unified Portals & Navigation
Main navigation is simplified to **5 items**:
- **Dashboard (`/`)** — Compact institutional overview, 4-step trust journey, 3 portal cards, and honest prototype status strip.
- **Issuer (`/issuer`)** — Authorize synthetic documents, compute `SHA-256` digests, issue hybrid **`Ed25519 + NIST ML-DSA-44`** signed credentials, view issuance history, and revoke credentials (with confirmation prompt).
- **My Wallet (`/wallet`)** — Upload PDFs encrypted off-chain with **`AES-256-GCM`**, view issued credentials + `NOT_ANCHORED` / commitment status, approve minimum selected claims, and generate short-lived **1× opaque QR** presentations.
- **Verify (`/verify` & `/verifier`)** — Public credential UUID lookup (live `/api/credentials/verify`, zero legacy mock claims) plus authenticated Verifier Console for creating verification requests, redeeming 1× QR tokens, blocking replay (`409`), and re-checking revocation (`REVOKED`).
- **Guided Demo (`/demo`)** — Interactive **10-step live demo** running against real FastAPI endpoints, real cryptography, and 3 separate synthetic MongoDB accounts (`guided.citizen@sentinel.demo`, `guided.issuer@sentinel.demo`, `guided.verifier@sentinel.demo`) with a convenient role switcher (`platform_admin` is excluded; disable with `ENABLE_GUIDED_DEMO=false` in production).

Collapsible **Advanced / Admin** sidebar section:
- **AI Checklist Assistant (`/assistant`)** — Deterministic `DEMO CONFIGURATION` checklists (opt-in metadata only).
- **Fraud Check (`/fraud`)** — Rule-based / placeholder heuristic module (NOT a trained forgery detector).
- **Admin Health & Audit (`/admin`)** — Live 9-point health dashboard (MongoDB, storage mode, encryption, signing keys, Polygon RPC, contract deployment, last confirmed tx, DigiLocker mode, external AI status) and audit logs.
- **Legacy Analytics (`/dashboard`)** — Preserved SkillChain analytics view.

## Documentation
- [Final Audit Report](docs/FINAL_AUDIT_REPORT.md)
- [Architecture & Standards Deviations](docs/ARCHITECTURE.md)
- [Blockchain ADR (Polygon Amoy vs. Hyperledger Fabric)](docs/ADR_BLOCKCHAIN.md)
- [Role & Permission Matrix](docs/ROLE_MATRIX.md)
- [Baseline & Setup Guide](docs/BASELINE.md)
- [3-Minute Guided Demo Script](docs/DEMO_SCRIPT.md)

## Verified Local Setup (Windows PowerShell)

### 1. Environment Variables
Copy `.env.example` to `.env` and fill in your values (never commit `.env`):
- **Required:** `MONGODB_URI` (local `mongodb://localhost:27017/skillchain` or MongoDB Atlas URI), `JWT_SECRET`, `POLYGON_RPC_URL` (default: `https://polygon-amoy-bor-rpc.publicnode.com`, chain ID `80002`).
- **Persistent Crypto Keys (recommended for restarts):** `AES_256_GCM_KEY_B64`, `DOCUMENT_ENCRYPTION_KEY` (legacy Fernet decrypt), `VC_SIGNING_PRIVATE_KEY_B64`, `VC_SIGNING_KEY_ID`.
- **Optional:** `PINATA_API_KEY` & `PINATA_SECRET_KEY` (when omitted, backend runs explicitly labeled `LOCAL_STORAGE_DEV_FALLBACK`), `PRIVATE_KEY`, `CONTRACT_ADDRESS`, `ENABLE_GUIDED_DEMO` (`true` for local demo, set `false` for production), `DEMO_ADMIN_PASSWORD`, `DEMO_SEED_PASSWORD`.

### 2. Backend
```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pytest tests\test_sentinel_chain.py tests\test_guided_demo.py -v
.\.venv\Scripts\python.exe seed.py            # optional synthetic base seed
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

### 3. Frontend
```powershell
npm --prefix skillchain-frontend install
npm --prefix skillchain-frontend run dev      # http://localhost:5173
npm --prefix skillchain-frontend run build
```

### 4. Smart Contracts (Compile Only / Deploy to Polygon Amoy)
```powershell
npm install                                   # installs @openzeppelin/contracts ^5.6.1
.\.venv\Scripts\python.exe app\contracts\deploy.py
```

## Key Security & Honesty Principles
- Original documents are encrypted off-chain with **`AES-256-GCM`** (`SCGCM1` + 96-bit nonce + 128-bit auth tag; legacy Fernet decrypt preserved); **ZERO PII or PDFs are stored on-chain** or sent during hash-based sharing.
- Credentials use hybrid **`Ed25519 + NIST ML-DSA-44 (FIPS 204)`** signatures (`dilithium-py` reference prototype — use `liboqs`/HSM in production).
- Unanchored credentials explicitly display **`NOT_ANCHORED`** — no simulated transactions or fake explorer links.
- OCR / AI extraction and rule-based anomaly checks are NEVER presented as authenticity verification.
- Zero-knowledge selective disclosure (BBS+/SD-JWT), trained forgery detection ML, and live DigiLocker integration are **NOT YET IMPLEMENTED** and clearly labeled.
- All demo credentials, schemas, and workflow rules are synthetic (`DEMO CONFIGURATION`).
