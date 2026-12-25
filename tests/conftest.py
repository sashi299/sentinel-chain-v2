"""Shared pytest configuration for Sentinel Chain backend tests."""

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

# Ensure test env never relies on real secrets or external databases.
os.environ.setdefault("JWT_SECRET", "unit-test-only-ephemeral-secret-not-for-prod-123456")
os.environ.setdefault("MONGODB_URI", "mongodb://localhost:27017/sentinel_test_unused")
os.environ.setdefault("POLYGON_RPC_URL", "https://polygon-amoy-bor-rpc.publicnode.com")
os.environ.setdefault("POLYGON_CHAIN_ID", "80002")
