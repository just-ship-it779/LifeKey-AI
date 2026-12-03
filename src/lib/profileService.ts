// ============================================================
// Profile Service — CRUD for public.profiles
// ============================================================
import { dbSelectOne, dbUpdate, dbUpsert, type SupaRow } from './db';
import type { UserProfile, Allergy, Medication, MedicalCondition, EmergencyContact } from '../types';

export function rowToProfile(row: SupaRow): UserProfile {
  return {
    id:                       row.id,
    name:                     row.name ?? '',
    email:                    row.email ?? '',
    avatarInitials:           row.avatar_initials ?? '',
    bloodGroup:               row.blood_group ?? undefined,
    dateOfBirth:              row.date_of_birth ?? undefined,
    phone:                    row.phone ?? undefined,
    address:                  row.address ?? undefined,
    emergencyContact:         (row.emergency_contact as EmergencyContact | null) ?? undefined,
    allergies:                (row.allergies as Allergy[]) ?? [],
    medications:              (row.medications as Medication[]) ?? [],
    conditions:               (row.conditions as MedicalCondition[]) ?? [],
    emergencyProfileEnabled:  row.emergency_profile_enabled ?? false,
    emergencyApprovedFields:  (row.emergency_approved_fields as string[]) ?? [],
  };
}

export async function fetchProfile(userId: string): Promise<UserProfile | null> {
  const { data, error } = await dbSelectOne('profiles', q =>
    q.select('*').eq('id', userId).single()
  );
  if (error || !data) return null;
  return rowToProfile(data);
}

export async function updateProfile(
  userId: string,
  updates: Partial<UserProfile>
): Promise<{ error: string | null }> {
  const payload: SupaRow = {};

  if (updates.name !== undefined)              payload.name             = updates.name;
  if (updates.email !== undefined)             payload.email            = updates.email;
  if (updates.phone !== undefined)             payload.phone            = updates.phone || null;
  if (updates.address !== undefined)           payload.address          = updates.address || null;
  if (updates.dateOfBirth !== undefined)       payload.date_of_birth    = updates.dateOfBirth || null;
  if (updates.bloodGroup !== undefined)        payload.blood_group      = updates.bloodGroup || null;
  if (updates.avatarInitials !== undefined)    payload.avatar_initials  = updates.avatarInitials;
  if (updates.emergencyContact !== undefined)  payload.emergency_contact = updates.emergencyContact ?? null;
  if (updates.allergies !== undefined)         payload.allergies        = updates.allergies;
  if (updates.medications !== undefined)       payload.medications      = updates.medications;
  if (updates.conditions !== undefined)        payload.conditions       = updates.conditions;
  if (updates.emergencyProfileEnabled !== undefined)
    payload.emergency_profile_enabled = updates.emergencyProfileEnabled;
  if (updates.emergencyApprovedFields !== undefined)
    payload.emergency_approved_fields = updates.emergencyApprovedFields;

  if (Object.keys(payload).length === 0) return { error: null };

  return dbUpdate('profiles', payload, 'id', userId);
}
