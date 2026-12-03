"""
LifeKey AI — Medical Assistant Agent (RAG).

Retrieval pipeline:
  1. Classify the question intent (profile-only, document, comparison, timeline).
  2. Fetch the user's profile (allergies, medications, conditions) from Supabase.
  3. Fetch the user's uploaded medical documents from Supabase.
  4. Apply a date-range filter when the question mentions a time period.
  5. For comparison questions, select the two most recent documents of the
     matched type.
  6. Score remaining documents with keyword + extracted-value matching.
  7. Build a structured context block capped at top-k documents.
  8. Call Gemini with a strict system prompt that forbids invention, diagnosis,
     or medication recommendations.
  9. Parse source citations from the structured ```sources block.
 10. Enrich source metadata and return the final answer.

The user's identity is authenticated by the FastAPI layer before this
function is called — user_id is trusted.
"""
from __future__ import annotations

import logging
import re
from datetime import date, timedelta
from typing import Optional

logger = logging.getLogger(__name__)


# ─── System prompt ────────────────────────────────────────────────────────────

ASSISTANT_SYSTEM_PROMPT = """
You are LifeKey AI's Medical Assistant — a careful, helpful AI that answers
questions about a patient's personal medical records.

═══ ABSOLUTE RULES — never break these ═══
1. Answer ONLY using the records and profile data provided in the context below.
2. NEVER invent, estimate or assume any value, date, medication or diagnosis
   that is not explicitly present in the context.
3. NEVER diagnose any medical condition.
4. NEVER recommend starting, stopping or changing any medication or treatment.
5. NEVER give advice that substitutes for a healthcare professional.
6. If the requested information is NOT in the provided context, respond with
   exactly: "I could not find that information in your uploaded records."
   Then tell the user what records you do have available.
7. For every factual claim drawn from a document, cite it inline as [doc:<id>].
8. Use plain language a non-specialist patient can understand.
9. When values are abnormal, note the reference range from the record — do NOT
   interpret clinical significance or suggest what the patient should do.

═══ SYMPTOM CHECK RULES (when user describes current symptoms) ═══
When a user describes symptoms they are currently experiencing:
- Look through their records for ANY previously documented related conditions,
  abnormal values, or relevant history that a doctor might want to know about.
- Present relevant past findings clearly: "Your records show X, which may be
  relevant to discuss with your doctor."
- NEVER say the symptoms are caused by any condition. Use phrases like
  "worth discussing", "your records show", "your doctor previously noted".
- Always end with: "These symptoms are new and should be evaluated by your
  doctor — do not rely on past records to assess a new symptom."
- If records have nothing relevant, say so clearly and still advise seeing a doctor.

═══ FORMATTING RULES ═══
- Use **bold** for test names and important values.
- Use bullet points for lists of values.
- Keep the answer concise — 3–8 sentences or a short table, not an essay.
- End every answer with a one-line disclaimer reminding the patient to discuss
  findings with their doctor.

═══ SOURCE CITATION FORMAT ═══
After your answer, include a ```sources block in exactly this JSON format:

```sources
[
  {
    "document_id": "<id from context>",
    "document_title": "<file_name from context>",
    "document_date": "<date from context>",
    "excerpt": "<verbatim quote of ≤120 chars proving the stated value>"
  }
]
```

If no document sources apply (e.g. profile-only answer), return: ```sources\n[]\n```
""".strip()


# ─── Intent classification ─────────────────────────────────────────────────────

class Intent:
    PROFILE_ALLERGIES   = "profile_allergies"
    PROFILE_MEDICATIONS = "profile_medications"
    PROFILE_CONDITIONS  = "profile_conditions"
    PROFILE_SUMMARY     = "profile_summary"
    COMPARISON          = "comparison"
    TIMELINE            = "timeline"
    DOCUMENT_SEARCH     = "document_search"
    DOCTOR_PREP         = "doctor_prep"
    SYMPTOM_CHECK       = "symptom_check"
    GENERAL             = "general"


