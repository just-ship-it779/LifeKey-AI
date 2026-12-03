"""Health Index: data scoping, fallbacks, and parsing of the Gemini response."""
from __future__ import annotations

import sys
import types

import pytest

from health_index import compute_health_index

USER = "user-a"


def run(**overrides):
    args = dict(user_id=USER, supabase_url="https://x.supabase.co", supabase_service_role_key="k", gemini_api_key="g")
    return compute_health_index(**{**args, **overrides})


@pytest.fixture
def records(fake_supabase):
    tables, queries = fake_supabase
    tables["profiles"] = [{"id": USER, "name": "Test User", "blood_group": "O+"}]
    tables["medical_documents"] = [
        {"id": "d1", "user_id": USER, "verification_status": "verified", "file_name": "cbc.pdf",
         "extracted_values": [{"name": "Haemoglobin", "value": "13.8", "status": "normal"}]},
        {"id": "d2", "user_id": "someone-else", "verification_status": "verified", "file_name": "other.pdf"},
    ]
    return queries


@pytest.fixture
def gemini(monkeypatch):
    """Fake gemini_client; set `.reply` to the raw text Gemini should return. Records the prompt."""
    fake = types.ModuleType("gemini_client")
    fake.reply, fake.prompts = "", []

    def call_gemini(**kwargs):
        fake.prompts.append(kwargs["prompt"])
        return fake.reply

    fake.call_gemini = call_gemini
    monkeypatch.setitem(sys.modules, "gemini_client", fake)
    return fake


def test_no_records_returns_no_data_without_calling_ai():
    result = run(supabase_url="", supabase_service_role_key="")
    assert result["overall_score"] is None
    assert result["error"] == "No data"


def test_only_the_users_own_verified_documents_are_read(records, gemini):
    gemini.reply = '{"overall_score": 80}'
    run()
    doc_query = next(q for q in records if q.name == "medical_documents")
    assert doc_query.filters == {"user_id": USER, "verification_status": "verified"}
    assert "cbc.pdf" in gemini.prompts[0]
    assert "other.pdf" not in gemini.prompts[0]


def test_missing_gemini_key_is_reported(records):
    assert run(gemini_api_key="")["error"] == "Gemini not configured"


def test_json_wrapped_in_markdown_fences_is_parsed(records, gemini):
    gemini.reply = '```json\n{"overall_score": 72, "confidence": "medium"}\n```'
    result = run()
    assert result["overall_score"] == 72
    assert result["error"] is None


def test_unparseable_ai_response_becomes_an_error_not_a_crash(records, gemini):
    gemini.reply = "Sorry, I can't help with that."
    result = run()
    assert result["overall_score"] is None
    assert result["error"].startswith("Parse error")
