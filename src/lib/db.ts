// ============================================================
// Supabase DB helpers — thin wrapper to avoid typed client friction
// All query results are cast to unknown and validated at the row mapper level.
// ============================================================

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SupaRow = Record<string, any>;

import { supabase } from './supabase';

/** Run a Supabase query and return typed rows */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function dbSelect(table: string, builder: (q: any) => any): Promise<{ data: SupaRow[]; error: string | null }> {
  const q = supabase.from(table as never);
  const { data, error } = await builder(q);
  if (error) return { data: [], error: (error as { message: string }).message };
  return { data: (data ?? []) as SupaRow[], error: null };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function dbSelectOne(table: string, builder: (q: any) => any): Promise<{ data: SupaRow | null; error: string | null }> {
  const q = supabase.from(table as never);
  const { data, error } = await builder(q);
  if (error) return { data: null, error: (error as { message: string }).message };
  return { data: data as SupaRow | null, error: null };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function dbInsert(table: string, payload: SupaRow, returning = true): Promise<{ data: SupaRow | null; error: string | null }> {
  const q = supabase.from(table as never).insert(payload as never);
  const withReturn = returning ? q.select().single() : q;
  const { data, error } = await withReturn;
  if (error) return { data: null, error: (error as { message: string }).message };
  return { data: returning ? (data as unknown as SupaRow) : null, error: null };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function dbUpdate(table: string, payload: SupaRow, matchCol: string, matchVal: string): Promise<{ error: string | null }> {
  const { error } = await (supabase.from(table as never).update(payload as never) as any).eq(matchCol, matchVal);
  if (error) return { error: (error as { message: string }).message };
  return { error: null };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function dbUpsert(table: string, payload: SupaRow, onConflict: string): Promise<{ error: string | null }> {
  const { error } = await (supabase.from(table as never) as any).upsert(payload, { onConflict });
  if (error) return { error: (error as { message: string }).message };
  return { error: null };
}
