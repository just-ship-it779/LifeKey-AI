"""
Gemini document understanding layer.

Responsibilities:
  1. Build a carefully structured prompt that instructs Gemini to:
     - Classify the document type
     - Extract all medical values with units, reference ranges and
       abnormality status
     - Generate a plain-language patient-facing summary
     - Flag uncertain or missing fields
     - NEVER invent values not present in the source text

  2. Send the extracted text AND page images to Gemini (multimodal).

  3. Parse the JSON response with strict validation using the Pydantic models.

  4. Fall back gracefully if Gemini is not configured or the API call fails.
"""
from __future__ import annotations

import json
import logging
import re
from decimal import Decimal, InvalidOperation
from typing import Optional

from tenacity import (
    retry,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)

from models import (
    DocumentType,
    ExtractionResult,
    ExtractedValue,
    ValueStatus,
)

logger = logging.getLogger(__name__)

# ─── System prompt ────────────────────────────────────────────────────────────
# The model is told explicitly what it must NOT do, which is as important as
# what it should do for a healthcare application.
SYSTEM_PROMPT = """
You are a precise, careful medical document analyser integrated into LifeKey AI,
a personal medical record management application.

Your task:
  1. Classify the document type.
  2. Extract structured medical information.
  3. Generate a plain-language summary.
  4. Flag fields you are uncertain about.

STRICT RULES — you must follow these without exception:
  • NEVER invent, estimate or infer any numerical value or date that is not
    explicitly present in the document text or visible in the image.
  • If a field cannot be found, set it to null — do not guess.
  • Do NOT diagnose any condition.
  • Do NOT recommend or change any medication.
  • Do NOT make predictions about health outcomes.
  • The summary must be written for a non-specialist patient, using plain language.
  • If you are uncertain about a value, include it in "uncertain_fields".
  • source_text for each extracted value must be a short verbatim quote from the
    document that proves the extracted value is real.

Respond ONLY with a single JSON object — no markdown fences, no commentary.
""".strip()


# ─── Per-document-type extraction hints ──────────────────────────────────────
DOC_TYPE_HINTS: dict[str, str] = {
    "blood_report": (
        "Extract every lab test: test name, measured value, unit, reference range, "
        "and whether the value is normal/low/high/critical. "
        "Common parameters include: CBC (Hb, WBC, Platelets), HbA1c, fasting glucose, "
        "lipid panel, liver enzymes, kidney markers, thyroid hormones, vitamins."
    ),
    "prescription": (
        "Extract: medication names, dosages, frequencies, duration, and any special "
        "instructions. Also note the prescribing doctor and date."
    ),
    "diagnostic_report": (
        "Extract the type of diagnostic test, the findings, any measurements or "
        "dimensions mentioned, and the radiologist/doctor's impression/conclusion."
    ),
    "discharge_summary": (
        "Extract: admission date, discharge date, primary diagnosis, secondary "
        "diagnoses, procedures performed, discharge medications, follow-up plan."
    ),
    "consultation": (
        "Extract: chief complaint, clinical examination findings, provisional "
        "diagnosis, investigation suggestions, management plan."
    ),
    "imaging": (
        "Extract: imaging modality (X-ray/MRI/CT/Ultrasound), body region, "
        "key findings, any measurements, radiologist impression."
    ),
    "vaccination": (
        "Extract: vaccine name, date administered, dose number, batch number "
        "(if present), next due date (if present)."
    ),
}