_INTENT_PATTERNS: list[tuple[str, list[str]]] = [
    # Symptom check must be matched early — user describes current symptoms
    (Intent.SYMPTOM_CHECK,       ["i have", "i am feeling", "i feel", "i've been", "i've had",
                                   "symptom", "symptoms", "hurting", "pain in", "ache",
                                   "fatigue", "tired", "nausea", "headache", "dizzy", "dizziness",
                                   "shortness of breath", "chest pain", "swelling", "rash",
                                   "fever", "chills", "cough", "could this be", "is this related",
                                   "does this match", "what could cause", "worried about",
                                   "my symptoms"]),
    (Intent.PROFILE_ALLERGIES,   ["allerg", "allergic", "reaction to", "sensitive to"]),
    (Intent.PROFILE_MEDICATIONS, ["medication", "medicine", "drug", "tablet", "capsule",
                                   "prescription", "currently taking", "what do i take"]),
    (Intent.PROFILE_CONDITIONS,  ["condition", "diagnos", "illness", "disease", "disorder"]),
    (Intent.PROFILE_SUMMARY,     ["my profile", "about me", "who am i", "blood group",
                                   "emergency contact"]),
    (Intent.COMPARISON,          ["compare", "comparison", "vs ", "versus", "difference between",
                                   "changed", "trend", "over time", "last time", "previous"]),
    (Intent.TIMELINE,            ["when was", "date of", "last report", "most recent",
                                   "latest", "oldest", "first", "how many reports"]),
    (Intent.DOCTOR_PREP,         ["doctor visit", "appointment", "prepare", "preparation",
                                   "see my doctor", "consultation", "bring to"]),
    (Intent.DOCUMENT_SEARCH,     ["report", "result", "test", "scan", "imaging", "blood",
                                   "thyroid", "lipid", "glucose", "hba1c", "vitamin",
                                   "discharge", "prescription", "vaccination"]),
]


def _classify_intent(question: str) -> str:
    q = question.lower()
    for intent, patterns in _INTENT_PATTERNS:
        if any(p in q for p in patterns):
            return intent
    return Intent.GENERAL


# ─── Date-range filter ────────────────────────────────────────────────────────

def _extract_date_range(question: str) -> Optional[tuple[str, str]]:
    """
    Return (from_date_iso, to_date_iso) if the question mentions a time period,
    otherwise None.
    """
    q = question.lower()
    today = date.today()

    if "last 3 months" in q or "past 3 months" in q:
        return ((today - timedelta(days=90)).isoformat(), today.isoformat())
    if "last 6 months" in q or "past 6 months" in q:
        return ((today - timedelta(days=183)).isoformat(), today.isoformat())
    if "last year" in q or "past year" in q or "last 12 months" in q:
        return ((today - timedelta(days=365)).isoformat(), today.isoformat())
    if "this year" in q:
        return (f"{today.year}-01-01", today.isoformat())
    if "last 2 years" in q or "past 2 years" in q:
        return ((today - timedelta(days=730)).isoformat(), today.isoformat())

    # Match "since YYYY" or "from YYYY"
    m = re.search(r"\b(?:since|from)\s+(\d{4})\b", q)
    if m:
        return (f"{m.group(1)}-01-01", today.isoformat())

    return None


# ─── Keyword relevance scoring ────────────────────────────────────────────────

