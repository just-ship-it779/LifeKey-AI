// ============================================================
// Document Service — CRUD for medical_documents + storage
// ============================================================
import { dbSelect, dbInsert, dbUpdate, type SupaRow } from './db';
import { supabase, BUCKET, storagePath } from './supabase';
import type { MedicalDocument, DocumentType, VerificationStatus, ExtractedValue } from '../types';

export function rowToDocument(row: SupaRow): MedicalDocument {
  return {
    id:                 row.id,
    userId:             row.user_id,
    fileName:           row.file_name,
    fileType:           row.file_type as 'pdf' | 'jpg' | 'png',
    fileSize:           row.file_size,
    documentType:       row.document_type as DocumentType,
    documentDate:       row.document_date,
    uploadedAt:         row.uploaded_at,
    hospital:           row.hospital ?? undefined,
    doctor:             row.doctor ?? undefined,
    verificationStatus: row.verification_status as VerificationStatus,
    summary:            row.summary ?? undefined,
    extractedValues:    (row.extracted_values as ExtractedValue[]) ?? [],
    tags:               (row.tags as string[]) ?? [],
    storagePath:        row.storage_path ?? undefined,
  } as MedicalDocument;
}

export async function fetchDocuments(userId: string): Promise<{ data: MedicalDocument[]; error: string | null }> {
  const { data, error } = await dbSelect('medical_documents', q =>
    q.select('*').eq('user_id', userId).order('document_date', { ascending: false })
  );
  if (error) return { data: [], error };
  return { data: data.map(rowToDocument), error: null };
}

export interface UploadDocumentParams {
  userId: string;
  file: File;
  documentType: DocumentType;
  documentDate: string;
  hospital?: string;
  doctor?: string;
  summary?: string;
  extractedValues?: ExtractedValue[];
  tags?: string[];
}

export async function uploadDocument(params: UploadDocumentParams): Promise<{ data: MedicalDocument | null; error: string | null }> {
  const { userId, file, documentType, documentDate, hospital, doctor, summary, extractedValues, tags } = params;

  const docId = crypto.randomUUID();
  const path = storagePath(userId, docId, file.name);

  // Upload to storage
  const { error: storageError } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { upsert: false, contentType: file.type });

  if (storageError) {
    return { data: null, error: `Storage upload failed: ${storageError.message}` };
  }

  const fileType = file.name.toLowerCase().endsWith('.pdf') ? 'pdf'
    : file.name.toLowerCase().endsWith('.png') ? 'png' : 'jpg';

  const payload: SupaRow = {
    id:                  docId,
    user_id:             userId,
    file_name:           file.name,
    file_type:           fileType,
    file_size:           file.size,
    storage_path:        path,
    document_type:       documentType,
    document_date:       documentDate,
    hospital:            hospital ?? null,
    doctor:              doctor ?? null,
    verification_status: 'pending',
    summary:             summary ?? null,
    extracted_values:    extractedValues ?? [],
    tags:                tags ?? [],
  };

  const { data: row, error: dbError } = await dbInsert('medical_documents', payload);

  if (dbError) {
    await supabase.storage.from(BUCKET).remove([path]);
    return { data: null, error: `Database insert failed: ${dbError}` };
  }

  return { data: row ? rowToDocument(row) : null, error: null };
}

export async function updateDocument(
  docId: string,
  updates: Partial<Pick<MedicalDocument, 'verificationStatus' | 'summary' | 'extractedValues' | 'tags' | 'doctor' | 'hospital' | 'documentDate'>>
): Promise<{ error: string | null }> {
  const payload: SupaRow = {};
  if (updates.verificationStatus !== undefined) payload.verification_status = updates.verificationStatus;
  if (updates.summary !== undefined)            payload.summary             = updates.summary;
  if (updates.extractedValues !== undefined)    payload.extracted_values    = updates.extractedValues;
  if (updates.tags !== undefined)               payload.tags                = updates.tags;
  if (updates.doctor !== undefined)             payload.doctor              = updates.doctor;
  if (updates.hospital !== undefined)           payload.hospital            = updates.hospital;
  if (updates.documentDate !== undefined)       payload.document_date       = updates.documentDate;

  return dbUpdate('medical_documents', payload, 'id', docId);
}