def _build_user_prompt(
    extracted_text: str,
    hint_doc_type: Optional[str],
    file_name: str,
) -> str:
    type_hint = ""
    if hint_doc_type and hint_doc_type in DOC_TYPE_HINTS:
        type_hint = f"\nDocument type hint from user: {hint_doc_type}\n{DOC_TYPE_HINTS[hint_doc_type]}\n"

    return f"""
Analyse the following medical document and return a JSON object matching exactly
this schema:

{{
  "document_type": "<one of: prescription | blood_report | diagnostic_report | discharge_summary | consultation | imaging | vaccination | other>",
  "document_date": "<ISO 8601 date string or null>",
  "hospital": "<string or null>",
  "doctor": "<string or null>",
  "extracted_values": [
    {{
      "name": "<parameter name>",
      "value": "<value as string>",
      "unit": "<unit or null>",
      "reference_range": "<range string or null>",
      "status": "<normal | low | high | critical | null>",
      "source_text": "<verbatim quote from document proving this value>",
      "confidence": <0.0 to 1.0>
    }}
  ],
  "tags": ["<lowercase topic tag>"],
  "summary": "<2–4 sentence plain-language summary for the patient>",
  "summary_bullet_points": ["<key finding 1>", "...", "(3–6 items)"],
  "uncertain_fields": ["<field names where you are not confident>"],
  "missing_fields": ["<expected fields not found in this document type>"],
  "ocr_was_used": false,
  "overall_confidence": <0.0 to 1.0>
}}

{type_hint}
File name: {file_name}

DOCUMENT TEXT:
---
{extracted_text[:12000]}
---
""".strip()


# ─── Gemini call with retry ───────────────────────────────────────────────────

@retry(
    retry=retry_if_exception_type(Exception),
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=2, max=10),
    reraise=True,
)
def _call_gemini_with_retry(api_key: str, model: str, prompt: str, images: list, system: str) -> str:
    from gemini_client import call_gemini
    return call_gemini(
        api_key=api_key,
        model=model,
        prompt=prompt,
        system_instruction=system,
        temperature=0.0,
        max_output_tokens=4096,
        response_mime_type="application/json",
        images=images,
    )


def _parse_gemini_response(raw: str, ocr_used: bool) -> ExtractionResult:
    """
    Parse the JSON string from Gemini into an ExtractionResult.
    Strips markdown fences if present. Falls back to a safe default on parse errors.
    """
    # Strip ```json ... ``` fences if Gemini wrapped it despite instructions
    cleaned = re.sub(r"^```(?:json)?\s*", "", raw.strip())
    cleaned = re.sub(r"\s*```$", "", cleaned.strip())

    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        logger.warning("Gemini returned invalid JSON: %s — raw: %s", exc, raw[:500])
        return _fallback_result("Gemini returned malformed JSON.", ocr_used)

    # ── Map to Pydantic ───────────────────────────────────────────────────────
    try:
        # extracted_values
        ev_list: list[ExtractedValue] = []
        for ev in data.get("extracted_values", []):
            status_raw = ev.get("status")
            status = None
            if status_raw in ("normal", "low", "high", "critical"):
                status = ValueStatus(status_raw)
            ev_list.append(ExtractedValue(
                name=str(ev.get("name", "")),
                value=str(ev.get("value", "")),
                unit=ev.get("unit"),
                reference_range=ev.get("reference_range"),
                status=status,
                source_text=ev.get("source_text"),
                confidence=ev.get("confidence"),
            ))

        # document_type
        raw_type = data.get("document_type", "other")
        try:
            doc_type = DocumentType(raw_type)
        except ValueError:
            doc_type = DocumentType.other

        return ExtractionResult(
            document_type=doc_type,
            document_date=data.get("document_date") or None,
            hospital=data.get("hospital") or None,
            doctor=data.get("doctor") or None,
            extracted_values=ev_list,
            tags=[str(t).lower() for t in data.get("tags", [])],
            summary=str(data.get("summary", "(No summary generated)")),
            summary_bullet_points=[str(b) for b in data.get("summary_bullet_points", [])],
            uncertain_fields=[str(f) for f in data.get("uncertain_fields", [])],
            missing_fields=[str(f) for f in data.get("missing_fields", [])],
            ocr_was_used=ocr_used,
            overall_confidence=float(data.get("overall_confidence", 0.5)),
        )

    except Exception as exc:
        logger.exception("Failed to map Gemini response to ExtractionResult")
        return _fallback_result(f"Response mapping error: {exc}", ocr_used)


def _fallback_result(reason: str, ocr_used: bool) -> ExtractionResult:
    return ExtractionResult(
        document_type=DocumentType.other,
        summary=f"Automatic extraction failed: {reason}. Please review the document manually.",
        ocr_was_used=ocr_used,
        overall_confidence=0.0,
        uncertain_fields=["all"],
        missing_fields=["all"],
    )


