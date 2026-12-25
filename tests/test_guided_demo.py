"""Tests for local-only Guided Demo router security boundaries."""

from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient

import main as app_main
from app.core.config import settings


@pytest.mark.asyncio
async def test_demo_status_never_exposes_admin():
    transport = ASGITransport(app=app_main.app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.get("/api/demo/status")
        assert r.status_code == 200
        data = r.json()
        assert data["admin_excluded"] is True
        assert "platform_admin" not in data["available_roles"]


@pytest.mark.asyncio
async def test_demo_session_rejects_platform_admin_role():
    transport = ASGITransport(app=app_main.app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.post("/api/demo/session", json={"role": "platform_admin"})
        assert r.status_code == 422


@pytest.mark.asyncio
async def test_demo_session_blocked_when_disabled(monkeypatch):
    monkeypatch.setattr(settings, "ENABLE_GUIDED_DEMO", False)
    transport = ASGITransport(app=app_main.app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        r = await client.post("/api/demo/session", json={"role": "citizen"})
        assert r.status_code == 403
