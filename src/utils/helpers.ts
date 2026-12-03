import type { DocumentType, VerificationStatus } from '../types';

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDate(dateStr: string, options?: Intl.DateTimeFormatOptions): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-IN', options ?? { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(dateStr: string): string {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  return date.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function getDocumentTypeLabel(type: DocumentType): string {
  const labels: Record<DocumentType, string> = {
    prescription: 'Prescription',
    blood_report: 'Blood Report',
    diagnostic_report: 'Diagnostic Report',
    discharge_summary: 'Discharge Summary',
    consultation: 'Consultation',
    imaging: 'Imaging / Scan',
    vaccination: 'Vaccination',
    other: 'Other',
  };
  return labels[type] ?? type;
}

export function getDocumentTypeColor(type: DocumentType): string {
  const colors: Record<DocumentType, string> = {
    prescription: 'badge-blue',
    blood_report: 'badge-red',
    diagnostic_report: 'badge-amber',
    discharge_summary: 'badge-slate',
    consultation: 'badge-teal',
    imaging: 'badge-blue',
    vaccination: 'badge-green',
    other: 'badge-slate',
  };
  return colors[type] ?? 'badge-slate';
}

export function getVerificationLabel(status: VerificationStatus): string {
  const labels: Record<VerificationStatus, string> = {
    pending: 'Pending',
    verified: 'Verified',
    flagged: 'Flagged',
    rejected: 'Rejected',
  };
  return labels[status];
}

export function getVerificationColor(status: VerificationStatus): string {
  const colors: Record<VerificationStatus, string> = {
    pending: 'badge-amber',
    verified: 'badge-green',
    flagged: 'badge-red',
    rejected: 'badge-red',
  };
  return colors[status];
}

export function getValueStatusColor(status?: string): string {
  if (!status) return 'text-slate-600';
  if (status === 'normal') return 'text-green-600';
  if (status === 'low') return 'text-blue-600';
  if (status === 'high') return 'text-amber-600';
  if (status === 'critical') return 'text-red-600';
  return 'text-slate-600';
}

export function getValueStatusBg(status?: string): string {
  if (!status) return '';
  if (status === 'normal') return 'bg-green-50 border-green-200';
  if (status === 'low') return 'bg-blue-50 border-blue-200';
  if (status === 'high') return 'bg-amber-50 border-amber-200';
  if (status === 'critical') return 'bg-red-50 border-red-200';
  return '';
}

export function truncate(str: string, maxLen: number): string {
  if (str.length <= maxLen) return str;
  return str.slice(0, maxLen) + '…';
}

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function timeAgo(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(dateStr);
}
