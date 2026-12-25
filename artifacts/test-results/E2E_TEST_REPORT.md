# SENTINEL CHAIN — End-to-End Browser QA & Screen Recording Report

- **Date (UTC):** `2026-12-25` (`04:51:21Z` → `04:52:26Z`)
- **Frontend:** `http://localhost:5173/` (React 18 + Vite 5, live)
- **Backend:** `http://localhost:8000/` (FastAPI v2.0.0 + local MongoDB `7.0.14`, live)
- **Data Policy:** Synthetic test identities and generated synthetic PDF only. Zero real PII, zero API keys, zero private keys, and zero passwords included in this report.

---

## 1. Recording Metadata & Start/Stop Boundaries

- **Exact Video File:** `artifacts/recordings/SENTINEL_CHAIN_FULL_DEMO.mp4`
- **Codec / Container:** MPEG-4 (`mp4v`) via OpenCV `VideoWriter` from CDP `Page.startScreencast`
- **Resolution:** `1920 × 1080`
- **Frame Rate:** `10.0 fps` (`621` output frames synthesized from `1,595` captured keyframes)
- **Duration:** `62.1 seconds`
- **File Size:** `~13.0 MB` (`13,620,746 bytes`)
- **Playback Verification:** `cv2.VideoCapture` opened successfully; first, middle, and final frames decoded cleanly at `(1080, 1920, 3)`.
- **Start Point:** Browser launched at `1920×1080` → CDP recording started **before** opening `http://localhost:5173/` → visible cursor indicator & click ripple injected → navigated to landing page.
- **Stop Point:** After Admin logout and returning to `http://localhost:5173/` → held final state → `Page.stopScreencast` → flushed & closed MP4 cleanly.

> **Honest Recording Limitation:** Playwright/CDP screencast captures the **entire `1920×1080` Chromium browser viewport** with visible mouse cursor & click ripples, **NOT** the Windows OS desktop/taskbar prior to browser launch.

---

## 2. Completed UI Workflows (`16 / 16 PASS`)

All actions below were performed through the **actual visible browser UI** (clicks, typing, scrolling, dropdowns, checkboxes, and file picker — no direct API shortcuts substituting for UI flows).

| Elapsed | Part | Workflow Step | Result | Notes |
|---:|---|---|---|---|
| `6.0s` | START | Open Sentinel Chain landing page | **PASS** | `http://localhost:5173/`, smooth scroll |
| `8.1s` | PART 1 | Register new citizen via `/register` & land on `/wallet` | **PASS** | Synthetic email `qa.citizen.fe3565@example.org` |
| `9.9s` | PART 1 | Upload synthetic PDF to encrypted vault | **PASS** | `synthetic_degree_demo.pdf`, badge `UNVERIFIED_UPLOAD`, `degree_certificate`, `EXTRACTED` |
| `12.9s` | PART 1 | Citizen logout & re-login via `/login` | **PASS** | Returned to `/wallet` |
| `19.1s` | PART 2 | Issuer signs & issues synthetic academic VC | **PASS** | `academic_qualification_v1` via `/issuer` |
| `23.0s` | PART 3 | Citizen locates newly issued VC in wallet | **PASS** | `ISSUER SIGNED` badge distinct from unverified PDF |
| `28.1s` | PART 4 | Verifier creates consent request | **PASS** | Requested `program, cgpa, graduation_year` |
| `35.5s` | PART 5 | Citizen approves partial claims & generates QR | **PASS** | Unchecked `graduation_year`; rendered QR + opaque token |
| `40.7s` | PART 5 | Verifier redeems QR via `/verifier` | **PASS** | `VALID` + ONLY `cgpa` & `program` disclosed (`graduation_year` omitted) |
| `42.1s` | PART 6 | Attempt to reuse same QR token (replay test) | **PASS** | Blocked with red alert: `Presentation token has already been used (replay blocked)` (`409`) |
| `47.7s` | PART 6 | Issuer revokes credential via `/issuer` | **PASS** | Badge switched to `REVOKED` |
| `53.4s` | PART 7 | AI Checklist Assistant (`/assistant`) | **PASS** | Live MongoDB metadata check dynamically flagged revoked credential under `DEMO CONFIGURATION` |
| `55.0s` | PART 7 | Blockchain verification portal (`/verify`) | **PASS** | Page inspected |
| `60.6s` | PART 7 | Admin dashboard (`/admin`) | **PASS** | Health (`80002`, `Read-Only`), Active vs Suspended orgs, Connectors (`DigiLocker: Mock`, `Pinata: Mock / LOCAL_STORAGE_DEV_FALLBACK`), Audit Logs |
| `61.5s` | PART 7 | Admin logout | **PASS** | Redirected to `/login` |
| `63.7s` | END | Return to Sentinel Chain landing page | **PASS** | Final state captured before stopping recording |

---

## 3. Failed, Expected-Error, or Limited Items (Honest Report)

- **Browser Console / Network Errors:** Exactly **1** console error & **1** failed HTTP request across the entire run — the **intentional `409 Conflict`** from `POST http://localhost:8000/api/consent/presentations/redeem` during Part 6's replay-protection test. Zero unexpected JS/network errors.
- **OS Desktop Capture:** Not captured (CDP captures the full `1920×1080` browser window only).
- **Blockchain Transactions:** No live on-chain transaction was executed or claimed. `CONTRACT_ADDRESS` and `PRIVATE_KEY` remain unset (`Mode: Read-Only`, `Blockchain Signer: Not Configured`, `Chain: NOT_ANCHORED`).
- **External Integrations:**
  - `DigiLocker`: **Mock** (not a live government integration).
  - `Pinata IPFS`: **Mock / `LOCAL_STORAGE_DEV_FALLBACK`** (local disk, not real IPFS).
  - `External LLM`: **Not Configured** (assistant uses deterministic local rules).
  - `Advanced Forgery Detection`: Explicitly displayed in UI as **`NOT YET IMPLEMENTED`**.

---

## 4. Saved Screenshots (`artifacts/screenshots/`)

1. `01_landing.png` — Sentinel Chain landing page & 3-tier trust model
2. `02_citizen_wallet_empty.png` — Freshly registered citizen wallet
3. `03_citizen_document_uploaded.png` — Encrypted PDF upload (`UNVERIFIED_UPLOAD` / `EXTRACTED`)
4. `04_issuer_issued_vc.png` — Authorized issuer issuing Ed25519-signed VC
5. `05_citizen_wallet_with_vc.png` — Citizen wallet separating `ISSUER SIGNED` VC vs. uploaded PDF
6. `06_verifier_request_sent.png` — Verifier consent request confirmation
7. `07_citizen_qr_selective_sharing.png` — Short-lived QR with `Disclosed claims ONLY: cgpa, program`
8. `08_verifier_valid_result.png` — `VALID` verification result showing ONLY approved claims (`Uses remaining: 0`)
9. `09_replay_blocked.png` — `Presentation token has already been used (replay blocked)` alert
10. `10_issuer_revoked.png` — Issuer console showing `REVOKED` credential badge
11. `11_ai_assistant_checklist.png` — AI Checklist Assistant dynamically reporting `REVOKED` credential
12. `12_verify_portal.png` — Public verification portal
13. `13_admin_dashboard.png` — Admin Registry, System Health, Organizations & External Connectors
14. `13b_admin_connectors_audit.png` — Scrolled admin connectors & audit logs view
15. `14_final_landing.png` — Final landing page state at end of recording
