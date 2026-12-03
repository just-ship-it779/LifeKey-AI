"""
LifeKey AI — FastAPI main application (Phase 4 — Agentic Workflow).

Endpoints:
  GET  /api/health                      — health check + feature flags
  POST /api/agent/process               — run full LangGraph document workflow
  POST /api/agent/approve               — user approval → trigger save node
  GET  /api/agent/activity              — recent agent activity log for user
  POST /api/assistant/chat              — RAG-based medical assistant answer
  POST /api/doctor-visit/generate       — doctor visit preparation summary
  GET  /api/documents                   — list documents for authenticated user
  GET  /api/documents/{id}              — get a single document

Authentication:
  Every protected endpoint requires Authorization: Bearer <supabase_jwt>

Design:
  - File bytes are held in memory during the request; never written to disk.
  - Supabase Storage upload and DB insert happen only after user approval.
  - API keys are read from environment variables — never from request bodies.
  - The LangGraph workflow is stateless across requests; state is rebuilt
    from the submitted fields on each call.
"""
from __future__ import annotations

import logging
import uuid
from typing import Any, Optional

from fastapi import (
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    UploadFile,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from auth import get_current_user_id
from config import get_settings

# ─── Logging ─────────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s — %(message)s",
)
logger = logging.getLogger("lifekey")


# ─── Pydantic request / response models ──────────────────────────────────────

class AgentApproveRequest(BaseModel):
    """
    Sent by the frontend when the user approves the extraction result.
    Contains the full workflow state so we can resume the save step.
    """
    workflow_run_id: str
    document_id: str
    document_type: Optional[str] = None
    document_date: Optional[str] = None
    hospital: Optional[str] = None
    doctor: Optional[str] = None
    # Workflow state needed to run the save node
    file_name: str
    file_type: str
    summary: Optional[str] = None
    summary_bullet_points: list[str] = Field(default_factory=list)
    extracted_values: list[dict] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    storage_path: Optional[str] = None
    activity_log: list[dict] = Field(default_factory=list)


class ChatRequest(BaseModel):
    question: str
    conversation_id: Optional[str] = None
    # Last few turns from the frontend for multi-turn context
    conversation_history: list[dict] = Field(default_factory=list)


class DoctorVisitRequest(BaseModel):
    document_ids: list[str]
    profile: dict   # UserProfile JSON from frontend


class HealthResponse(BaseModel):
    status: str
    gemini_configured: bool
    supabase_configured: bool
    langgraph_configured: bool
    version: str = "4.0.0"


# ─── App factory ─────────────────────────────────────────────────────────────

