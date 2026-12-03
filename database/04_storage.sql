-- ============================================================
-- LifeKey AI — Migration 04: Supabase Storage Bucket
-- Run after 03_triggers.sql
-- ============================================================

-- Create a private bucket for medical documents
-- (Files are accessed via signed URLs, never publicly listed)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'medical-documents',
  'medical-documents',
  false,                      -- private bucket
  20971520,                   -- 20 MB per file
  array[
    'application/pdf',
    'image/jpeg',
    'image/png'
  ]
)
on conflict (id) do update set
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ─── Storage RLS policies ────────────────────────────────────────────────────
-- Users can only read/write files under their own user-id prefix.
-- Object path convention: {user_id}/{document_id}/{filename}

drop policy if exists "storage: owner upload"   on storage.objects;
drop policy if exists "storage: owner download" on storage.objects;
drop policy if exists "storage: owner delete"   on storage.objects;

create policy "storage: owner upload"
  on storage.objects for insert
  with check (
    bucket_id = 'medical-documents'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "storage: owner download"
  on storage.objects for select
  using (
    bucket_id = 'medical-documents'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "storage: owner delete"
  on storage.objects for delete
  using (
    bucket_id = 'medical-documents'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