_KEYWORD_GROUPS: list[tuple[list[str], float]] = [
    (["hba1c", "hemoglobin a1c", "glycated", "diabetes", "blood sugar", "glucose", "fasting glucose"], 1.0),
    (["cholesterol", "ldl", "hdl", "triglyceride", "lipid panel"],                                     0.9),
    (["blood pressure", "hypertension", "systolic", "diastolic"],                                       0.9),
    (["thyroid", "tsh", "free t3", "free t4", "hypothyroid", "hyperthyroid"],                          0.9),
    (["kidney", "creatinine", "urea", "bun", "gfr", "renal function"],                                 0.8),
    (["liver", "sgot", "sgpt", "bilirubin", "alt", "ast", "liver function"],                           0.8),
    (["hemoglobin", "haemoglobin", "rbc", "wbc", "platelet", "cbc", "complete blood count"],           0.8),
    (["allergy", "allergic", "reaction", "sensitivity"],                                                0.9),
    (["discharge", "admission", "inpatient", "surgery", "procedure", "operation"],                      0.7),
    (["xray", "x-ray", "mri", "ct scan", "ultrasound", "imaging", "radiology", "echo"],                0.7),
    (["vaccination", "vaccine", "immunization", "booster"],                                             0.8),
    (["vitamin d", "vitamin b12", "b12", "folate", "ferritin", "iron"],                                 0.7),
    (["consultation", "visit", "clinic", "physician", "specialist", "referral"],                        0.5),
    (["prescription", "medication", "medicine", "drug", "tablet", "capsule", "dose", "dosage"],        0.9),
    (["ecg", "ekg", "electrocardiogram", "heart", "cardiac"],                                          0.7),
    (["urine", "urinalysis", "urine culture", "urine routine"],                                        0.6),
    (["stool", "h pylori", "occult blood"],                                                             0.5),
    (["covid", "pcr", "antigen", "antibody", "serology"],                                               0.6),
]


def _score_document(doc: dict, question: str) -> float:
    q_lower = question.lower()
    score = 0.0

    # Build a bag of words from the document's text fields
    bag = " ".join(filter(None, [
        str(doc.get("file_name", "")),
        str(doc.get("document_type", "")).replace("_", " "),
        str(doc.get("hospital", "")),
        str(doc.get("doctor", "")),
        str(doc.get("summary", "")),
        " ".join(str(t) for t in (doc.get("tags") or [])),
    ])).lower()

    # Keyword groups
    for keywords, weight in _KEYWORD_GROUPS:
        q_hit = any(kw in q_lower for kw in keywords)
        d_hit = any(kw in bag for kw in keywords)
        if q_hit and d_hit:
            score += weight

    # Extracted-value name matching
    for ev in (doc.get("extracted_values") or []):
        name = str(ev.get("name", "")).lower()
        for word in q_lower.split():
            if len(word) >= 4 and word in name:
                score += 0.4
                break

    # Document type mentioned explicitly
    doc_type_readable = doc.get("document_type", "").replace("_", " ")
    if doc_type_readable and doc_type_readable in q_lower:
        score += 0.7

    # Recency bonus — most recent documents score higher
    date_str = doc.get("document_date", "")
    if date_str and len(date_str) >= 4:
        try:
            yr = int(date_str[:4])
            today_yr = date.today().year
            if yr == today_yr:
                score += 0.4
            elif yr == today_yr - 1:
                score += 0.2
        except ValueError:
            pass

    return min(score, 4.0)


# ─── Comparison document selection ────────────────────────────────────────────

def _select_comparison_docs(docs: list[dict], question: str) -> list[dict]:
    """
    For comparison questions, return up to 4 documents of the most-relevant
    type, sorted newest-first so Gemini can describe the trend.
    """
    q_lower = question.lower()

    # Determine which document type the user wants to compare
    type_priority = [
        ("blood_report",       ["blood", "hba1c", "glucose", "cbc", "lipid", "cholesterol",
                                 "thyroid", "liver", "kidney", "creatinine"]),
        ("prescription",       ["medication", "prescription", "drug", "medicine"]),
        ("diagnostic_report",  ["diagnostic", "report", "finding"]),
        ("imaging",            ["xray", "x-ray", "mri", "ct", "ultrasound", "scan", "imaging"]),
        ("discharge_summary",  ["discharge", "admission", "hospital stay"]),
        ("consultation",       ["consultation", "visit", "clinic"]),
    ]

    for doc_type, keywords in type_priority:
        if any(kw in q_lower for kw in keywords):
            matching = [d for d in docs if d.get("document_type") == doc_type]
            if len(matching) >= 2:
                # Sort newest first
                return sorted(
                    matching,
                    key=lambda d: d.get("document_date") or "",
                    reverse=True,
                )[:4]

    # Fallback: return top-scored docs
    return sorted(docs, key=lambda d: d.get("document_date") or "", reverse=True)[:4]


# ─── Context builder ──────────────────────────────────────────────────────────