def create_app() -> FastAPI:
    cfg = get_settings()
    app = FastAPI(
        title="LifeKey AI — Agentic Medical Document API",
        description=(
            "Phase 4: LangGraph-powered document processing, "
            "RAG-based medical assistant, and doctor visit preparation."
        ),
        version="4.0.0",
        docs_url="/api/docs",
        redoc_url="/api/redoc",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    return app


app = create_app()


# ─── Health check ─────────────────────────────────────────────────────────────

@app.get("/api/health", response_model=HealthResponse, tags=["System"])
def health_check() -> HealthResponse:
    cfg = get_settings()
    # Check if LangGraph is importable
    try:
        import langgraph  # noqa: F401
        langgraph_ok = True
    except ImportError:
        langgraph_ok = False

    return HealthResponse(
        status="ok",
        gemini_configured=cfg.is_gemini_configured,
        supabase_configured=cfg.is_supabase_configured,
        langgraph_configured=langgraph_ok,
    )


# ─── Agent: Process Document (Full LangGraph Workflow) ───────────────────────

@app.post(
    "/api/agent/process",
    tags=["Agent Workflow"],
    summary="Run the full LangGraph document processing workflow",
    description=(
        "Accepts a medical document and runs the multi-agent workflow: "
        "text extraction → Gemini analysis → verification → organisation. "
        "Nothing is saved to the database until the user calls /api/agent/approve."
    ),
)
async def agent_process_document(
    file: UploadFile = File(...),
    document_type_hint: Optional[str] = Form(None),
    user_id: str = Depends(get_current_user_id),
) -> JSONResponse:
    cfg = get_settings()

    # ── Validate file ─────────────────────────────────────────────────────────
    allowed = {"application/pdf", "image/jpeg", "image/png"}
    if file.content_type not in allowed:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Unsupported type '{file.content_type}'. Accepted: PDF, JPEG, PNG.",
        )

    file_bytes = await file.read()
    if len(file_bytes) > cfg.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File too large ({len(file_bytes) // 1024} KB). Max: {cfg.max_upload_size_mb} MB.",
        )

    file_name = file.filename or "document"
    ext = file_name.rsplit(".", 1)[-1].lower() if "." in file_name else "pdf"
    file_type = "pdf" if ext == "pdf" else ("png" if ext == "png" else "jpg")
    temp_doc_id = str(uuid.uuid4())

    # ── Run LangGraph workflow ────────────────────────────────────────────────
    try:
        from workflow import run_document_workflow
        from agent_state import AgentState

        initial_state: AgentState = {
            "user_id": user_id,
            "file_bytes": file_bytes,
            "file_name": file_name,
            "file_type": file_type,
            "document_type_hint": document_type_hint,
            "gemini_api_key": cfg.gemini_api_key,
            "gemini_model": cfg.gemini_model,
            "tesseract_cmd": cfg.tesseract_cmd,
            "supabase_url": cfg.supabase_url,
            "supabase_service_role_key": cfg.supabase_service_role_key,
            "temp_document_id": temp_doc_id,
            "activity_log": [],
            "retries": 0,
        }

        final_state = run_document_workflow(initial_state)
        file_bytes_removed = dict(final_state)
        file_bytes_removed.pop("file_bytes", None)
        file_bytes_removed.pop("page_images", None)

        return JSONResponse(content={
            "workflow_run_id": temp_doc_id,
            "document_id": temp_doc_id,
            "storage_path": final_state.get("storage_path"),
            "file_name": file_name,
            "file_type": file_type,
            "file_size": len(file_bytes),
            "extraction": {
                "document_type": final_state.get("document_type", "other"),
                "document_date": final_state.get("document_date"),
                "hospital": final_state.get("hospital"),
                "doctor": final_state.get("doctor"),
                "extracted_values": final_state.get("extracted_values", []),
                "tags": final_state.get("tags", []),
                "summary": final_state.get("summary", ""),
                "summary_bullet_points": final_state.get("summary_bullet_points", []),
                "uncertain_fields": final_state.get("uncertain_fields", []),
                "missing_fields": final_state.get("missing_fields", []),
                "ocr_was_used": final_state.get("ocr_used", False),
                "overall_confidence": final_state.get("overall_confidence", 0.0),
            },
            "verification": {
                "passed": final_state.get("verification_passed", False),
                "flags": final_state.get("verification_flags", []),
                "conflict_warnings": final_state.get("conflict_warnings", []),
                "duplicate_risk": final_state.get("duplicate_risk", False),
                "duplicate_document_ids": final_state.get("duplicate_document_ids", []),
            },
            "organiser": {
                "category": final_state.get("assigned_category", ""),
            },
            "requires_user_approval": final_state.get("requires_user_approval", True),
            "record_saved": final_state.get("record_saved", False),
            "activity_log": final_state.get("activity_log", []),
            "error": final_state.get("error"),
        })

    except ImportError:
        # LangGraph not installed — fall back to the Phase 3 direct pipeline
        logger.warning("LangGraph not installed — falling back to direct pipeline")
        return await _fallback_process(
            file_bytes, file_name, file_type, temp_doc_id,
            document_type_hint, user_id, cfg
        )

    except Exception as exc:
        logger.exception("agent/process failed")
        raise HTTPException(status_code=500, detail=str(exc))


async def _fallback_process(
    file_bytes: bytes,
    file_name: str,
    file_type: str,
    temp_doc_id: str,
    document_type_hint: Optional[str],
    user_id: str,
    cfg: Any,
) -> JSONResponse:
    """Direct Phase 3 pipeline when LangGraph is not installed."""
    from extraction import extract
    from gemini_extractor import analyse_document

    processing_steps: list[str] = []
    storage_path: Optional[str] = None

    extraction_output = extract(file_bytes, file_name, cfg.tesseract_cmd)
    if extraction_output.ocr_used:
        processing_steps.append(f"OCR applied ({len(extraction_output.page_images)} page(s))")
    else:
        processing_steps.append(f"Text extracted ({len(extraction_output.full_text)} chars)")

    if cfg.is_supabase_configured:
        try:
            from supabase import create_client
            supa = create_client(cfg.supabase_url, cfg.supabase_service_role_key)
            safe_name = file_name.replace(" ", "_")
            storage_path = f"{user_id}/{temp_doc_id}/{safe_name}"
            mime = "application/pdf" if file_type == "pdf" else ("image/png" if file_type == "png" else "image/jpeg")
            supa.storage.from_("medical-documents").upload(storage_path, file_bytes, {"content-type": mime})
        except Exception as exc:
            processing_steps.append(f"⚠️ Storage upload failed: {exc}")
            storage_path = None

    result, gemini_steps = analyse_document(
        extracted_text=extraction_output.full_text,
        page_images=extraction_output.page_images,
        file_name=file_name,
        hint_doc_type=document_type_hint,
        gemini_api_key=cfg.gemini_api_key,
        gemini_model=cfg.gemini_model,
        ocr_used=extraction_output.ocr_used,
    )
    processing_steps.extend(gemini_steps)

    activity_log = [
        {
            "id": str(uuid.uuid4()),
            "agent_name": "Document Understanding Agent",
            "action": f"Processed {file_name}",
            "status": "completed",
            "timestamp": __import__("datetime").datetime.utcnow().isoformat(),
            "details": f"Extracted {len(result.extracted_values)} values",
        }
    ]

    return JSONResponse(content={
        "workflow_run_id": temp_doc_id,
        "document_id": temp_doc_id,
        "storage_path": storage_path,
        "file_name": file_name,
        "file_type": file_type,
        "file_size": len(file_bytes),
        "extraction": {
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
            "ocr_was_used": result.ocr_was_used,
            "overall_confidence": result.overall_confidence,
        },
        "verification": {
            "passed": result.overall_confidence >= 0.6,
            "flags": result.uncertain_fields,
            "conflict_warnings": [],
            "duplicate_risk": False,
            "duplicate_document_ids": [],
        },
        "organiser": {"category": "Medical Records"},
        "requires_user_approval": True,
        "record_saved": False,
        "activity_log": activity_log,
        "processing_steps": processing_steps,
        "error": None,
    })


# ─── Agent: Approve & Save ────────────────────────────────────────────────────

def _require_owned_or_new(
    supa: Any, document_id: str, user_id: str, storage_path: Optional[str]
) -> None:
    """Approve writes with the service-role key (RLS bypassed), so ownership is checked here."""
    if storage_path and (not storage_path.startswith(f"{user_id}/") or ".." in storage_path):
        raise HTTPException(status_code=403, detail="Invalid storage path.")
    rows = (
        supa.table("medical_documents")
        .select("user_id")
        .eq("id", document_id)
        .limit(1)
        .execute()
        .data
    )
    if rows and rows[0]["user_id"] != user_id:
        # 404, not 403, so callers cannot probe which document ids exist
        raise HTTPException(status_code=404, detail="Document not found.")


@app.post(
    "/api/agent/approve",
    tags=["Agent Workflow"],
    summary="User approves extraction — triggers save node",
)
async def agent_approve(
    body: AgentApproveRequest,
    user_id: str = Depends(get_current_user_id),
) -> JSONResponse:
    cfg = get_settings()

    if not cfg.is_supabase_configured:
        return JSONResponse(content={
            "ok": True,
            "message": "Supabase not configured — approval recorded in memory only.",
            "document_id": body.document_id,
            "activity_log": [],
        })

    from supabase import create_client
    _require_owned_or_new(
        create_client(cfg.supabase_url, cfg.supabase_service_role_key),
        body.document_id,
        user_id,
        body.storage_path,
    )

    try:
        from workflow import run_save_node
        from agent_state import AgentState

        # Reconstruct minimal state for the save node
        state: AgentState = {
            "user_id": user_id,
            "file_bytes": b"",
            "file_name": body.file_name,
            "file_type": body.file_type,
            "temp_document_id": body.document_id,
            "document_type": body.document_type or "other",
            "document_date": body.document_date,
            "hospital": body.hospital,
            "doctor": body.doctor,
            "summary": body.summary or "",
            "summary_bullet_points": body.summary_bullet_points,
            "extracted_values": body.extracted_values,
            "tags": body.tags,
            "storage_path": body.storage_path,
            "supabase_url": cfg.supabase_url,
            "supabase_service_role_key": cfg.supabase_service_role_key,
            "activity_log": body.activity_log,
        }

        final = run_save_node(state)
        new_logs = list(final.get("activity_log", []))[len(body.activity_log):]

        return JSONResponse(content={
            "ok": final.get("record_saved", False),
            "document_id": body.document_id,
            "activity_log": new_logs,
            "error": final.get("error"),
        })

    except ImportError:
        # LangGraph not available — direct save
        return await _fallback_approve(body, user_id, cfg)

    except Exception as exc:
        logger.exception("agent/approve failed")
        raise HTTPException(status_code=500, detail=str(exc))


async def _fallback_approve(body: AgentApproveRequest, user_id: str, cfg: Any) -> JSONResponse:
    """Direct Supabase save when LangGraph is not available."""
    from supabase import create_client
    import datetime

    supa = create_client(cfg.supabase_url, cfg.supabase_service_role_key)

    # document_date is NOT NULL — fall back to today if not provided
    doc_date = body.document_date or datetime.date.today().isoformat()

    # Upsert medical_documents
    supa.table("medical_documents").upsert({
        "id": body.document_id,
        "user_id": user_id,
        "file_name": body.file_name,
        "file_type": body.file_type,
        "file_size": 0,          # file bytes not retained at approval time
        "document_type": body.document_type or "other",
        "document_date": doc_date,
        "hospital": body.hospital,
        "doctor": body.doctor,
        "summary": body.summary,
        "extracted_values": body.extracted_values,
        "tags": body.tags,
        "verification_status": "verified",
        "storage_path": body.storage_path,
    }).execute()

    # Insert timeline_entries
    supa.table("timeline_entries").insert({
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "document_id": body.document_id,
        "entry_date": doc_date,
        "document_type": body.document_type or "other",
        "title": body.file_name,
        "hospital": body.hospital,
        "doctor": body.doctor,
        "summary": body.summary or "",
        "highlights": body.summary_bullet_points,
        "verification_status": "verified",
    }).execute()

    return JSONResponse(content={"ok": True, "document_id": body.document_id, "activity_log": []})


# ─── Agent Activity Log ────────────────────────────────────────────────────────

@app.get("/api/agent/activity", tags=["Agent Workflow"])
async def get_agent_activity(
    limit: int = 20,
    user_id: str = Depends(get_current_user_id),
) -> JSONResponse:
    cfg = get_settings()
    if not cfg.is_supabase_configured:
        return JSONResponse(content={"activity": [], "message": "Supabase not configured"})

    try:
        from supabase import create_client
        supa = create_client(cfg.supabase_url, cfg.supabase_service_role_key)
        result = (
            supa.table("agent_activity")
            .select("*")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
        )
        return JSONResponse(content={"activity": result.data})
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


# ─── Medical Assistant (RAG) ──────────────────────────────────────────────────

@app.post(
    "/api/assistant/chat",
    tags=["Medical Assistant"],
    summary="Answer a medical question using RAG over uploaded records",
)
async def assistant_chat(
    body: ChatRequest,
    user_id: str = Depends(get_current_user_id),
) -> JSONResponse:
    cfg = get_settings()

    from medical_assistant import answer_medical_question

    # If the frontend didn't pass history, try to fetch the last few turns
    # from Supabase so the assistant has multi-turn context
    conversation_history = body.conversation_history
    if not conversation_history and cfg.is_supabase_configured and body.conversation_id:
        try:
            from supabase import create_client
            supa = create_client(cfg.supabase_url, cfg.supabase_service_role_key)
            hist = (
                supa.table("chat_messages")
                .select("role, content")
                .eq("conversation_id", body.conversation_id)
                .order("created_at", desc=True)
                .limit(8)
                .execute()
            )
            conversation_history = list(reversed(hist.data or []))
        except Exception:
            conversation_history = []

    result = answer_medical_question(
        question=body.question,
        user_id=user_id,
        supabase_url=cfg.supabase_url,
        supabase_service_role_key=cfg.supabase_service_role_key,
        gemini_api_key=cfg.gemini_api_key,
        gemini_model=cfg.gemini_model,
        conversation_history=conversation_history or None,
    )

    # Persist both user message and assistant reply to Supabase
    if cfg.is_supabase_configured and body.conversation_id:
        try:
            from supabase import create_client
            supa = create_client(cfg.supabase_url, cfg.supabase_service_role_key)
            supa.table("chat_messages").insert([
                {
                    "conversation_id": body.conversation_id,
                    "user_id": user_id,
                    "role": "user",
                    "content": body.question,
                    "sources": [],
                },
                {
                    "conversation_id": body.conversation_id,
                    "user_id": user_id,
                    "role": "assistant",
                    "content": result["answer"],
                    "sources": result["sources"],
                },
            ]).execute()
        except Exception as exc:
            logger.debug("Chat persist failed: %s", exc)

    return JSONResponse(content=result)


# ─── Doctor Visit Preparation ─────────────────────────────────────────────────

@app.post(
    "/api/doctor-visit/generate",
    tags=["Doctor Visit"],
    summary="Generate a structured doctor visit preparation summary",
)
async def generate_doctor_visit(
    body: DoctorVisitRequest,
    user_id: str = Depends(get_current_user_id),
) -> JSONResponse:
    cfg = get_settings()

    from doctor_visit_agent import generate_doctor_visit_summary

    result = generate_doctor_visit_summary(
        user_id=user_id,
        profile=body.profile,
        document_ids=body.document_ids,
        supabase_url=cfg.supabase_url,
        supabase_service_role_key=cfg.supabase_service_role_key,
        gemini_api_key=cfg.gemini_api_key,
        gemini_model=cfg.gemini_model,
    )

    return JSONResponse(content=result)


# ─── Documents (kept for backwards compatibility) ─────────────────────────────

@app.get("/api/documents", tags=["Documents"])
async def list_documents(user_id: str = Depends(get_current_user_id)) -> JSONResponse:
    cfg = get_settings()
    if not cfg.is_supabase_configured:
        return JSONResponse(content={"documents": [], "message": "Supabase not configured"})
    try:
        from supabase import create_client
        supa = create_client(cfg.supabase_url, cfg.supabase_service_role_key)
        result = (
            supa.table("medical_documents")
            .select("*")
            .eq("user_id", user_id)
            .order("document_date", desc=True)
            .execute()
        )
        return JSONResponse(content={"documents": result.data})
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/documents/{doc_id}", tags=["Documents"])
async def get_document(
    doc_id: str,
    user_id: str = Depends(get_current_user_id),
) -> JSONResponse:
    cfg = get_settings()
    if not cfg.is_supabase_configured:
        raise HTTPException(status_code=503, detail="Supabase not configured")
    try:
        from supabase import create_client
        supa = create_client(cfg.supabase_url, cfg.supabase_service_role_key)
        result = (
            supa.table("medical_documents")
            .select("*")
            .eq("id", doc_id)
            .eq("user_id", user_id)
            .single()
            .execute()
        )
        if not result.data:
            raise HTTPException(status_code=404, detail="Document not found")
        return JSONResponse(content=result.data)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


# ─── Keep /api/process and /api/approve for Phase 3 backward compatibility ────

@app.post("/api/process", tags=["Documents (Legacy)"], include_in_schema=False)
async def process_document_legacy(
    file: UploadFile = File(...),
    document_type_hint: Optional[str] = Form(None),
    user_id: str = Depends(get_current_user_id),
) -> JSONResponse:
    """Redirect to the new agent endpoint."""
    return await agent_process_document(file, document_type_hint, user_id)


@app.post("/api/approve", tags=["Documents (Legacy)"], include_in_schema=False)
async def approve_document_legacy(
    body: dict,
    user_id: str = Depends(get_current_user_id),
) -> JSONResponse:
    """Minimal backward-compatible approve."""
    cfg = get_settings()
    if not cfg.is_supabase_configured:
        return JSONResponse(content={"ok": True, "document_id": body.get("document_id", "")})
    try:
        from supabase import create_client
        supa = create_client(cfg.supabase_url, cfg.supabase_service_role_key)
        update: dict = {"verification_status": "verified"}
        if body.get("document_date"):
            update["document_date"] = body["document_date"]
        if body.get("hospital"):
            update["hospital"] = body["hospital"]
        if body.get("doctor"):
            update["doctor"] = body["doctor"]
        res = (
            supa.table("medical_documents")
            .update(update)
            .eq("id", body["document_id"])
            .eq("user_id", user_id)
            .execute()
        )
        if not res.data:
            raise HTTPException(status_code=404, detail="Document not found.")
        return JSONResponse(content={"ok": True, "document_id": body["document_id"]})
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


# ─── Health Index ─────────────────────────────────────────────────────────────

@app.get(
    "/api/health-index",
    tags=["Health Index"],
    summary="Compute a Health Index score (0–100) from the user's medical records",
)
async def get_health_index(
    user_id: str = Depends(get_current_user_id),
) -> JSONResponse:
    cfg = get_settings()
    from health_index import compute_health_index
    result = compute_health_index(
        user_id=user_id,
        supabase_url=cfg.supabase_url,
        supabase_service_role_key=cfg.supabase_service_role_key,
        gemini_api_key=cfg.gemini_api_key,
        gemini_model=cfg.gemini_model,
    )
    return JSONResponse(content=result)


# ─── Dev entrypoint ───────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
