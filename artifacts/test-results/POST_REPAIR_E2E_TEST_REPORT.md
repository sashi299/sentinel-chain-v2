# SENTINEL CHAIN — Final Post-Repair Real-Browser E2E Test Report

- **Date (UTC):** `2026-12-25` (`05:36:59Z` → `05:38:07Z`)
- **Frontend:** `http://localhost:5173/` (React 18 + Vite 5, live)
- **Backend:** `http://127.0.0.1:8000/` (FastAPI v2.0.0 + local MongoDB `7.0.14`, live)
- **Secrets Policy:** Synthetic accounts and generated synthetic PDF only. Zero passwords, API keys, JWTs, or private keys included.

---

## 1. Recording Details & Verification
- **Video File:** `artifacts/recordings/SENTINEL_CHAIN_POST_REPAIR_DEMO.mp4`
- **Resolution & FPS:** `1920 × 1080`, `10.0 fps` (`535` frames from `1,640` captured keyframes)
- **Duration:** `53.5 seconds`
- **File Size:** `11.3 MB` (`11,847,200 bytes`)
- **Playback Verification:** `cv2.VideoCapture` verified **`first: true`**, **`mid: true`**, **`last: true`**.
- **Boundaries:** Recording started before navigating to `http://localhost:5173/`; stopped after logging out and returning to `/`. (Honest limitation: CDP screencast captures the full `1920×1080` browser viewport, not the Windows OS desktop taskbar.)

---

## 2. Completed UI Workflows (`15 / 15` Step Groups Covering All 23 Requested Steps — PASS)

| Elapsed | Steps | Workflow | Result | Verified Evidence |
|---:|---|---|---|---|
| `3.8s` | 1 | Landing page | **PASS** | `http://localhost:5173/` |
| `5.5s` | 2 | Register new citizen → `/wallet` | **PASS** | `qa.repair.9182be@example.org` |
| `7.3s` | 3–6 | PDF upload + AES-256-GCM + SHA-256 + vault badge | **PASS** | `UNVERIFIED_UPLOAD`, `AES-256-GCM`, full `SHA-256` |
| `11.7s` | 7–8 | Issuer signs hybrid `Ed25519 + ML-DSA-44` VC | **PASS** | `cred_id=87155d97-b54...` |
| `15.3s` | 9–10 | Wallet shows VC, PQC badge, commitment & `NOT_ANCHORED` | **PASS** | `PQC: ML-DSA-44`, `NOT_ANCHORED`, `AES-256-GCM` |
| `19.3s` | 11–12 | Verifier creates consent request | **PASS** | Requested `program, cgpa, graduation_year` |
| `25.7s` | 13–14 | Citizen approves partial claims & generates QR | **PASS** | Unchecked `graduation_year`; opaque QR shown |
| `29.9s` | 15–16 | Redeem QR → `VALID` + Hybrid PQC + Commitment `VERIFIED` | **PASS** | Only `cgpa` & `program` disclosed; `NOT_ANCHORED` |
| `31.1s` | 17 | Replay same QR token | **PASS** | Blocked (`409` alert shown) |
| `36.3s` | 18 | Issuer revokes credential | **PASS** | `REVOKED` badge shown |
| `40.9s` | 19 | Verifier re-verifies revoked credential | **PASS** | `REVOKED` displayed on Verifier Console |
| `42.9s` | 19b | New `/verify` portal check | **PASS** | 6 green checks + `Not Revoked` ❌ → `REVOKED`; zero legacy claims |
| `47.1s` | 20–21 | Admin 9-point Live System Health | **PASS** | MongoDB `Connected (Live)`, `LOCAL_STORAGE_DEV_FALLBACK`, `AES-256-GCM (env)`, `Ed25519 + ML-DSA-44`, Polygon RPC `80002`, `NOT_DEPLOYED`, `None`, DigiLocker `Mock`, AI `Not Configured` |
| `52.3s` | 22 | AI Checklist Assistant | **PASS** | Dynamically flagged revoked VC under `DEMO CONFIGURATION` |
| `55.2s` | 23 | Final landing page | **PASS** | Returned to `http://localhost:5173/` |

---

## 3. Failed / Expected-Error / Pending Items (Honest Report)
- **Console / Network Errors:** Exactly **1** console error & **1** failed HTTP response during the entire demo — the **intentional `409 Conflict`** on `POST http://localhost:8000/api/consent/presentations/redeem` during the Step 17 replay-protection test. Zero unexpected errors.
- **On-chain Anchoring:** Honestly shows **`NOT_ANCHORED`** (`contract_deployed: false`, `last_confirmed_tx: null`). No deployment or fake tx claimed.
- **External Services:** Pinata IPFS runs in `LOCAL_STORAGE_DEV_FALLBACK`; DigiLocker is `Mock`; External AI Provider is `Not Configured`; Advanced forgery ML is `NOT INTEGRATED (rule-based heuristics only)`.
- **OS Desktop Capture:** Browser viewport (`1920×1080`) only, not Windows OS desktop prior to launch.

---

## 4. Saved Screenshots (`artifacts/screenshots/post_repair_*.png`)
- `post_repair_01_landing.png`
- `post_repair_02_upload_aes_sha256.png`
- `post_repair_03_issuer_vc_issued.png`
- `post_repair_04_wallet_vc_and_vault.png`
- `post_repair_05_qr_selective_sharing.png`
- `post_repair_06_verifier_valid_commitment.png`
- `post_repair_07_replay_blocked.png`
- `post_repair_08_issuer_revoked.png`
- `post_repair_09_verifier_revoked.png`
- `post_repair_10_verify_portal_revoked.png`
- `post_repair_11_admin_health_9points.png`
- `post_repair_12_ai_assistant.png`
- `post_repair_13_final_landing.png`
