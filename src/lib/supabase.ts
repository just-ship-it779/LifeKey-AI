import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

// ─── Environment variable validation ─────────────────────────────────────────
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured =
  !!supabaseUrl &&
  !!supabaseAnonKey &&
  supabaseUrl !== 'https://your-project.supabase.co' &&
  supabaseAnonKey !== 'your_anon_key_here';

// ─── Supabase client singleton ────────────────────────────────────────────────
// When env vars are absent (development without .env) we still create a client
// pointed at a placeholder URL — operations will fail gracefully and the app
// falls back to demo mode.
export const supabase = createClient<Database>(
  supabaseUrl ?? 'https://placeholder.supabase.co',
  supabaseAnonKey ?? 'placeholder',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'lifekey-auth',
    },
  }
);

// ─── Storage helpers ──────────────────────────────────────────────────────────
export const BUCKET = 'medical-documents';

/** Build the storage path for a file: `{userId}/{docId}/{filename}` */
export function storagePath(userId: string, docId: string, fileName: string): string {
  // Sanitise filename to avoid URL issues
  const safe = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${userId}/${docId}/${safe}`;
}

/** Get a short-lived signed URL (1 hour) for a private document */
export async function getSignedUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 3600);
  if (error) return null;
  return data.signedUrl;
}
