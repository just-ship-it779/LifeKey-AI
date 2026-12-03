-- ============================================================
-- LifeKey AI — Database Bootstrap
-- Run this file first in the Supabase SQL Editor.
-- ============================================================

-- Enable UUID generation
create extension if not exists "uuid-ossp";

-- Enable pg_trgm for fast text search on document filenames / summaries
create extension if not exists "pg_trgm";
