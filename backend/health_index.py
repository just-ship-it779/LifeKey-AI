"""
LifeKey AI — Health Index Computation.

Analyses the user's medical documents and profile to generate a Health Index
score (0–100) with a breakdown by category.

IMPORTANT SAFETY RULES:
- This score is for personal health awareness only.
- It is NOT a clinical assessment and must never be presented as medical advice.
- Low scores indicate areas to discuss with a doctor, not diagnoses.
- The score is computed from available records only; missing data lowers confidence.
"""
from __future__ import annotations

import json
import logging
import re
from typing import Optional

logger = logging.getLogger(__name__)

HEALTH_INDEX_PROMPT = """
You are analysing a patient's medical records to produce a Health Index score.

ABSOLUTE RULES:
1. Base every score ONLY on data explicitly present in the records provided.
2. NEVER diagnose, treat or recommend medication changes.
3. NEVER invent values not in the records.
4. If a category has no data, return null for that category score.
5. The overall score must reflect the data quality — few records = low confidence.

SCORING TASK:
Produce a JSON object with this exact structure:

{
  "overall_score": <integer 0–100>,
  "confidence": <"high" | "medium" | "low">,
  "confidence_reason": "<one sentence: why confidence is high/medium/low>",
  "categories": [
    {
      "name": "Blood Tests",
      "score": <integer 0–100 or null if no data>,
      "note": "<one sentence summary from records, or 'No blood test records available'>",
      "abnormal_values": ["<value name>: <value> (ref: <range>)"]
    },
    {
      "name": "Cardiovascular",
      "score": <integer 0–100 or null>,
      "note": "<summary>",
      "abnormal_values": []
    },
    {
      "name": "Metabolic",
      "score": <integer 0–100 or null>,
      "note": "<summary>",
      "abnormal_values": []
    },
    {
      "name": "Medications & Allergies",
      "score": <integer 0–100 or null>,
      "note": "<summary of current medications and recorded allergies>",
      "abnormal_values": []
    },
    {
      "name": "Records Completeness",
      "score": <integer 0–100>,
      "note": "<how complete/recent are the records>",
      "abnormal_values": []
    }
  ],
  "positive_findings": ["<brief positive finding from records>"],
  "areas_to_discuss": ["<area worth discussing with doctor, NOT a diagnosis>"],
  "disclaimer": "This Health Index is for personal awareness only. It is not a medical assessment. Please consult your healthcare provider for clinical guidance."
}

SCORING GUIDANCE (apply only to available data):
- Normal reference-range values → score toward 80–100
- Borderline/mildly abnormal values → score toward 60–79
- Multiple abnormal values → score toward 40–59
- Critical values → score toward 20–39
- No data for a category → null
- Overall score = weighted average of non-null categories
- Confidence "high" = 3+ recent blood reports; "medium" = 1–2 reports; "low" = no lab data

Return ONLY the JSON object. No markdown, no explanation outside the JSON.
""".strip()


