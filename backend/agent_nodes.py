"""
LifeKey AI — LangGraph agent nodes.

Each function is a pure node: it receives the current AgentState,
does its work and returns a dict of keys to merge back into the state.

Nodes:
  node_extract          — text / OCR extraction  (Document Understanding sub-step 1)
  node_upload_to_storage — upload raw file to Supabase Storage
  node_gemini_analyse   — Gemini multimodal structured extraction
  node_verify           — Verification Agent: cross-checks extracted values
  node_organise         — Medical Record Organizer: category, duplicate check
  node_save             — Tool: persist approved record to Supabase DB
  node_error_handler    — Logs failures and sets graceful fallback state
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from agent_state import AgentState
from extraction import extract
from gemini_extractor import analyse_document

logger = logging.getLogger(__name__)


# ─── Helpers ─────────────────────────────────────────────────────────────────

def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _log_entry(agent: str, action: str, status: str, details: str = "") -> dict[str, Any]:
    return {
        "id": str(uuid.uuid4()),
        "agent_name": agent,
        "action": action,
        "status": status,
        "timestamp": _now_iso(),
        "details": details,
    }


# ─── Node: Text & OCR Extraction ─────────────────────────────────────────────

def node_extract(state: AgentState) -> dict:
    """
    Document Understanding Agent — Step 1.
    Uses PyMuPDF (native text) + Tesseract OCR fallback to extract
    text and page images from the uploaded file.
    """
    agent = "Document Understanding Agent"
    try:
        result = extract(
            file_bytes=state["file_bytes"],
            file_name=state["file_name"],
            tesseract_cmd=state.get("tesseract_cmd", ""),
        )

        log = _log_entry(
            agent, "Text extraction complete",
            "completed",
            f"OCR={result.ocr_used}, pages={result.page_count}, chars={len(result.full_text)}"
        )

        return {
            "extracted_text": result.full_text,
            "page_images": result.page_images,
            "ocr_used": result.ocr_used,
            "page_count": result.page_count,
            "extraction_errors": result.errors,
            "activity_log": [log],
        }

    except Exception as exc:
        logger.exception("node_extract failed")
        return {
            "extracted_text": "",
            "page_images": [],
            "ocr_used": False,
            "page_count": 0,
            "extraction_errors": [str(exc)],
            "error": f"Text extraction failed: {exc}",
            "activity_log": [_log_entry(agent, "Text extraction", "failed", str(exc))],
        }


# ─── Node: Upload to Supabase Storage ────────────────────────────────────────

def node_upload_to_storage(state: AgentState) -> dict:
    """
    Uploads the raw file bytes to Supabase Storage.
    Does NOT create a DB row yet — that happens after user approval.
    """
    agent = "Medical Record Organizer Agent"
    supabase_url = state.get("supabase_url", "")
    service_role_key = state.get("supabase_service_role_key", "")

    if not (supabase_url and service_role_key):
        return {
            "storage_path": None,
            "activity_log": [_log_entry(agent, "Storage upload skipped", "completed",
                                        "Supabase not configured")],
        }

    try:
        from supabase import create_client
        supa = create_client(supabase_url, service_role_key)

        doc_id = state.get("temp_document_id", str(uuid.uuid4()))
        user_id = state["user_id"]
        safe_name = state["file_name"].replace(" ", "_")
        path = f"{user_id}/{doc_id}/{safe_name}"

        # Determine MIME type
        ft = state.get("file_type", "pdf")
        mime = "application/pdf" if ft == "pdf" else ("image/png" if ft == "png" else "image/jpeg")

        supa.storage.from_("medical-documents").upload(
            path, state["file_bytes"], {"content-type": mime}
        )

        return {
            "storage_path": path,
            "activity_log": [_log_entry(agent, "File stored in Supabase Storage", "completed", path)],
        }

    except Exception as exc:
        logger.warning("Storage upload failed: %s", exc)
        return {
            "storage_path": None,
            "activity_log": [_log_entry(agent, "Storage upload", "failed", str(exc))],
        }


# ─── Node: Gemini Analysis ────────────────────────────────────────────────────

def node_gemini_analyse(state: AgentState) -> dict:
    """
    Document Understanding Agent — Step 2.
    Calls Gemini with the extracted text and page images.
    Returns fully structured ExtractionResult fields.
    """
    agent = "Document Understanding Agent"

    result, steps = analyse_document(
        extracted_text=state.get("extracted_text", ""),
        page_images=state.get("page_images", []),
        file_name=state["file_name"],
        hint_doc_type=state.get("document_type_hint"),
        gemini_api_key=state.get("gemini_api_key", ""),
        gemini_model=state.get("gemini_model", "gemini-1.5-flash"),
        ocr_used=state.get("ocr_used", False),
    )

    details = (
        f"type={result.document_type.value}, "
        f"values={len(result.extracted_values)}, "
        f"confidence={result.overall_confidence:.0%}"
    )
    log = _log_entry(agent, "Gemini multimodal analysis complete", "completed", details)

    return {
        "document_type": result.document_type.value,
        "document_date": result.document_date,
        "hospital": result.hospital,
        "doctor": result.doctor,
        "extracted_values": [ev.model_dump() for ev in result.extracted_values],
        "tags": result.tags,
        "summary": result.summary,
        "summary_bullet_points": result.summary_bullet_points,
        "uncertain_fields": result.uncertain_fields,
        "missing_fields": result.missing_fields,
        "overall_confidence": result.overall_confidence,
        "activity_log": [log],
    }


# ─── Node: Verification Agent ─────────────────────────────────────────────────

def node_verify(state: AgentState) -> dict:
    """
    Verification Agent.

    Checks:
    1. Cross-reference extracted values against source text snippets
       (every ExtractedValue must have a non-empty source_text).
    2. Flag values whose source_text doesn't contain the extracted value
       (possible hallucination guard).
    3. Check for possible conflicts with existing records in Supabase.
    4. Always set requires_user_approval = True (the user reviews every extraction).

    Values are checked against the real document text earlier, in
    gemini_extractor.flag_ungrounded_values; checks 1-2 here only compare with the AI's quote.
    """
    agent = "Verification Agent"
    flags: list[str] = []
    conflict_warnings: list[str] = []

    extracted_values: list[dict] = state.get("extracted_values", [])

    # ── 1. Source text cross-reference ───────────────────────────────────────
    for ev in extracted_values:
        src = (ev.get("source_text") or "").lower()
        val = str(ev.get("value", "")).lower()
        name = ev.get("name", "")
        if not src:
            flags.append(f"No source text for '{name}' — cannot verify")
        elif val and len(val) > 1 and val not in src:
            # Value not literally present in source quote — flag it
            flags.append(f"Value mismatch for '{name}': extracted='{ev.get('value')}' not found verbatim in source")

    # ── 2. Uncertain fields carry over ───────────────────────────────────────
    for uf in state.get("uncertain_fields", []):
        flags.append(f"AI uncertain about field: {uf}")

    # ── 3. Supabase conflict check ────────────────────────────────────────────
    supabase_url = state.get("supabase_url", "")
    service_role_key = state.get("supabase_service_role_key", "")
    doc_date = state.get("document_date")
    doc_type = state.get("document_type", "other")

    if supabase_url and service_role_key and doc_date:
        try:
            from supabase import create_client
            supa = create_client(supabase_url, service_role_key)

            # Look for documents of the same type on the same date
            existing = (
                supa.table("medical_documents")
                .select("id, file_name, document_date")
                .eq("user_id", state["user_id"])
                .eq("document_type", doc_type)
                .eq("document_date", doc_date)
                .execute()
            )
            if existing.data:
                for dup in existing.data:
                    conflict_warnings.append(
                        f"A {doc_type} from {doc_date} already exists: {dup.get('file_name', dup.get('id'))}"
                    )
        except Exception as exc:
            logger.debug("Conflict check failed: %s", exc)

    # ── 4. Always pause for the user ─────────────────────────────────────────
    # AI output is a draft: nothing is saved as "verified" until the user approves it
    # on the review screen (POST /api/agent/approve), however confident the model is.
    status = "completed" if not flags else "completed_with_warnings"
    details = f"{len(flags)} flag(s), {len(conflict_warnings)} conflict(s), awaiting user approval"

    return {
        "verification_flags": flags,
        "conflict_warnings": conflict_warnings,
        "verification_passed": len(flags) == 0,
        "requires_user_approval": True,
        "activity_log": [_log_entry(agent, "Verification complete", status, details)],
    }


# ─── Node: Medical Record Organizer ───────────────────────────────────────────

def node_organise(state: AgentState) -> dict:
    """
    Medical Record Organizer Agent.

    1. Assigns a human-readable category.
    2. Checks for near-duplicate documents (same type + date + hospital).
    3. Returns the duplicate_risk flag for the UI.
    """
    agent = "Medical Record Organizer Agent"

    doc_type = state.get("document_type", "other")
    doc_date = state.get("document_date", "")
    hospital = state.get("hospital", "")

    # ── Category assignment ───────────────────────────────────────────────────
    category_map = {
        "blood_report": "Laboratory Results",
        "prescription": "Prescriptions & Medications",
        "diagnostic_report": "Diagnostic Reports",
        "discharge_summary": "Hospital Admissions",
        "consultation": "Consultations & Visits",
        "imaging": "Imaging & Radiology",
        "vaccination": "Vaccinations",
        "other": "Other Documents",
    }
    category = category_map.get(doc_type, "Other Documents")

    # ── Duplicate check ───────────────────────────────────────────────────────
    duplicate_risk = False
    duplicate_ids: list[str] = []

    supabase_url = state.get("supabase_url", "")
    service_role_key = state.get("supabase_service_role_key", "")

    if supabase_url and service_role_key and doc_date:
        try:
            from supabase import create_client
            supa = create_client(supabase_url, service_role_key)

            query = (
                supa.table("medical_documents")
                .select("id")
                .eq("user_id", state["user_id"])
                .eq("document_type", doc_type)
                .eq("document_date", doc_date)
            )
            if hospital:
                query = query.eq("hospital", hospital)

            existing = query.execute()
            if existing.data:
                duplicate_risk = True
                duplicate_ids = [r["id"] for r in existing.data]
        except Exception as exc:
            logger.debug("Duplicate check failed: %s", exc)

    details = (
        f"category='{category}', "
        f"duplicate_risk={duplicate_risk}"
        + (f", duplicates={duplicate_ids}" if duplicate_ids else "")
    )

    return {
        "assigned_category": category,
        "duplicate_risk": duplicate_risk,
        "duplicate_document_ids": duplicate_ids,
        "activity_log": [_log_entry(agent, "Record organised and categorised", "completed", details)],
    }


# ─── Node: Save to Supabase ────────────────────────────────────────────────────

def node_save(state: AgentState) -> dict:
    """
    Persistence tool node.

    Called after the user approves the extraction.
    1. Inserts / upserts the medical_documents row.
    2. Inserts a timeline_entries row.
    3. Logs agent_activity.
    """
    agent = "Medical Record Organizer Agent"
    doc_id = state.get("temp_document_id", str(uuid.uuid4()))

    supabase_url = state.get("supabase_url", "")
    service_role_key = state.get("supabase_service_role_key", "")

    if not (supabase_url and service_role_key):
        return {
            "record_saved": False,
            "activity_log": [_log_entry(agent, "Save skipped (no Supabase)", "completed")],
        }

    try:
        from supabase import create_client
        supa = create_client(supabase_url, service_role_key)

        # ── medical_documents row ─────────────────────────────────────────────
        # document_date is NOT NULL in the schema; fall back to today if missing
        doc_date = state.get("document_date") or datetime.now(timezone.utc).date().isoformat()
        # file_size is NOT NULL — use 0 as sentinel when bytes were not retained
        file_size = len(state.get("file_bytes") or b"") or 0
        doc_payload: dict = {
            "id": doc_id,
            "user_id": state["user_id"],
            "file_name": state["file_name"],
            "file_type": state.get("file_type", "pdf"),
            "file_size": file_size,
            "document_type": state.get("document_type", "other"),
            "document_date": doc_date,
            "hospital": state.get("hospital"),
            "doctor": state.get("doctor"),
            "summary": state.get("summary", ""),
            "extracted_values": state.get("extracted_values", []),
            "tags": state.get("tags", []),
            "verification_status": "verified",
            "storage_path": state.get("storage_path"),
        }
        supa.table("medical_documents").upsert(doc_payload).execute()

        # ── timeline_entries row ──────────────────────────────────────────────
        timeline_payload: dict = {
            "id": str(uuid.uuid4()),
            "user_id": state["user_id"],
            "document_id": doc_id,
            "entry_date": doc_date,
            "document_type": state.get("document_type", "other"),
            "title": state["file_name"],
            "hospital": state.get("hospital"),
            "doctor": state.get("doctor"),
            "summary": state.get("summary", ""),
            "highlights": state.get("summary_bullet_points", []),
            "verification_status": "verified",
        }
        supa.table("timeline_entries").insert(timeline_payload).execute()

        # ── agent_activity ────────────────────────────────────────────────────
        # Flush the whole activity_log to Supabase
        for entry in state.get("activity_log", []):
            try:
                supa.table("agent_activity").insert({
                    "user_id": state["user_id"],
                    "agent_name": entry.get("agent_name", ""),
                    "action": entry.get("action", ""),
                    "status": entry.get("status", "completed"),
                    "details": entry.get("details", ""),
                }).execute()
            except Exception:
                pass   # Non-critical

        return {
            "record_saved": True,
            "activity_log": [_log_entry(agent, "Record saved to database", "completed",
                                        f"document_id={doc_id}")],
        }

    except Exception as exc:
        logger.exception("node_save failed")
        return {
            "record_saved": False,
            "error": f"Save failed: {exc}",
            "activity_log": [_log_entry(agent, "Save to database", "failed", str(exc))],
        }


# ─── Node: Error handler ──────────────────────────────────────────────────────

def node_error_handler(state: AgentState) -> dict:
    """
    Catches unrecoverable errors and sets a safe fallback state.
    Logged to the activity log so the frontend can display what went wrong.
    """
    error_msg = state.get("error", "Unknown error")
    logger.error("Workflow error: %s", error_msg)

    return {
        "record_saved": False,
        "activity_log": [_log_entry(
            "Workflow Orchestrator", "Workflow halted due to error", "failed", error_msg
        )],
    }
