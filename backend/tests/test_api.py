"""HTTP-level checks: health endpoint and authentication on protected routes."""
from __future__ import annotations

from types import SimpleNamespace

from fastapi.testclient import TestClient

import config
import main

client = TestClient(main.app)


def test_health_endpoint_reports_status():
    body = client.get("/api/health").json()
    assert body["status"] == "ok"
    assert {"gemini_configured", "supabase_configured", "langgraph_configured"} <= body.keys()


def test_protected_routes_reject_missing_token_when_supabase_is_configured(monkeypatch):
    monkeypatch.setattr(
        config,
        "get_settings",
        lambda: SimpleNamespace(
            is_supabase_configured=True, supabase_url="", supabase_anon_key="", supabase_jwt_secret=""
        ),
    )
    for method, path in [("get", "/api/documents"), ("get", "/api/agent/activity"), ("get", "/api/health-index")]:
        assert getattr(client, method)(path).status_code == 401, path


def test_forged_token_is_rejected(monkeypatch):
    monkeypatch.setattr(
        config,
        "get_settings",
        lambda: SimpleNamespace(
            is_supabase_configured=True, supabase_url="", supabase_anon_key="", supabase_jwt_secret="real-secret"
        ),
    )
    from jose import jwt

    forged = jwt.encode({"sub": "attacker"}, "wrong-secret", algorithm="HS256")
    res = client.get("/api/documents", headers={"Authorization": f"Bearer {forged}"})
    assert res.status_code == 401
