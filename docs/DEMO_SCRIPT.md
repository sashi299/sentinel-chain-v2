# Sentinel Chain — 3-Minute Guided Demo Script (Synthetic Data Only)

> **Prerequisite:** Local MongoDB 7.0 (or Atlas URI in `.env`), FastAPI running on `http://127.0.0.1:8000`, frontend running on `http://localhost:5173`, and `ENABLE_GUIDED_DEMO=true` (default for local dev; set `false` for production).

## Primary Demo: 10-Step Guided Demo (`/demo`) — ~3 Minutes

1. **Landing Page (`/` — 0:20)**
   - Show the simplified **SENTINEL CHAIN** hero, exact 5-item sidebar (`Dashboard`, `Issuer`, `My Wallet`, `Verify`, `Guided Demo`), 4-step visual journey, 3 portal cards, and the honest status strip (`Contract: NOT_DEPLOYED`, `LOCAL_STORAGE_DEV_FALLBACK`, `DigiLocker: Mock`).
   - Click **Launch Guided Demo (3 Min)**.
2. **Role Switcher & Steps 1–2: Upload & Encrypt (0:35)**
   - Point out the **Active Demo Role Switcher** (issues real JWTs for 3 isolated synthetic MongoDB accounts; `platform_admin` is blocked).
   - Click **Run Steps 1–2: Upload & Encrypt PDF** → show `UNVERIFIED_UPLOAD` badge, **`AES-256-GCM (env)`** encryption, and **`SHA-256`** digest.
3. **Steps 3–4: Hybrid PQC Signing & Citizen Wallet (0:40)**
   - Click **Run Step 3: Issue Hybrid Signed VC** → show `Ed25519 + ML-DSA-44 (NIST FIPS 204)`, salted `commitment_hash`, and honest **`NOT_ANCHORED`** chain status.
   - Click **Run Step 4: Verify in Citizen Wallet** → confirms retrieval via real citizen JWT.
4. **Steps 5–7: Partial Consent & One-Time QR (0:40)**
   - Click **Run Step 5: Verifier Requests 3 Claims** (`program`, `cgpa`, `graduation_year`).
   - Click **Run Steps 6–7: Approve 2 Claims & Generate QR** → renders live QR code disclosing **ONLY `cgpa` and `program`** (omitting `graduation_year` and the original PDF).
5. **Steps 8–9: Validation & Replay Protection (0:30)**
   - Click **Run Step 8: Verifier Validates QR** → **`VALID`**, `Hybrid PQC: true`, `Commitment: true`, only the 2 approved claims shown.
   - Click **Run Step 9: Attempt QR Replay** → **`HTTP 409: Presentation token has already been used (replay blocked)`**.
6. **Step 10: Revocation & Re-Verification (0:25)**
   - Click **Run Step 10: Revoke & Re-Verify** → accept the confirmation dialog → issuer revokes and verifier re-checks → **`REVOKED`**.

## Optional Advanced Tour (0:30)
- Expand **Advanced / Admin** in the sidebar to show:
  - **Admin Health & Audit (`/admin`)** — live 9-point health status (MongoDB, storage, `AES-256-GCM`, `Ed25519 + ML-DSA-44`, Polygon Amoy RPC, contract deployment `NOT_DEPLOYED`, last tx `null`, DigiLocker `Mock`, External AI `Not Configured`).
  - **AI Checklist Assistant (`/assistant`)** — deterministic `DEMO CONFIGURATION` checklists with opt-in metadata sharing.
  - **Fraud Check (`/fraud`)** — honestly labeled heuristic placeholder.
- Visit **Verify (`/verify`)** to show public live credential UUID lookup without legacy mock or unverified compliance claims.
