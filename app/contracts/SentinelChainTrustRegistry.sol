// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title SentinelChainTrustRegistry
 * @notice Minimal, privacy-preserving issuer trust registry and credential commitment ledger.
 *
 * ON-CHAIN DATA POLICY:
 *   Store ONLY opaque hashes/references, timestamps, expiry, and revocation status.
 *   NEVER store names, emails, DOB, phone numbers, addresses, Aadhaar/PAN, marks, or PDFs.
 */
contract SentinelChainTrustRegistry is Ownable {
    enum IssuerStatus {
        Unknown,
        Active,
        Suspended
    }

    struct IssuerRecord {
        IssuerStatus status;
        address wallet;
        uint64 updatedAt;
    }

    struct CredentialRecord {
        bool exists;
        bytes32 issuerRef;
        bytes32 schemaRef;
        bytes32 commitment; // SHA-256(canonicalPayloadHash + ":" + randomNonce)
        uint64 issuedAt;
        uint64 expiresAt;   // 0 means no expiry
        bool revoked;
        uint64 revokedAt;
    }

    mapping(bytes32 => IssuerRecord) public issuers;
    mapping(address => bytes32) public walletToIssuerRef;
    mapping(bytes32 => CredentialRecord) public credentials;

    event IssuerRegistered(bytes32 indexed issuerRef, address indexed wallet, uint64 timestamp);
    event IssuerStatusChanged(bytes32 indexed issuerRef, IssuerStatus status, uint64 timestamp);
    event CredentialAnchored(
        bytes32 indexed credentialRef,
        bytes32 indexed issuerRef,
        bytes32 indexed schemaRef,
        bytes32 commitment,
        uint64 issuedAt,
        uint64 expiresAt
    );
    event CredentialRevoked(
        bytes32 indexed credentialRef,
        bytes32 indexed issuerRef,
        bytes32 reasonCode,
        uint64 revokedAt
    );
    event AuditBatchAnchored(bytes32 indexed batchRef, bytes32 auditHash, uint64 timestamp);

    constructor() Ownable(msg.sender) {}

    function registerIssuer(bytes32 issuerRef, address wallet) external onlyOwner {
        require(issuerRef != bytes32(0), "Invalid issuerRef");
        require(wallet != address(0), "Invalid wallet");
        require(walletToIssuerRef[wallet] == bytes32(0) || walletToIssuerRef[wallet] == issuerRef, "Wallet already bound");

        uint64 ts = uint64(block.timestamp);
        issuers[issuerRef] = IssuerRecord({
            status: IssuerStatus.Active,
            wallet: wallet,
            updatedAt: ts
        });
        walletToIssuerRef[wallet] = issuerRef;
        emit IssuerRegistered(issuerRef, wallet, ts);
    }

    function setIssuerStatus(bytes32 issuerRef, IssuerStatus newStatus) external onlyOwner {
        require(issuers[issuerRef].status != IssuerStatus.Unknown, "Issuer not registered");
        require(newStatus == IssuerStatus.Active || newStatus == IssuerStatus.Suspended, "Invalid status");
        uint64 ts = uint64(block.timestamp);
        issuers[issuerRef].status = newStatus;
        issuers[issuerRef].updatedAt = ts;
        emit IssuerStatusChanged(issuerRef, newStatus, ts);
    }

    function isIssuerActive(bytes32 issuerRef) external view returns (bool) {
        return issuers[issuerRef].status == IssuerStatus.Active;
    }

    function anchorCredential(
        bytes32 credentialRef,
        bytes32 issuerRef,
        bytes32 schemaRef,
        bytes32 commitment,
        uint64 expiresAt
    ) external {
        require(credentialRef != bytes32(0), "Invalid credentialRef");
        require(commitment != bytes32(0), "Invalid commitment");
        require(!credentials[credentialRef].exists, "Credential already anchored");

        IssuerRecord memory issuer = issuers[issuerRef];
        require(issuer.status == IssuerStatus.Active, "Issuer not active");
        require(msg.sender == issuer.wallet, "Caller is not issuer wallet");

        uint64 ts = uint64(block.timestamp);
        if (expiresAt != 0) {
            require(expiresAt > ts, "Expiry must be in the future");
        }

        credentials[credentialRef] = CredentialRecord({
            exists: true,
            issuerRef: issuerRef,
            schemaRef: schemaRef,
            commitment: commitment,
            issuedAt: ts,
            expiresAt: expiresAt,
            revoked: false,
            revokedAt: 0
        });

        emit CredentialAnchored(credentialRef, issuerRef, schemaRef, commitment, ts, expiresAt);
    }

    function revokeCredential(bytes32 credentialRef, bytes32 reasonCode) external {
        CredentialRecord storage rec = credentials[credentialRef];
        require(rec.exists, "Credential not found");
        require(!rec.revoked, "Already revoked");

        IssuerRecord memory issuer = issuers[rec.issuerRef];
        require(msg.sender == issuer.wallet || msg.sender == owner(), "Not authorized to revoke");

        uint64 ts = uint64(block.timestamp);
        rec.revoked = true;
        rec.revokedAt = ts;
        emit CredentialRevoked(credentialRef, rec.issuerRef, reasonCode, ts);
    }

    function recordAuditBatch(bytes32 batchRef, bytes32 auditHash) external onlyOwner {
        require(batchRef != bytes32(0) && auditHash != bytes32(0), "Invalid audit batch");
        emit AuditBatchAnchored(batchRef, auditHash, uint64(block.timestamp));
    }

    function getCredentialStatus(bytes32 credentialRef)
        external
        view
        returns (
            bool exists,
            bytes32 issuerRef,
            bytes32 schemaRef,
            bytes32 commitment,
            uint64 issuedAt,
            uint64 expiresAt,
            bool revoked,
            bool issuerActive
        )
    {
        CredentialRecord memory rec = credentials[credentialRef];
        return (
            rec.exists,
            rec.issuerRef,
            rec.schemaRef,
            rec.commitment,
            rec.issuedAt,
            rec.expiresAt,
            rec.revoked,
            issuers[rec.issuerRef].status == IssuerStatus.Active
        );
    }
}
