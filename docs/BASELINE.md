# Sentinel Chain — Baseline & Local Setup Guide

## Runtime & Tooling Verified on Host
- **Python:** 3.12.10 (virtual environment at `SkillChain-main/.venv`)
- **Node.js:** v26.15.0 / npm 11.21.3
- **Git:** Installed (`C:\Users\hp\AppData\Local\Programs\Git\cmd\git.exe`); local repo not initialized yet
- **Solidity Compiler:** `solc 0.8.35` via `py-solc-x` + `@openzeppelin/contracts ^5.6.1`
- **Database:** MongoDB Atlas (remote; no local `mongod` or Docker installed)

## Environment Variable Names (NO secret values)
Configured in `.env.example` (copy to local `.env`, which is gitignored):
- `MONGODB_URI` (MongoDB Atlas URI including `/skillchain`)
- `JWT_SECRET`
- `JWT_EXPIRE_MINUTES`
- `PINATA_API_KEY`
- `PINATA_SECRET_KEY`
- `PINATA_GATEWAY`
- `POLYGON_RPC_URL` (default: `https://polygon-amoy-bor-rpc.publicnode.com`)
- `POLYGON_CHAIN_ID` (default: `80002`)
- `POLYGON_EXPLORER_URL` (default: `https://amoy.polygonscan.com`)
- `PRIVATE_KEY` (optional; omit for read-only mode)
- `CONTRACT_ADDRESS` (empty until fresh Amoy deployment)
- `FRONTEND_URL` (default: `http://localhost:5173`)
- `ALLOWED_ORIGINS` (default: `http://localhost:5173`)
- `DOCUMENT_ENCRYPTION_KEY` (optional Fernet key)
- `VC_SIGNING_PRIVATE_KEY_B64` (optional 32-byte raw Ed25519 seed)
- `VC_SIGNING_KEY_ID` (optional key identifier)
- `DEMO_ADMIN_PASSWORD` (optional, for `seed.py` only)
- `DEMO_SEED_PASSWORD` (optional, for `seed.py` only)

## Safe Setup Commands (PowerShell)
```powershell
# Backend
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pytest tests\test_sentinel_chain.py -v
.\.venv\Scripts\python.exe seed.py         # after MONGODB_URI is set in .env
.\.venv\Scripts\uvicorn.exe main:app --reload --port 8000

# Frontend
npm --prefix skillchain-frontend install
npm --prefix skillchain-frontend run dev   # http://localhost:5173
npm --prefix skillchain-frontend run build
```

## Baseline Issues Fixed Before Upgrade
- Concatenated/duplicate modules removed in `fraud_service.py`, `ipfs_service.py`, `seed.py`, `app/routers/fraud.py`, `app/routers/analytics.py`, and `app/routers/digilocker.py`.
- Deprecated Polygon Mumbai (`80001`) replaced with Polygon Amoy (`80002`).
- `rpc-amoy.polygon.technology` failed DNS on this host; `https://polygon-amoy-bor-rpc.publicnode.com` verified live (`chain_id=80002`).
- Stale `app/contracts/abi.json` refreshed from `SkillCertificate.sol` via `solc 0.8.35`.
- `tests/conftest.py` import error (`from app import main`) fixed.
- `AuthContext.jsx` `/api/auth/me` parsing fixed (`data.user`).
- `LoginPage.jsx` and `RegisterPage.jsx` replaced with real backend-connected forms.

## Remaining External Prerequisites
- User must populate `MONGODB_URI`, `JWT_SECRET`, `PINATA_API_KEY`, and `PINATA_SECRET_KEY` in local `.env` before starting FastAPI with live MongoDB Atlas connectivity.
- Smart contracts compile cleanly locally but are NOT yet deployed to Polygon Amoy (requires a funded Amoy testnet wallet with POL).
