"""
LifeKey AI — LangGraph workflow state definition.

The AgentState TypedDict is shared across every node in the
document-processing workflow. All mutable fields must be explicitly
defined here — LangGraph copies the state between nodes.
"""
from __future__ import annotations

from typing import Annotated, Any, Optional
from typing_extensions import TypedDict

import operator


class AgentState(TypedDict, total=False):
    """
    Shared state threaded through the LangGraph document workflow.

    Fields are written by nodes and read by subsequent nodes.
    'activity_log' uses operator.add so each node can APPEND entries
    without overwriting previous ones.
    """

    # ── Inputs ────────────────────────────────────────────────────────────────
    user_id: str
    file_bytes: bytes
    file_name: str
    file_type: str                      # "pdf" | "jpg" | "png"
    document_type_hint: Optional[str]
    gemini_api_key: str
    gemini_model: str
    tesseract_cmd: str
    supabase_url: str
    supabase_service_role_key: str

    # ── Extraction outputs ────────────────────────────────────────────────────
    extracted_text: str
    page_images: list                   # list[PIL.Image.Image]
    ocr_used: bool
    page_count: int
    extraction_errors: list[str]

    # ── Gemini outputs ────────────────────────────────────────────────────────
    document_type: str
    document_date: Optional[str]
    hospital: Optional[str]
    doctor: Optional[str]
    extracted_values: list[dict]
    tags: list[str]
    summary: str
    summary_bullet_points: list[str]
    uncertain_fields: list[str]
    missing_fields: list[str]
    overall_confidence: float

    # ── Storage ───────────────────────────────────────────────────────────────
    temp_document_id: str
    storage_path: Optional[str]

    # ── Verification outputs ──────────────────────────────────────────────────
    verification_passed: bool
    verification_flags: list[str]       # issues found by the Verification Agent
    conflict_warnings: list[str]        # possible conflicts with existing records

    # ── Organizer outputs ─────────────────────────────────────────────────────
    assigned_category: str
    duplicate_risk: bool
    duplicate_document_ids: list[str]

    # ── Workflow control ──────────────────────────────────────────────────────
    # Set to True to request a user approval pause before saving
    requires_user_approval: bool
    # Set by the approval step once the user confirms
    user_approved: bool
    # Set to True if the record was finally saved to Supabase
    record_saved: bool

    # ── Error tracking ────────────────────────────────────────────────────────
    error: Optional[str]
    retries: int

    # ── Activity log (APPEND semantics via operator.add) ─────────────────────
    activity_log: Annotated[list[dict[str, Any]], operator.add]
