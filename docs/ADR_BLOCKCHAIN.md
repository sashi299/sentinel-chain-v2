# ADR-001: Blockchain Trust Layer — Polygon Amoy vs. Hyperledger Fabric

- **Status:** Accepted for Prototype (Fabric evaluated as future production target)
- **Date:** 2026-12-25

## Context

The downloaded SkillChain repository used **Web3.py + Solidity ERC-721** (`SkillCertificate.sol`) configured for **Polygon Mumbai** (`chain ID 80001`), which was deprecated in April 2024. The repo also contains no Docker installation on the current local machine.

Sentinel Chain requires:
- An issuer trust registry (register / activate / suspend issuer organizations)
- Credential commitments (opaque `credentialRef`, `issuerRef`, `schemaRef`, salted `commitment`, timestamps, expiry, revocation)
- **Strict privacy:** ZERO PDFs, names, DOB, phone numbers, addresses, Aadhaar/PAN, or marks stored on-chain
- Reliable local/demo verification without depending on deprecated networks

## Decision

1. **Migrate the existing EVM path from Polygon Mumbai (`80001`) to Polygon Amoy (`80002`)** behind the backend adapter (`app/services/blockchain_service.py`).
   - Refuse transactions and ignore deployments targeting deprecated chain ID `80001`.
   - Use verified RPC `https://polygon-amoy-bor-rpc.publicnode.com` (confirmed live `chain_id=80002`, because `rpc-amoy.polygon.technology` failed DNS on this host).
2. **Preserve `SkillCertificate.sol`** for backward compatibility and refresh its stale `app/contracts/abi.json` from `solc 0.8.35`.
3. **Introduce `SentinelChainTrustRegistry.sol`** as the minimal zero-PII trust registry contract for Sentinel Chain commitments (compiled and verified locally, awaiting funded Amoy deployment).
4. **Do NOT silently rewrite to Hyperledger Fabric in this prototype.** Instead, document the Fabric migration path below so the team can decide once multi-organization infrastructure is available.

## Comparison

| Criterion | Polygon Amoy (EVM) — *Current Choice* | Hyperledger Fabric — *Future Consortium Option* |
|---|---|---|
| Existing code reuse | High (`web3.py`, `eth-account`, `py-solc-x`, Solidity) | Low (requires Go/Node/Java chaincode + Fabric SDK) |
| Local demo reliability (no Docker on host) | Works over HTTPS RPC with no local containers | Requires Docker, peers, orderer, MSP/CA containers |
| Multi-org governance / privacy channels | Public ledger (requires strict salted-hash-only design) | Native private channels, MSP identities, endorsement policies |
| Operational complexity | Low for single-team hackathon prototype | High (CA rotation, orderer ops, channel updates) |
| Gas/fee model | Requires testnet POL for writes | Permissioned (no gas fees) |

## On-Chain vs. Off-Chain Policy

| Data | Stored Where | Why |
|---|---|---|
| Original PDFs & images | Encrypted off-chain vault (Fernet AES-128-CBC + HMAC-SHA256) | Privacy, deletion rights, file size |
| Extracted OCR drafts & review edits | MongoDB off-chain | Unverified drafts must never pollute ledger |
| Full signed VC JSON & random commitment nonce | MongoDB off-chain (citizen wallet) | Contains claims; nonce prevents dictionary guessing |
| `issuerRef`, `schemaRef`, `credentialRef`, `commitment`, `issuedAt`, `expiresAt`, `revoked` | On-chain (`SentinelChainTrustRegistry.sol`) | Non-identifying tamper-evident trust anchors |

## Honest Caveats

- A blockchain commitment **alone** does not prove who issued a document or that source data is truthful. Sentinel Chain pairs commitments with **Ed25519 issuer signatures** and an **admin-approved issuer registry**.
- No live contract is deployed yet on Amoy (`CONTRACT_ADDRESS` is empty until funded deployment + `authorizeIssuer` / `registerIssuer` is run).