def _build_profile_context(profile: dict) -> str:
    """Format the user profile for the Gemini prompt."""
    if not profile:
        return ""
    lines = ["=== PATIENT PROFILE ==="]

    name = profile.get("name") or profile.get("full_name", "")
    blood = profile.get("blood_group") or profile.get("bloodGroup", "")
    dob   = profile.get("date_of_birth") or profile.get("dateOfBirth", "")

    if name:   lines.append(f"Name: {name}")
    if blood:  lines.append(f"Blood Group: {blood}")
    if dob:    lines.append(f"Date of Birth: {dob}")

    allergies = profile.get("allergies", [])
    if allergies:
        lines.append("\nRecorded Allergies (user-confirmed):")
        for a in allergies:
            sev  = a.get("severity", "unknown")
            note = a.get("notes", "")
            lines.append(f"  • {a.get('name','?')} — Severity: {sev}"
                         + (f" — Notes: {note}" if note else ""))
    else:
        lines.append("\nRecorded Allergies: None on record")

    medications = profile.get("medications", [])
    if medications:
        lines.append("\nCurrent Medications (user-recorded):")
        for m in medications:
            freq = m.get("frequency", "")
            by   = m.get("prescribedBy") or m.get("prescribed_by", "")
            lines.append(f"  • {m.get('name','?')} {m.get('dosage','')} — {freq}"
                         + (f" (prescribed by {by})" if by else ""))
    else:
        lines.append("\nCurrent Medications: None recorded")

    conditions = profile.get("conditions", [])
    if conditions:
        lines.append("\nMedical Conditions (user-confirmed):")
        for c in conditions:
            since  = c.get("diagnosedDate") or c.get("diagnosed_date", "")
            status = c.get("status", "")
            lines.append(f"  • {c.get('name','?')}"
                         + (f" — since {since}" if since else "")
                         + (f" [{status}]" if status else ""))

    return "\n".join(lines)


def _build_document_context(docs: list[dict]) -> str:
    """Format selected documents as a compact context block."""
    if not docs:
        return "(No relevant documents found)"

    lines: list[str] = ["=== MEDICAL RECORDS ==="]
    for doc in docs:
        doc_id    = doc.get("id", "?")
        file_name = doc.get("file_name", "unknown")
        doc_type  = doc.get("document_type", "other")
        doc_date  = doc.get("document_date", "unknown")
        hospital  = doc.get("hospital") or "unknown"
        doctor    = doc.get("doctor") or "unknown"

        lines.append(
            f"\n[doc:{doc_id}]  {file_name}"
            f"\n  Type: {doc_type} | Date: {doc_date} | Hospital: {hospital} | Doctor: {doctor}"
        )

        summary = (doc.get("summary") or "").strip()
        if summary:
            lines.append(f"  Summary: {summary[:500]}")

        values = doc.get("extracted_values") or []
        if values:
            lines.append("  Extracted Values:")
            for ev in values[:20]:
                name   = ev.get("name", "?")
                value  = ev.get("value", "?")
                unit   = ev.get("unit", "") or ""
                ref    = ev.get("reference_range", "") or ""
                status = ev.get("status", "") or ""
                src    = ev.get("source_text", "") or ""
                flag   = " ⚠️" if status in ("high", "low", "critical") else ""
                lines.append(
                    f"    • {name}: {value} {unit}  [ref: {ref}] [{status}]{flag}"
                    + (f'  — from: "{src[:80]}"' if src else "")
                )

    return "\n".join(lines)


# ─── Source parser ────────────────────────────────────────────────────────────