# ─── Grounding check ──────────────────────────────────────────────────────────

_NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
NOT_IN_DOCUMENT = "not found in document text"


def _numbers(text: str) -> set[Decimal]:
    """Numbers in text as Decimals, so '2,10,000' == '210000' and '13.80' == '13.8'."""
    found: set[Decimal] = set()
    for token in _NUMBER.findall(text):
        try:
            found.add(Decimal(token.replace(",", "")))
        except InvalidOperation:
            pass
    return found


def _squash(text: str) -> str:
    return " ".join(text.lower().split())


def flag_ungrounded_values(result: ExtractionResult, document_text: str) -> list[str]:
    """
    Check every extracted value against the document's own text, not the AI's quote of it.

    A numeric value is grounded when all its numbers appear in the text; a text value
    (e.g. 'Positive') when it appears verbatim. Ungrounded values are kept for the user
    to review, but get confidence 0 and are listed in uncertain_fields. Returns their names.
    """
    if not result.extracted_values:
        return []

    if len(document_text.strip()) < 20:
        # Gemini read the page images, but there is no text layer or OCR text to check against.
        note = f"all values ({NOT_IN_DOCUMENT}: no readable text, check each value)"
        if note not in result.uncertain_fields:
            result.uncertain_fields.append(note)
        return [ev.name for ev in result.extracted_values]

    doc_numbers, doc_text = _numbers(document_text), _squash(document_text)
    ungrounded: list[str] = []
    for ev in result.extracted_values:
        value_numbers = _numbers(ev.value)
        grounded = (
            value_numbers <= doc_numbers if value_numbers
            else bool(ev.value.strip()) and _squash(ev.value) in doc_text
        )
        if not grounded:
            ev.confidence = 0.0
            result.uncertain_fields.append(f"{ev.name} = {ev.value} ({NOT_IN_DOCUMENT})")
            ungrounded.append(ev.name)
    return ungrounded


# ─── Main entry point ─────────────────────────────────────────────────────────

def analyse_document(
    extracted_text: str,
    page_images: list,          # list[PIL.Image.Image]
    file_name: str,
    hint_doc_type: Optional[str],
    gemini_api_key: str,
    gemini_model: str,
    ocr_used: bool = False,
) -> tuple[ExtractionResult, list[str]]:
    """
    Call Gemini with text + images and return a structured ExtractionResult.

    Returns:
        (result, processing_steps)  — processing_steps is a human-readable log.
    """
    steps: list[str] = []

    if not gemini_api_key:
        steps.append("⚠️ Gemini API key not configured — returning empty result")
        return _fallback_result("Gemini API key not set.", ocr_used), steps

    # ── Build multimodal content ──────────────────────────────────────────────
    user_prompt = _build_user_prompt(extracted_text, hint_doc_type, file_name)
    max_images = min(len(page_images), 4)
    steps.append(f"Sending text ({len(extracted_text)} chars) + {max_images} page image(s) to Gemini {gemini_model}")

    # ── Call Gemini ───────────────────────────────────────────────────────────
    try:
        raw_response = _call_gemini_with_retry(
            api_key=gemini_api_key,
            model=gemini_model,
            prompt=user_prompt,
            images=page_images[:max_images],
            system=SYSTEM_PROMPT,
        )
        steps.append(f"Gemini responded — parsing structured JSON")
    except Exception as exc:
        logger.exception("Gemini API call failed")
        steps.append(f"⚠️ Gemini call failed: {exc}")
        return _fallback_result(str(exc), ocr_used), steps

    result = _parse_gemini_response(raw_response, ocr_used)
    result.ocr_was_used = ocr_used

    ungrounded = flag_ungrounded_values(result, extracted_text)
    if ungrounded:
        steps.append(
            f"⚠️ {len(ungrounded)} value(s) not found in the document text — marked for review: "
            + ", ".join(ungrounded)
        )

    steps.append(
        f"Extracted {len(result.extracted_values)} value(s), "
        f"confidence={result.overall_confidence:.0%}, "
        f"type={result.document_type.value}"
    )
    if result.uncertain_fields:
        steps.append(f"⚠️ Uncertain fields: {', '.join(result.uncertain_fields)}")

    return result, steps
