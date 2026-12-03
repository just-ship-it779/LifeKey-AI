"""AI output safeguards: values must come from the document, and the user approves every save."""
from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import gemini_extractor  # noqa: E402
from agent_nodes import node_verify  # noqa: E402
from gemini_extractor import NOT_IN_DOCUMENT, flag_ungrounded_values  # noqa: E402
from models import DocumentType, ExtractedValue, ExtractionResult  # noqa: E402
from workflow import route_after_organise  # noqa: E402

REPORT = """
APOLLO DIAGNOSTICS - LABORATORY REPORT
Haemoglobin             13.80       g/dL        13.0 - 17.0         Normal
Platelet Count          2,10,000    cells/cu mm 1,50,000-4,50,000   Normal
Fasting Blood Glucose   142         mg/dL       70 - 100            HIGH
HIV I & II Antibodies   Non-Reactive
"""


def result_with(*values: tuple[str, str], source_text: str | None = None) -> ExtractionResult:
    return ExtractionResult(
        document_type=DocumentType.blood_report,
        summary="s",
        extracted_values=[
            ExtractedValue(name=n, value=v, confidence=0.95, source_text=source_text) for n, v in values
        ],
    )


def test_values_present_in_the_document_are_left_alone():
    result = result_with(("Haemoglobin", "13.8"), ("Platelets", "210000"), ("Glucose", "142 mg/dL"))
    assert flag_ungrounded_values(result, REPORT) == []
    assert all(ev.confidence == 0.95 for ev in result.extracted_values)
    assert result.uncertain_fields == []


def test_invented_number_is_flagged_even_if_the_ai_quotes_a_matching_source():
    # The AI's own source_text is not trusted: only the real document text counts.
    result = result_with(("Glucose", "250"), source_text="Fasting Blood Glucose 250 mg/dL")
    assert flag_ungrounded_values(result, REPORT) == ["Glucose"]
    assert result.extracted_values[0].confidence == 0.0
    assert result.uncertain_fields == [f"Glucose = 250 ({NOT_IN_DOCUMENT})"]


def test_text_values_must_appear_verbatim():
    result = result_with(("HIV", "Non-Reactive"), ("HBsAg", "Reactive positive"))
    assert flag_ungrounded_values(result, REPORT) == ["HBsAg"]


def test_without_document_text_every_value_needs_checking():
    result = result_with(("Haemoglobin", "13.8"), ("Glucose", "142"))
    assert flag_ungrounded_values(result, "   ") == ["Haemoglobin", "Glucose"]
    assert len(result.uncertain_fields) == 1
    assert NOT_IN_DOCUMENT in result.uncertain_fields[0]


def test_analyse_document_runs_the_check_on_gemini_output(monkeypatch):
    reply = {
        "document_type": "blood_report",
        "summary": "Blood test",
        "extracted_values": [
            {"name": "Haemoglobin", "value": "13.8", "confidence": 0.9},
            {"name": "HbA1c", "value": "9.1", "confidence": 0.9},  # not in the report
        ],
        "overall_confidence": 0.9,
    }
    monkeypatch.setattr(gemini_extractor, "_call_gemini_with_retry", lambda **_: json.dumps(reply))

    result, steps = gemini_extractor.analyse_document(
        extracted_text=REPORT, page_images=[], file_name="cbc.pdf", hint_doc_type=None,
        gemini_api_key="key", gemini_model="m",
    )

    confidences = {ev.name: ev.confidence for ev in result.extracted_values}
    assert confidences == {"Haemoglobin": 0.9, "HbA1c": 0.0}
    assert any("HbA1c" in s and "marked for review" in s for s in steps)


def test_confident_extraction_still_waits_for_user_approval():
    state = {"extracted_values": [], "uncertain_fields": [], "overall_confidence": 0.99}
    out = node_verify(state)
    assert out["requires_user_approval"] is True
    assert route_after_organise({**state, **out}) == "end_pending_approval"