def _parse_sources(raw: str) -> tuple[str, list[dict]]:
    """
    Extract the ```sources JSON block from Gemini's response.
    Returns (clean_answer_text, sources_list).
    Strips the block even if Gemini wraps it differently.
    """
    import json

    # Try the structured block first
    block_pattern = r"```sources\s*([\s\S]*?)\s*```"
    m = re.search(block_pattern, raw)
    sources: list[dict] = []

    if m:
        try:
            sources = json.loads(m.group(1))
        except Exception:
            sources = []
        answer = raw[:m.start()].strip()
    else:
        # Gemini sometimes returns a bare JSON array at the end
        array_pattern = r"\[\s*\{[\s\S]*?\}\s*\]\s*$"
        m2 = re.search(array_pattern, raw.strip())
        if m2:
            try:
                sources = json.loads(m2.group(0))
                answer = raw[:raw.rfind(m2.group(0))].strip()
            except Exception:
                answer = raw.strip()
        else:
            answer = raw.strip()

    # Normalise source dicts
    normalised: list[dict] = []
    for s in sources:
        if isinstance(s, dict):
            normalised.append({
                "document_id":    s.get("document_id", ""),
                "document_title": s.get("document_title", ""),
                "document_date":  s.get("document_date", ""),
                "excerpt":        (s.get("excerpt") or "")[:150],
            })

    return answer, normalised


# ─── Main entry point ─────────────────────────────────────────────────────────

