"""Approve endpoints must not let one user change another user's document."""
from __future__ import annotations

import sys
import types
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).parent.parent))

import main  # noqa: E402

OWNER, ATTACKER, DOC_ID = "user-a", "user-b", "doc-1"


class FakeQuery:
    """Minimal stand-in for the supabase-py query builder, backed by one table."""

    def __init__(self, rows: list[dict]):
        self.rows, self.filters, self.patch = rows, {}, None

    def select(self, *_):
        return self

    def update(self, patch):
        self.patch = patch
        return self

    def eq(self, col, val):
        self.filters[col] = val
        return self

    def limit(self, _):
        return self

    def execute(self):
        hits = [r for r in self.rows if all(r.get(k) == v for k, v in self.filters.items())]
        for r in hits:
            r.update(self.patch or {})
        return SimpleNamespace(data=hits)


@pytest.fixture
def db(monkeypatch):
    rows = [{"id": DOC_ID, "user_id": OWNER, "hospital": "Original", "verification_status": "pending"}]
    fake = types.ModuleType("supabase")
    fake.create_client = lambda *_: SimpleNamespace(table=lambda _name: FakeQuery(rows))
    monkeypatch.setitem(sys.modules, "supabase", fake)
    monkeypatch.setattr(
        main,
        "get_settings",
        lambda: SimpleNamespace(is_supabase_configured=True, supabase_url="x", supabase_service_role_key="x"),
    )
    return rows


def client_as(user_id: str) -> TestClient:
    main.app.dependency_overrides[main.get_current_user_id] = lambda: user_id
    return TestClient(main.app)


def approve_body(**extra) -> dict:
    return {"workflow_run_id": "r", "document_id": DOC_ID, "file_name": "x.pdf", "file_type": "pdf", **extra}


def test_agent_approve_rejects_other_users_document(db):
    res = client_as(ATTACKER).post("/api/agent/approve", json=approve_body(hospital="Hacked"))
    assert res.status_code == 404
    assert db[0] == {"id": DOC_ID, "user_id": OWNER, "hospital": "Original", "verification_status": "pending"}


def test_agent_approve_rejects_foreign_storage_path(db):
    body = approve_body(document_id="new-doc", storage_path=f"{OWNER}/doc-1/file.pdf")
    assert client_as(ATTACKER).post("/api/agent/approve", json=body).status_code == 403


def test_owner_passes_ownership_check(db):
    # Raises HTTPException on failure; returning None means the save may go ahead.
    supa = sys.modules["supabase"].create_client()
    assert main._require_owned_or_new(supa, DOC_ID, OWNER, f"{OWNER}/{DOC_ID}/f.pdf") is None
    assert main._require_owned_or_new(supa, "new-doc", ATTACKER, None) is None


def test_legacy_approve_rejects_other_users_document(db):
    res = client_as(ATTACKER).post("/api/approve", json={"document_id": DOC_ID, "hospital": "Hacked"})
    assert res.status_code == 404
    assert db[0]["hospital"] == "Original"
    assert db[0]["verification_status"] == "pending"


def test_legacy_approve_works_for_owner(db):
    res = client_as(OWNER).post("/api/approve", json={"document_id": DOC_ID, "hospital": "Updated"})
    assert res.status_code == 200
    assert db[0]["hospital"] == "Updated"
    assert db[0]["verification_status"] == "verified"