def compute_health_index(
    user_id: str,
    supabase_url: str,
    supabase_service_role_key: str,
    gemini_api_key: str,
    gemini_model: str = "gemini-2.5-flash",
) -> dict:
    """
    Compute a Health Index score from the user's medical records.

    Returns a dict with overall_score, categories, positive_findings,
    areas_to_discuss and a disclaimer.
    """
    # ── 1. Fetch profile + documents ─────────────────────────────────────────
    profile: dict = {}
    all_docs: list[dict] = []

    if supabase_url and supabase_service_role_key:
        try:
            from supabase import create_client
            supa = create_client(supabase_url, supabase_service_role_key)

            pr = (
                supa.table("profiles")
                .select("name, blood_group, allergies, medications, conditions")
                .eq("id", user_id)
                .single()
                .execute()
            )
            profile = pr.data or {}

            docs_result = (
                supa.table("medical_documents")
                .select(
                    "id, file_name, document_type, document_date, "
                    "hospital, doctor, summary, extracted_values, tags"
                )
                .eq("user_id", user_id)
                .eq("verification_status", "verified")
                .order("document_date", desc=True)
                .limit(20)
                .execute()
            )
            all_docs = docs_result.data or []
        except Exception as exc:
            logger.warning("Health index: data fetch failed: %s", exc)

    # ── 2. Build context ──────────────────────────────────────────────────────
    if not all_docs and not profile:
        return {
            "overall_score": None,
            "confidence": "low",
            "confidence_reason": "No medical records found.",
            "categories": [],
            "positive_findings": [],
            "areas_to_discuss": [],
            "disclaimer": (
                "Upload medical documents and complete your profile to generate "
                "a Health Index."
            ),
            "error": "No data",
        }

    context_lines = ["=== PATIENT PROFILE ==="]
    if profile.get("name"):
        context_lines.append(f"Name: {profile['name']}")
    if profile.get("blood_group"):
        context_lines.append(f"Blood Group: {profile['blood_group']}")
    if profile.get("conditions"):
        context_lines.append(f"Recorded conditions: {json.dumps(profile['conditions'])}")
    if profile.get("allergies"):
        context_lines.append(f"Recorded allergies: {json.dumps(profile['allergies'])}")
    if profile.get("medications"):
        context_lines.append(f"Current medications: {json.dumps(profile['medications'])}")

    context_lines.append(f"\n=== MEDICAL DOCUMENTS ({len(all_docs)} verified records) ===")
    for doc in all_docs:
        context_lines.append(
            f"\nDocument: {doc.get('file_name')} | Type: {doc.get('document_type')} "
            f"| Date: {doc.get('document_date')} | Hospital: {doc.get('hospital', 'N/A')}"
        )
        if doc.get("summary"):
            context_lines.append(f"Summary: {doc['summary'][:300]}")
        if doc.get("extracted_values"):
            evs = doc["extracted_values"]
            for ev in evs[:15]:
                status = ev.get("status", "")
                ref = ev.get("reference_range", "")
                context_lines.append(
                    f"  - {ev.get('name')}: {ev.get('value')} {ev.get('unit', '')} "
                    f"[ref: {ref}] [{status}]"
                )

    context = "\n".join(context_lines)

    # ── 3. Call Gemini ────────────────────────────────────────────────────────
    if not gemini_api_key:
        return {
            "overall_score": None,
            "confidence": "low",
            "confidence_reason": "AI analysis not available — Gemini not configured.",
            "categories": [],
            "positive_findings": [],
            "areas_to_discuss": [],
            "disclaimer": "Configure Gemini API key to enable Health Index.",
            "error": "Gemini not configured",
        }

    raw_response = None
    try:
        from gemini_client import call_gemini
        raw_response = call_gemini(
            api_key=gemini_api_key,
            model=gemini_model,
            prompt=f"Analyse the following records and produce the Health Index JSON:\n\n{context}",
            system_instruction=HEALTH_INDEX_PROMPT,
            temperature=0.0,
            max_output_tokens=2048,
            response_mime_type="application/json",
        )
    except Exception as exc:
        logger.exception("Health index: Gemini call failed")

    if not raw_response:
        return {
            "overall_score": None,
            "confidence": "low",
            "confidence_reason": "AI analysis failed.",
            "categories": [],
            "positive_findings": [],
            "areas_to_discuss": [],
            "disclaimer": "Health Index could not be computed. Please try again.",
            "error": "Gemini call failed",
        }

    # ── 4. Parse JSON response ────────────────────────────────────────────────
    try:
        # Strip markdown fences if present
        clean = re.sub(r"```(?:json)?\s*|\s*```", "", raw_response).strip()
        result = json.loads(clean)
        result["error"] = None
        return result
    except Exception as exc:
        logger.warning("Health index: JSON parse failed: %s", exc)
        return {
            "overall_score": None,
            "confidence": "low",
            "confidence_reason": "Could not parse AI response.",
            "categories": [],
            "positive_findings": [],
            "areas_to_discuss": [],
            "disclaimer": "Health Index could not be computed.",
            "error": f"Parse error: {exc}",
        }
