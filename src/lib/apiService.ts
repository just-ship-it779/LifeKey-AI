/**
 * LifeKey AI — FastAPI backend service client (Phase 4).
 *
 * All calls go through this module so the base URL and auth header
 * are set in one place.  API keys never touch the frontend.
 *
 * Endpoints covered:
 *   GET  /api/health
 *   POST /api/agent/process       — LangGraph document workflow
 *   POST /api/agent/approve       — save after user approval
 *   GET  /api/agent/activity      — agent activity log
 *   POST /api/assistant/chat      — RAG medical assistant
 *   POST /api/doctor-visit/generate
 */

import { supabase } from './supabase';
import type { ExtractedValue, DocumentType, AgentActivity } from '../types';

// ─── Types that mirror backend Pydantic models ────────────────────────────────

export interface BackendExtractedValue {
  name: string;
  value: string;
  unit: string | null;
  reference_range: string | null;
  status: 'normal' | 'low' | 'high' | 'critical' | null;
  source_text: string | null;
  confidence: number | null;
}

export interface BackendExtractionResult {
  document_type: DocumentType;
  document_date: string | null;
  hospital: string | null;
  doctor: string | null;
  extracted_values: BackendExtractedValue[];
  tags: string[];
  summary: string;
  summary_bullet_points: string[];
  uncertain_fields: string[];
  missing_fields: string[];
  ocr_was_used: boolean;
  overall_confidence: number;
}

export interface VerificationResult {
  passed: boolean;
  flags: string[];
  conflict_warnings: string[];
  duplicate_risk: boolean;
  duplicate_document_ids: string[];
}

/** Full response from POST /api/agent/process */
export interface AgentProcessResponse {
  workflow_run_id: string;
  document_id: string;
  storage_path: string | null;
  file_name: string;
  file_type: string;
  file_size: number;
  extraction: BackendExtractionResult;
  verification: VerificationResult;
  organiser: { category: string };
  requires_user_approval: boolean;
  record_saved: boolean;
  activity_log: AgentActivity[];
  processing_steps?: string[];
  error: string | null;
}

/** Sent to POST /api/agent/approve */
export interface AgentApprovePayload {
  workflow_run_id: string;
  document_id: string;
  document_type?: DocumentType;
  document_date?: string;
  hospital?: string;
  doctor?: string;
  file_name: string;
  file_type: string;
  summary?: string;
  summary_bullet_points?: string[];
  extracted_values?: BackendExtractedValue[];
  tags?: string[];
  storage_path?: string | null;
  activity_log?: AgentActivity[];
}

export interface AgentApproveResponse {
  ok: boolean;
  document_id: string;
  activity_log: AgentActivity[];
  error?: string | null;
}

/** Response from POST /api/assistant/chat */
export interface ChatResponse {
  answer: string;
  sources: Array<{
    document_id: string;
    document_title: string;
    document_date: string;
    excerpt?: string;
  }>;
  intent?: string;
  records_searched: number;
  records_used: number;
  error: string | null;
}

/** Response from POST /api/doctor-visit/generate */
export interface DoctorVisitResponse {
  summary_text: string;
  key_findings: string[];
  critical_values: Array<{ name: string; value: string; note: string }>;
  suggested_questions: string[];
  medications_to_mention: string[];
  allergies_to_mention: string[];
  ai_generated_disclaimer: string;
  documents_used: Array<{ id: string; file_name: string; document_type: string; document_date: string }>;
  error: string | null;
}

export interface HealthResponse {
  status: string;
  gemini_configured: boolean;
  supabase_configured: boolean;
  langgraph_configured?: boolean;
  version: string;
}

// Keep the legacy ProcessDocumentResponse alias for UploadPage backward compat
export type ProcessDocumentResponse = AgentProcessResponse;

// ─── Map backend value → frontend ExtractedValue ─────────────────────────────