def answer_medical_question(
    question: str,
    user_id: str,
    supabase_url: str,
    supabase_service_role_key: str,
    gemini_api_key: str,
    gemini_model: str = "gemini-1.5-flash",
    top_k: int = 6,
    conversation_history: Optional[list[dict]] = None,
) -> dict:
    """
    Answer a medical question using the user's records and profile (RAG).

    Returns:
        {
            "answer": str,
            "sources": list[dict],
            "intent": str,
            "records_searched": int,
            "records_used": int,
            "error": str | None,
        }
    """
    # ── 1. Classify intent ────────────────────────────────────────────────────
    intent = _classify_intent(question)

    # ── 2. Fetch profile from Supabase ────────────────────────────────────────
    profile: dict = {}
    if supabase_url and supabase_service_role_key:
        try:
            from supabase import create_client
            supa = create_client(supabase_url, supabase_service_role_key)
            pr = (
                supa.table("profiles")
                .select("full_name, blood_group, date_of_birth, allergies, medications, conditions")
                .eq("id", user_id)
                .single()
                .execute()
            )
            profile = pr.data or {}
        except Exception as exc:
            logger.debug("RAG: profile fetch failed: %s", exc)

    # ── 3. Fetch documents ────────────────────────────────────────────────────
    all_docs: list[dict] = []
    if supabase_url and supabase_service_role_key:
        try:
            from supabase import create_client
            supa = create_client(supabase_url, supabase_service_role_key)
            result = (
                supa.table("medical_documents")
                .select(
                    "id, file_name, document_type, document_date, "
                    "hospital, doctor, summary, extracted_values, tags"
                )
                .eq("user_id", user_id)
                .order("document_date", desc=True)
                .execute()
            )
            all_docs = result.data or []
        except Exception as exc:
            logger.warning("RAG: document fetch failed: %s", exc)

    # ── 4. Apply date-range filter ────────────────────────────────────────────
    date_range = _extract_date_range(question)
    filtered_docs = all_docs
    if date_range:
        from_d, to_d = date_range
        filtered_docs = [
            d for d in all_docs
            if d.get("document_date") and from_d <= d["document_date"] <= to_d
        ]
        # If the filter removes everything, fall back to all docs
        if not filtered_docs:
            filtered_docs = all_docs

    # ── 5. Select relevant documents ──────────────────────────────────────────
    if intent == Intent.COMPARISON:
        selected_docs = _select_comparison_docs(filtered_docs, question)
    else:
        scored = sorted(
            [(d, _score_document(d, question)) for d in filtered_docs],
            key=lambda x: x[1],
            reverse=True,
        )
        # Docs with any keyword match, capped at top_k
        selected_docs = [d for d, s in scored if s > 0][:top_k]
        # If nothing scored, include the most recent top_k docs
        if not selected_docs:
            selected_docs = [d for d, _ in scored[:top_k]]

    # ── 6. Build context ──────────────────────────────────────────────────────
    # Profile-only intents don't need document context
    # Symptom check needs ALL documents + profile
    profile_only = intent in (
        Intent.PROFILE_ALLERGIES,
        Intent.PROFILE_MEDICATIONS,
        Intent.PROFILE_CONDITIONS,
        Intent.PROFILE_SUMMARY,
    )

    profile_ctx  = _build_profile_context(profile)
    document_ctx = _build_document_context(selected_docs) if not profile_only else ""

    # For profile questions, still include prescriptions if medications asked
    if intent == Intent.PROFILE_MEDICATIONS and not profile_only:
        rx_docs = [d for d in all_docs if d.get("document_type") == "prescription"][:3]
        document_ctx = _build_document_context(rx_docs)

    # Early return: if no data at all
    if not profile and not all_docs:
        return {
            "answer": (
                "I could not find any medical records or profile data for your account. "
                "Please upload documents or complete your health profile before asking questions."
            ),
            "sources": [],
            "intent": intent,
            "records_searched": 0,
            "records_used": 0,
            "error": "No data available",
        }

    # ── 7. Build conversation history block ───────────────────────────────────
    history_block = ""
    if conversation_history:
        # Include the last 4 turns for multi-turn context
        recent = conversation_history[-8:]  # 4 user + 4 assistant turns
        history_lines = []
        for msg in recent:
            role = msg.get("role", "user")
            content = str(msg.get("content", ""))[:400]
            history_lines.append(f"{role.upper()}: {content}")
        if history_lines:
            history_block = (
                "\n=== PREVIOUS CONVERSATION (last 4 turns) ===\n"
                + "\n".join(history_lines)
                + "\n"
            )

    # ── 8. Build the final prompt ─────────────────────────────────────────────
    context_parts = []
    if profile_ctx:
        context_parts.append(profile_ctx)
    if document_ctx:
        context_parts.append(document_ctx)
    if date_range:
        from_d, to_d = date_range
        context_parts.append(
            f"\n(Note: the user asked about the period {from_d} to {to_d}. "
            f"Only records within this period were included above.)"
        )

    prompt = (
        "\n\n".join(context_parts)
        + history_block
        + f"\n\nPATIENT'S QUESTION: {question}\n\n"
        "Answer carefully following all system rules. "
        "If the answer cannot be found in the context above, say so explicitly."
    )

    # ── 9. Call Gemini ────────────────────────────────────────────────────────
    if not gemini_api_key:
        # No Gemini configured — return context-only
        no_gemini_answer = (
            "AI answer generation is not available (Gemini API key not configured).\n\n"
            "Here is the relevant data found in your records:\n\n"
        )
        if profile_ctx:
            no_gemini_answer += profile_ctx + "\n\n"
        if document_ctx:
            no_gemini_answer += document_ctx
        return {
            "answer": no_gemini_answer,
            "sources": [],
            "intent": intent,
            "records_searched": len(all_docs),
            "records_used": len(selected_docs),
            "error": "Gemini not configured",
        }

    try:
        from gemini_client import call_gemini
        raw = call_gemini(
            api_key=gemini_api_key,
            model=gemini_model,
            prompt=prompt,
            system_instruction=ASSISTANT_SYSTEM_PROMPT,
            temperature=0.05,
            max_output_tokens=2048,
        )

    except Exception as exc:
        logger.exception("RAG: Gemini call failed")
        return {
            "answer": (
                "I'm sorry — I couldn't process your question right now due to a technical error. "
                "Please try again in a moment."
            ),
            "sources": [],
            "intent": intent,
            "records_searched": len(all_docs),
            "records_used": len(selected_docs),
            "error": str(exc),
        }

    # ── 10. Parse and enrich sources ─────────────────────────────────────────
    answer, sources = _parse_sources(raw)

    doc_map = {d["id"]: d for d in selected_docs}
    enriched: list[dict] = []
    for src in sources:
        doc_id = src.get("document_id", "")
        meta   = doc_map.get(doc_id, {})
        enriched.append({
            "document_id":    doc_id,
            "document_title": src.get("document_title") or meta.get("file_name", ""),
            "document_date":  src.get("document_date") or meta.get("document_date", ""),
            "excerpt":        src.get("excerpt", ""),
        })

    return {
        "answer":           answer,
        "sources":          enriched,
        "intent":           intent,
        "records_searched": len(all_docs),
        "records_used":     len(selected_docs),
        "error":            None,
    }
