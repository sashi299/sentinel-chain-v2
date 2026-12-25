# Sentinel Chain — Role & Permission Matrix

| Capability | Citizen / Holder (`citizen`/`learner`) | Issuer (`issuer`/`institute`) | Verifier (`verifier`) | Platform Admin (`platform_admin`) |
|---|---|---|---|---|
| Register / Login / `/api/auth/me` | Yes | Yes (org starts `pending`) | Yes (org starts `pending`) | **No self-register** (seeded via env) |
| Upload / Decrypt / Delete own documents (`/api/documents/*`) | Yes (owner only) | No (only linked ref on issue) | **Denied (403)** | **Denied (403)** |
| View own VC wallet (`/api/credentials/wallet`) | Yes (owner only) | **Denied (403)** | **Denied (403)** | **Denied (403)** |
| Issue signed VC (`/api/credentials/issue`) | **Denied (403)** | Active org + allowed schema only | **Denied (403)** | **Denied (403)** |
| Revoke VC (`/api/credentials/{id}/revoke`) | **Denied (403)** | Issuing active org only | **Denied (403)** | **Denied (403)** |
| Create verification request (`/api/consent/requests`) | **Denied (403)** | **Denied (403)** | Active verifier org only | **Denied (403)** |
| Approve / Deny consent & generate QR | Target citizen only | **Denied (403)** | **Denied (403)** | **Denied (403)** |
| Redeem presentation token | **Denied (403)** | **Denied (403)** | Target verifier org only (1x use + expiry) | **Denied (403)** |
| Generate AI checklist (`/api/assistant/checklist`) | Yes (opt-in metadata) | **Denied (403)** | **Denied (403)** | **Denied (403)** |
| Approve / Suspend organizations & view audit logs (`/api/admin/*`) | **Denied (403)** | **Denied (403)** | **Denied (403)** | Yes (audited) |
| Public credential verification (`/api/credentials/verify`, `/api/certificates/verify/{id}`) | Public | Public | Public | Public |
