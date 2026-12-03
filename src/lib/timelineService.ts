// ============================================================
// Timeline Service — CRUD for timeline_entries
// ============================================================
import { dbSelect, dbInsert, type SupaRow } from './db';
import type { TimelineEntry, DocumentType, VerificationStatus } from '../types';

export function rowToTimelineEntry(row: SupaRow): TimelineEntry {
  return {
    id:                 row.id,
    date:               row.entry_date,
    documentType:       row.document_type as DocumentType,
    title:              row.title,
    hospital:           row.hospital ?? undefined,
    doctor:             row.doctor ?? undefined,
    summary:            row.summary,
    documentId:         row.document_id,
    verificationStatus: row.verification_status as VerificationStatus,
    highlights:         (row.highlights as string[]) ?? [],
  };
}

export async function fetchTimeline(userId: string): Promise<{ data: TimelineEntry[]; error: string | null }> {
  const { data, error } = await dbSelect('timeline_entries', q =>
    q.select('*').eq('user_id', userId).order('entry_date', { ascending: false })
  );
  if (error) return { data: [], error };
  return { data: data.map(rowToTimelineEntry), error: null };
}

export async function insertTimelineEntry(
  userId: string,
  entry: Omit<TimelineEntry, 'id'>
): Promise<{ data: TimelineEntry | null; error: string | null }> {
  const payload: SupaRow = {
    user_id:             userId,
    document_id:         entry.documentId,
    entry_date:          entry.date,
    document_type:       entry.documentType,
    title:               entry.title,
    hospital:            entry.hospital ?? null,
    doctor:              entry.doctor ?? null,
    summary:             entry.summary,
    highlights:          entry.highlights ?? [],
    verification_status: entry.verificationStatus,
  };

  const { data: row, error } = await dbInsert('timeline_entries', payload);
  if (error) return { data: null, error };
  return { data: row ? rowToTimelineEntry(row) : null, error: null };
}
