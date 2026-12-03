-- LifeKey AI — Phase 4 database migrations
-- Run this in the Supabase SQL editor after the Phase 2 migrations (00–04).

-- ─── 1. Extend medical_documents with storage_path and extracted_values ────────
-- (Add columns if they don't already exist — safe to run multiple times)

ALTER TABLE medical_documents
  ADD COLUMN IF NOT EXISTS storage_path TEXT,
  ADD COLUMN IF NOT EXISTS extracted_values JSONB DEFAULT '[]'::JSONB,
  ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}';

-- ─── 2. Extend timeline_entries with highlights ───────────────────────────────

ALTER TABLE timeline_entries
  ADD COLUMN IF NOT EXISTS highlights TEXT[] DEFAULT '{}';

-- ─── 3. agent_activity table (enhanced — add details column if missing) ───────
-- The base table was created in 01_schema.sql. This adds missing columns.

ALTER TABLE agent_activity
  ADD COLUMN IF NOT EXISTS details TEXT;

-- ─── 4. agent_runs table — tracks each full LangGraph workflow run ────────────
-- One row per document upload attempt. Stores workflow_run_id so the
-- approval step can reference the original run.

CREATE TABLE IF NOT EXISTS agent_runs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  workflow_run_id UUID NOT NULL,
  document_id     UUID,                   -- NULL until approved + saved
  file_name       TEXT NOT NULL,
  file_type       TEXT,
  status          TEXT NOT NULL DEFAULT 'processing'
                    CHECK (status IN ('processing', 'pending_approval', 'approved', 'rejected', 'failed')),
  document_type   TEXT,
  document_date   DATE,
  hospital        TEXT,
  doctor          TEXT,
  extraction      JSONB,                  -- full ExtractionResult JSON
  verification    JSONB,                  -- verification flags + conflicts
  activity_log    JSONB DEFAULT '[]',
  error           TEXT,
  storage_path    TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for fast user-based queries
CREATE INDEX IF NOT EXISTS agent_runs_user_id_idx ON agent_runs(user_id);
CREATE INDEX IF NOT EXISTS agent_runs_workflow_run_id_idx ON agent_runs(workflow_run_id);

-- Auto-update updated_at (uses set_updated_at defined in 03_triggers.sql)
CREATE OR REPLACE TRIGGER set_agent_runs_updated_at
  BEFORE UPDATE ON agent_runs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ─── 5. RLS for agent_runs ────────────────────────────────────────────────────

ALTER TABLE agent_runs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'agent_runs' AND policyname = 'Users can view own agent runs'
  ) THEN
    CREATE POLICY "Users can view own agent runs"
      ON agent_runs FOR SELECT USING (auth.uid() = user_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'agent_runs' AND policyname = 'Users can insert own agent runs'
  ) THEN
    CREATE POLICY "Users can insert own agent runs"
      ON agent_runs FOR INSERT WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'agent_runs' AND policyname = 'Users can update own agent runs'
  ) THEN
    CREATE POLICY "Users can update own agent runs"
      ON agent_runs FOR UPDATE USING (auth.uid() = user_id);
  END IF;
END $$;

-- ─── 6. chat_messages — add sources column if missing ────────────────────────

ALTER TABLE chat_messages
  ADD COLUMN IF NOT EXISTS sources JSONB DEFAULT '[]'::JSONB;

-- ─── Notes ────────────────────────────────────────────────────────────────────
-- The update_updated_at_column() trigger function should already exist from
-- the Phase 2 migration (03_triggers.sql). If you get an error, run:
--
--   CREATE OR REPLACE FUNCTION update_updated_at_column()
--   RETURNS TRIGGER AS $$
--   BEGIN NEW.updated_at = now(); RETURN NEW; END;
--   $$ LANGUAGE plpgsql;