export function mapExtractedValue(bv: BackendExtractedValue): ExtractedValue {
  return {
    name: bv.name,
    value: bv.value,
    unit: bv.unit ?? undefined,
    referenceRange: bv.reference_range ?? undefined,
    status: bv.status ?? undefined,
  };
}

// ─── Normalize snake_case backend activity entries → camelCase AgentActivity ─

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function normalizeActivity(raw: any): AgentActivity {
  return {
    id: raw['id'] ?? raw.id ?? '',
    agentName: raw['agent_name'] ?? raw['agentName'] ?? raw.agentName ?? '',
    action: raw['action'] ?? raw.action ?? '',
    status: (raw['status'] ?? raw.status ?? 'completed') as AgentActivity['status'],
    timestamp: raw['timestamp'] ?? raw.timestamp ?? new Date().toISOString(),
    details: raw['details'] ?? raw.details,
  };
}

// ─── Client ───────────────────────────────────────────────────────────────────

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8000';

// isApiConfigured is intentionally false at module load time — it is set to
// true dynamically in AppContext once the /api/health probe succeeds.
// This avoids showing "not configured" when the user has set VITE_API_URL=http://localhost:8000.
export let isApiConfigured = false;
export function setApiConfigured(value: boolean): void {
  isApiConfigured = value;
}

async function getAuthHeader(): Promise<{ headers: Record<string, string>; error: string | null }> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    return {
      headers: {},
      error: 'You must be signed in with a real account to use AI features. The demo account does not have a valid authentication token.',
    };
  }
  return { headers: { Authorization: `Bearer ${token}` }, error: null };
}

/** Check API health — also used to detect if the backend is running. */
export async function checkHealth(): Promise<HealthResponse | null> {
  try {
    const resp = await fetch(`${API_BASE}/api/health`, { signal: AbortSignal.timeout(4000) });
    if (!resp.ok) return null;
    return resp.json() as Promise<HealthResponse>;
  } catch {
    return null;
  }
}

/**
 * Run the full LangGraph document-processing workflow.
 * Returns the extraction + verification + activity log for user review.
 * Nothing is persisted to the DB yet.
 */
export async function processDocument(
  file: File,
  documentTypeHint?: DocumentType,
  onProgress?: (step: string, pct: number) => void,
): Promise<{ data: AgentProcessResponse | null; error: string | null }> {
  const { headers: authHeaders, error: authError } = await getAuthHeader();
  if (authError) return { data: null, error: authError };

  const form = new FormData();
  form.append('file', file);
  if (documentTypeHint) {
    form.append('document_type_hint', documentTypeHint);
  }

  onProgress?.('Uploading document to AI pipeline…', 10);

  try {
    const resp = await fetch(`${API_BASE}/api/agent/process`, {
      method: 'POST',
      headers: authHeaders,
      body: form,
      signal: AbortSignal.timeout(300_000),  // 5-minute timeout for large PDFs
    });

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({ detail: resp.statusText }));
      return { data: null, error: (err as { detail?: string }).detail ?? 'Processing failed' };
    }

    onProgress?.('Parsing agent response…', 90);
      const rawResp = await resp.json() as AgentProcessResponse;
      // Normalize snake_case activity_log fields → camelCase AgentActivity
      const data: AgentProcessResponse = {
        ...rawResp,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        activity_log: ((rawResp.activity_log ?? []) as any[]).map(normalizeActivity),
      };
      onProgress?.('Done', 100);
      return { data, error: null };

  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Network error';
    return { data: null, error: msg };
  }
}

/**
 * Send the user's approval of the extraction result.
 * Triggers the LangGraph save node — creates DB row + timeline entry.
 */
