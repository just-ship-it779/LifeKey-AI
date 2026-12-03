-- ============================================================
-- LifeKey AI — Migration 03: Triggers & Functions
-- Run after 02_rls.sql
-- ============================================================

-- ─── Auto-create profile row on signup ───────────────────────────────────────
-- Fires immediately after a new row is inserted into auth.users.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  raw_name  text;
  initials  text;
begin
  -- Pull display name from metadata if available, otherwise use email prefix
  raw_name := coalesce(
    new.raw_user_meta_data->>'name',
    split_part(new.email, '@', 1)
  );

  -- Build 1-2 character initials
  initials := upper(
    left(
      array_to_string(
        array(
          select left(word, 1)
          from unnest(string_to_array(raw_name, ' ')) as word
        ),
        ''
      ),
      2
    )
  );

  insert into public.profiles (id, name, email, avatar_initials)
  values (
    new.id,
    raw_name,
    coalesce(new.email, ''),
    initials
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- Drop existing trigger before recreating (safe to run multiple times)
drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ─── Updated-at auto-stamp ────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();
