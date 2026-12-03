"""
Pydantic models for the document processing API.
These mirror the TypeScript types in src/types/index.ts exactly.
"""
from __future__ import annotations

from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field


# ─── Enums ────────────────────────────────────────────────────────────────────

class DocumentType(str, Enum):
    prescription       = "prescription"
    blood_report       = "blood_report"
    diagnostic_report  = "diagnostic_report"
    discharge_summary  = "discharge_summary"
    consultation       = "consultation"
    imaging            = "imaging"
    vaccination        = "vaccination"
    other              = "other"


class VerificationStatus(str, Enum):
    pending  = "pending"
    verified = "verified"
    flagged  = "flagged"
    rejected = "rejected"


class ValueStatus(str, Enum):
    normal   = "normal"
    low      = "low"
    high     = "high"
    critical = "critical"


# ─── Core extracted value ─────────────────────────────────────────────────────

class ExtractedValue(BaseModel):
    """A single lab result or measured parameter extracted from the document."""
    name: str                               = Field(..., description="Parameter name, e.g. 'HbA1c'")
    value: str                              = Field(..., description="Measured value as a string, e.g. '7.2'")
    unit: Optional[str]                     = Field(None, description="Unit, e.g. '%', 'mg/dL'")
    reference_range: Optional[str]          = Field(None, description="Reference range string, e.g. '<7.0' or '70–100'")
    status: Optional[ValueStatus]           = Field(None, description="Interpretation: normal/low/high/critical")
    source_text: Optional[str]              = Field(None, description="Verbatim text from the document that this was extracted from")
    confidence: Optional[float]             = Field(None, ge=0.0, le=1.0, description="Extraction confidence 0.0–1.0")


# ─── Full extraction result ───────────────────────────────────────────────────

class ExtractionResult(BaseModel):
    """
    The structured output of the Gemini document understanding pipeline.
    Every field that could not be reliably found is left as None.
    The AI must never invent values.
    """
    # ── Classification ────────────────────────────────────────────────────────
    document_type: DocumentType             = Field(..., description="Detected document type")
    document_date: Optional[str]            = Field(None, description="ISO 8601 date string, e.g. '2024-11-15'")
    hospital: Optional[str]                 = Field(None)
    doctor: Optional[str]                   = Field(None)

    # ── Extracted values ──────────────────────────────────────────────────────
    extracted_values: list[ExtractedValue]  = Field(default_factory=list)
    tags: list[str]                         = Field(default_factory=list, description="Lowercase topic tags, e.g. ['diabetes', 'hba1c']")

    # ── Summary ───────────────────────────────────────────────────────────────
    summary: str                            = Field(..., description="Plain-language summary for a non-specialist")
    summary_bullet_points: list[str]        = Field(default_factory=list, description="3–6 key bullet points")

    # ── Quality ───────────────────────────────────────────────────────────────
    uncertain_fields: list[str]             = Field(
        default_factory=list,
        description="Field names where the AI is uncertain about the extracted value"
    )
    missing_fields: list[str]               = Field(
        default_factory=list,
        description="Expected fields that could not be found in this document type"
    )
    ocr_was_used: bool                      = Field(False)
    overall_confidence: float               = Field(0.0, ge=0.0, le=1.0)


# ─── API request / response wrappers ─────────────────────────────────────────

class ProcessDocumentResponse(BaseModel):
    """
    Response from POST /api/process.
    Contains the full extraction result plus metadata about the processing run.
    """
    document_id: str                        = Field(..., description="Supabase document UUID (or a local temp UUID)")
    storage_path: Optional[str]             = Field(None)
    file_name: str
    file_type: str
    file_size: int
    extraction: ExtractionResult
    processing_steps: list[str]             = Field(default_factory=list, description="Ordered log of processing actions taken")


class ApproveDocumentRequest(BaseModel):
    """Frontend sends this to finalise and persist an approved extraction."""
    document_id: str
    # User may override any AI-extracted fields before approving
    document_date: Optional[str]    = None
    hospital: Optional[str]         = None
    doctor: Optional[str]           = None
    document_type: Optional[DocumentType] = None


class HealthResponse(BaseModel):
    status: str
    gemini_configured: bool
    supabase_configured: bool
    version: str = "3.0.0"
