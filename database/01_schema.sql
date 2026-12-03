-- ============================================================
-- LifeKey AI — Schema Migration 01: Core Tables
-- Run after 00_extensions.sql
-- ============================================================

-- ─── profiles ────────────────────────────────────────────────────────────────
-- One row per auth.users entry. Created automatically on signup via trigger.
create table if not exists public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  name            text        not null default '',
  email           text        not null default '',
  avatar_initials text        not null default '',
  blood_group     text,
  date_of_birth   date,
  phone           text,
  address         text,

  -- Emergency contact (stored as a single JSONB column for simplicity)
  emergency_contact jsonb,       -- { name, relationship, phone }

  -- Arrays stored as JSONB — each element has the same shape as the TS type
  allergies       jsonb         not null default '[]'::jsonb,
  medications     jsonb         not null default '[]'::jsonb,
  conditions      jsonb         not null default '[]'::jsonb,

  -- Emergency profile settings
  emergency_profile_enabled  boolean not null default false,
  emergency_approved_fields  text[]  not null default '{}',

  created_at      timestamptz   not null default now(),
  updated_at      timestamptz   not null default now()
);

comment on table public.profiles is
  'Extended user profile. Linked 1-to-1 with auth.users.';

-- ─── medical_documents ───────────────────────────────────────────────────────
create table if not exists public.medical_documents (
  id                  uuid        primary key default uuid_generate_v4(),
  user_id             uuid        not null references public.profiles(id) on delete cascade,
  file_name           text        not null,
  file_type           text        not null check (file_type in ('pdf', 'jpg', 'png')),
  file_size           bigint      not null,
  storage_path        text,                   -- Supabase Storage object path
  document_type       text        not null check (document_type in (
                                    'prescription','blood_report','diagnostic_report',
                                    'discharge_summary','consultation','imaging',
                                    'vaccination','other')),
  document_date       date        not null,
  hospital            text,
  doctor              text,
  verification_status text        not null default 'pending'
                                  check (verification_status in ('pending','verified','flagged','rejected')),
  summary             text,
  extracted_values    jsonb       not null default '[]'::jsonb,
  tags                text[]      not null default '{}',
  uploaded_at         timestamptz not null default now()
);

comment on table public.medical_documents is
  'Medical documents uploaded by users, with AI-extracted metadata.';

create index if not exists idx_medical_documents_user
  on public.medical_documents(user_id);

create index if not exists idx_medical_documents_date
  on public.medical_documents(user_id, document_date desc);

create index if not exists idx_medical_documents_type
  on public.medical_documents(user_id, document_type);

-- Full-text search index on file_name + summary
create index if not exists idx_medical_documents_fts
  on public.medical_documents
  using gin ((to_tsvector('english', coalesce(file_name,'') || ' ' || coalesce(summary,''))));

-- ─── timeline_entries ────────────────────────────────────────────────────────
-- Derived from approved medical_documents; each approved doc adds one entry.
create table if not exists public.timeline_entries (
  id                  uuid        primary key default uuid_generate_v4(),
  user_id             uuid        not null references public.profiles(id) on delete cascade,
  document_id         uuid        not null references public.medical_documents(id) on delete cascade,
  entry_date          date        not null,
  document_type       text        not null,
  title               text        not null,
  hospital            text,
  doctor              text,
  summary             text        not null default '',
  highlights          text[]      not null default '{}',
  verification_status text        not null default 'pending',
  created_at          timestamptz not null default now()
);

comment on table public.timeline_entries is
  'Chronological health events derived from approved documents.';

create index if not exists idx_timeline_user_date
  on public.timeline_entries(user_id, entry_date desc);

-- ─── chat_conversations ───────────────────────────────────────────────────────
create table if not exists public.chat_conversations (
  id          uuid        primary key default uuid_generate_v4(),
  user_id     uuid        not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  title       text
);

-- ─── chat_messages ───────────────────────────────────────────────────────────
create table if not exists public.chat_messages (
  id              uuid        primary key default uuid_generate_v4(),
  conversation_id uuid        not null references public.chat_conversations(id) on delete cascade,
  user_id         uuid        not null references public.profiles(id) on delete cascade,
  role            text        not null check (role in ('user','assistant')),
  content         text        not null,
  sources         jsonb       not null default '[]'::jsonb,
  created_at      timestamptz not null default now()
);

create index if not exists idx_chat_messages_conv
  on public.chat_messages(conversation_id, created_at);

-- ─── agent_activity ──────────────────────────────────────────────────────────
create table if not exists public.agent_activity (
  id          uuid        primary key default uuid_generate_v4(),
  user_id     uuid        not null references public.profiles(id) on delete cascade,
  document_id uuid        references public.medical_documents(id) on delete set null,
  agent_name  text        not null,
  action      text        not null,
  status      text        not null default 'running'
              check (status in ('running','completed','failed','waiting')),
  details     text,
  created_at  timestamptz not null default now()
);

create index if not exists idx_agent_activity_user
  on public.agent_activity(user_id, created_at desc);