export async function approveDocument(params: AgentApprovePayload): Promise<{ ok: boolean; error: string | null; activity_log?: AgentActivity[] }> {
  const { headers: authHeaders, error: authError } = await getAuthHeader();
  if (authError) return { ok: false, error: authError };

  try {
    const resp = await fetch(`${API_BASE}/api/agent/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify(params),
    });

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({ detail: resp.statusText }));
      return { ok: false, error: (err as { detail?: string }).detail ?? 'Approval failed' };
    }

    const result = await resp.json() as AgentApproveResponse;
    return {
      ok: result.ok,
      error: result.error ?? null,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      activity_log: ((result.activity_log ?? []) as any[]).map(normalizeActivity),
    };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

/**
 * Fetch recent agent activity log for the authenticated user.
 */
export async function fetchAgentActivity(limit = 20): Promise<AgentActivity[]> {
  const { headers: authHeaders, error: authError } = await getAuthHeader();
  if (authError) return [];
  try {
    const resp = await fetch(`${API_BASE}/api/agent/activity?limit=${limit}`, {
      headers: authHeaders,
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = await resp.json() as { activity: any[] };
    return (data.activity ?? []).map(normalizeActivity);
  } catch {
    return [];
  }
}

/**
 * Ask the AI Medical Assistant a question using RAG.
 * Returns the answer, source document references and metadata.
 */
export async function askAssistant(
  question: string,
  conversationId?: string,
  conversationHistory?: Array<{ role: string; content: string }>,
): Promise<{ data: ChatResponse | null; error: string | null }> {
  const { headers: authHeaders, error: authError } = await getAuthHeader();
  if (authError) return { data: null, error: authError };

  try {
    const resp = await fetch(`${API_BASE}/api/assistant/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        question,
        conversation_id: conversationId ?? null,
        conversation_history: conversationHistory ?? [],
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({ detail: resp.statusText }));
      return { data: null, error: (err as { detail?: string }).detail ?? 'Assistant failed' };
    }

    const data = await resp.json() as ChatResponse;
    return { data, error: null };
  } catch (err: unknown) {
    return { data: null, error: err instanceof Error ? err.message : 'Network error' };
  }
}

/**
 * Generate a doctor visit preparation summary.
 */
export async function generateDoctorVisit(
  documentIds: string[],
  profile: object,
): Promise<{ data: DoctorVisitResponse | null; error: string | null }> {
  const { headers: authHeaders, error: authError } = await getAuthHeader();
  if (authError) return { data: null, error: authError };

  try {
    const resp = await fetch(`${API_BASE}/api/doctor-visit/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ document_ids: documentIds, profile }),
      signal: AbortSignal.timeout(90_000),
    });

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({ detail: resp.statusText }));
      return { data: null, error: (err as { detail?: string }).detail ?? 'Generation failed' };
    }

    const data = await resp.json() as DoctorVisitResponse;
    return { data, error: null };
  } catch (err: unknown) {
    return { data: null, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export interface HealthIndexCategory {
  name: string;
  score: number | null;
  note: string;
  abnormal_values: string[];
}

export interface HealthIndexResponse {
  overall_score: number | null;
  confidence: 'high' | 'medium' | 'low';
  confidence_reason: string;
  categories: HealthIndexCategory[];
  positive_findings: string[];
  areas_to_discuss: string[];
  disclaimer: string;
  error: string | null;
}

/**
 * Fetch the AI-generated Health Index for the authenticated user.
 * Calls GET /api/health-index — may take 10–20 seconds (Gemini analysis).
 */
export async function fetchHealthIndex(): Promise<{ data: HealthIndexResponse | null; error: string | null }> {
  const { headers: authHeaders, error: authError } = await getAuthHeader();
  if (authError) return { data: null, error: authError };
  try {
    const resp = await fetch(`${API_BASE}/api/health-index`, {
      headers: authHeaders,
      signal: AbortSignal.timeout(60_000),
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({ detail: resp.statusText }));
      return { data: null, error: (err as { detail?: string }).detail ?? 'Health index failed' };
    }
    const data = await resp.json() as HealthIndexResponse;
    return { data, error: null };
  } catch (err: unknown) {
    return { data: null, error: err instanceof Error ? err.message : 'Network error' };
  }
}

