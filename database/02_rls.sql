-- ============================================================
-- LifeKey AI — Migration 02: Row-Level Security
-- Run after 01_schema.sql
-- Safe to re-run: drops existing policies before recreating.
-- ============================================================

-- ─── Enable RLS on every user-data table ─────────────────────────────────────
alter table public.profiles          enable row level security;
alter table public.medical_documents enable row level security;
alter table public.timeline_entries  enable row level security;
alter table public.chat_conversations enable row level security;
alter table public.chat_messages     enable row level security;
alter table public.agent_activity    enable row level security;

-- ─── profiles ────────────────────────────────────────────────────────────────
drop policy if exists "profiles: owner select" on public.profiles;
drop policy if exists "profiles: owner insert" on public.profiles;
drop policy if exists "profiles: owner update" on public.profiles;

create policy "profiles: owner select"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles: owner insert"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles: owner update"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- No delete — handled by cascading auth.users delete.

-- ─── medical_documents ───────────────────────────────────────────────────────
drop policy if exists "documents: owner select" on public.medical_documents;
drop policy if exists "documents: owner insert" on public.medical_documents;
drop policy if exists "documents: owner update" on public.medical_documents;
drop policy if exists "documents: owner delete" on public.medical_documents;

create policy "documents: owner select"
  on public.medical_documents for select
  using (auth.uid() = user_id);

create policy "documents: owner insert"
  on public.medical_documents for insert
  with check (auth.uid() = user_id);

create policy "documents: owner update"
  on public.medical_documents for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "documents: owner delete"
  on public.medical_documents for delete
  using (auth.uid() = user_id);

-- ─── timeline_entries ────────────────────────────────────────────────────────
drop policy if exists "timeline: owner select" on public.timeline_entries;
drop policy if exists "timeline: owner insert" on public.timeline_entries;
drop policy if exists "timeline: owner update" on public.timeline_entries;
drop policy if exists "timeline: owner delete" on public.timeline_entries;

create policy "timeline: owner select"
  on public.timeline_entries for select
  using (auth.uid() = user_id);

create policy "timeline: owner insert"
  on public.timeline_entries for insert
  with check (auth.uid() = user_id);

create policy "timeline: owner update"
  on public.timeline_entries for update
  using (auth.uid() = user_id);

create policy "timeline: owner delete"
  on public.timeline_entries for delete
  using (auth.uid() = user_id);

-- ─── chat_conversations ───────────────────────────────────────────────────────
drop policy if exists "conversations: owner select" on public.chat_conversations;
drop policy if exists "conversations: owner insert" on public.chat_conversations;
drop policy if exists "conversations: owner delete" on public.chat_conversations;

create policy "conversations: owner select"
  on public.chat_conversations for select
  using (auth.uid() = user_id);

create policy "conversations: owner insert"
  on public.chat_conversations for insert
  with check (auth.uid() = user_id);

create policy "conversations: owner delete"
  on public.chat_conversations for delete
  using (auth.uid() = user_id);

-- ─── chat_messages ────────────────────────────────────────────────────────────
drop policy if exists "messages: owner select" on public.chat_messages;
drop policy if exists "messages: owner insert" on public.chat_messages;

create policy "messages: owner select"
  on public.chat_messages for select
  using (auth.uid() = user_id);

create policy "messages: owner insert"
  on public.chat_messages for insert
  with check (auth.uid() = user_id);

-- ─── agent_activity ───────────────────────────────────────────────────────────
drop policy if exists "activity: owner select" on public.agent_activity;
drop policy if exists "activity: owner insert" on public.agent_activity;

create policy "activity: owner select"
  on public.agent_activity for select
  using (auth.uid() = user_id);

create policy "activity: owner insert"
  on public.agent_activity for insert
  with check (auth.uid() = user_id);
