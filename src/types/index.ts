// ─── User & Profile ───────────────────────────────────────────────────────────
export interface User {
  id: string;
  name: string;
  email: string;
  avatarInitials: string;
  bloodGroup?: string;
  dateOfBirth?: string;
  phone?: string;
  address?: string;
}

export interface EmergencyContact {
  name: string;
  relationship: string;
  phone: string;
}

export interface Allergy {
  id: string;
  name: string;
  severity: 'mild' | 'moderate' | 'severe';
  notes?: string;
}

export interface Medication {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
  prescribedBy?: string;
  startDate?: string;
}

export interface MedicalCondition {
  id: string;
  name: string;
  diagnosedDate?: string;
  status: 'active' | 'resolved' | 'monitoring';
}

export interface UserProfile extends User {
  emergencyContact?: EmergencyContact;
  allergies: Allergy[];
  medications: Medication[];
  conditions: MedicalCondition[];
  emergencyProfileEnabled: boolean;
  emergencyApprovedFields: string[];
}

// ─── Medical Documents ────────────────────────────────────────────────────────
export type DocumentType =
  | 'prescription'
  | 'blood_report'
  | 'diagnostic_report'
  | 'discharge_summary'
  | 'consultation'
  | 'imaging'
  | 'vaccination'
  | 'other';

export type VerificationStatus = 'pending' | 'verified' | 'flagged' | 'rejected';

export interface ExtractedValue {
  name: string;
  value: string;
  unit?: string;
  referenceRange?: string;
  status?: 'normal' | 'low' | 'high' | 'critical';
}

export interface MedicalDocument {
  id: string;
  userId: string;
  fileName: string;
  fileType: 'pdf' | 'jpg' | 'png';
  fileSize: number;
  documentType: DocumentType;
  documentDate: string;
  uploadedAt: string;
  hospital?: string;
  doctor?: string;
  verificationStatus: VerificationStatus;
  summary?: string;
  extractedValues?: ExtractedValue[];
  tags?: string[];
  storagePath?: string;   // Supabase Storage object path — used to generate signed URLs
  isDemo?: boolean;
}

// ─── Timeline ─────────────────────────────────────────────────────────────────
export interface TimelineEntry {
  id: string;
  date: string;
  documentType: DocumentType;
  title: string;
  hospital?: string;
  doctor?: string;
  summary: string;
  documentId: string;
  verificationStatus: VerificationStatus;
  highlights?: string[];
  isDemo?: boolean;
}

// ─── AI Chat ──────────────────────────────────────────────────────────────────
export type MessageRole = 'user' | 'assistant';

export interface SourceReference {
  documentId: string;
  documentTitle: string;
  documentDate: string;
  excerpt?: string;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: string;
  sources?: SourceReference[];
  isLoading?: boolean;
}

// ─── Doctor Visit ─────────────────────────────────────────────────────────────
export interface DoctorVisitSummary {
  id: string;
  generatedAt: string;
  selectedDocumentIds: string[];
  profileSnapshot: Partial<UserProfile>;
  aiGeneratedContent: string;
  suggestedQuestions: string[];
  isReviewed: boolean;
}

// ─── Agent Activity ───────────────────────────────────────────────────────────
export type AgentStatus = 'running' | 'completed' | 'failed' | 'waiting';

export interface AgentActivity {
  id: string;
  agentName: string;
  action: string;
  status: AgentStatus;
  timestamp: string;
  details?: string;
}
