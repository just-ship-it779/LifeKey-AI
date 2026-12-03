import { describe, expect, it, vi } from 'vitest';
import {
  formatDate,
  formatFileSize,
  getDocumentTypeLabel,
  getValueStatusColor,
  getVerificationLabel,
  timeAgo,
  truncate,
} from './helpers';

describe('formatFileSize', () => {
  it('uses B, KB and MB at the right boundaries', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(1024)).toBe('1.0 KB');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});

describe('formatDate', () => {
  it('shows a dash for a missing date', () => {
    expect(formatDate('')).toBe('—');
  });

  it('formats in Indian English day-month-year order', () => {
    expect(formatDate('2024-11-15')).toBe('15 Nov 2024');
  });
});

describe('labels and colours', () => {
  it('maps document types to readable labels', () => {
    expect(getDocumentTypeLabel('blood_report')).toBe('Blood Report');
    expect(getDocumentTypeLabel('imaging')).toBe('Imaging / Scan');
  });

  it('maps verification status to labels', () => {
    expect(getVerificationLabel('pending')).toBe('Pending');
    expect(getVerificationLabel('verified')).toBe('Verified');
  });

  it('highlights critical lab values in red and falls back to neutral', () => {
    expect(getValueStatusColor('critical')).toBe('text-red-600');
    expect(getValueStatusColor('normal')).toBe('text-green-600');
    expect(getValueStatusColor(undefined)).toBe('text-slate-600');
    expect(getValueStatusColor('unknown')).toBe('text-slate-600');
  });
});

describe('truncate', () => {
  it('leaves short text alone and adds an ellipsis to long text', () => {
    expect(truncate('short', 10)).toBe('short');
    expect(truncate('a long summary', 6)).toBe('a long…');
  });
});

describe('timeAgo', () => {
  it('counts minutes, hours and days, then falls back to a date', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-11-15T12:00:00Z'));
    expect(timeAgo('2024-11-15T11:59:45Z')).toBe('just now');
    expect(timeAgo('2024-11-15T11:30:00Z')).toBe('30m ago');
    expect(timeAgo('2024-11-15T07:00:00Z')).toBe('5h ago');
    expect(timeAgo('2024-11-12T12:00:00Z')).toBe('3d ago');
    expect(timeAgo('2024-08-01T12:00:00Z')).toBe('1 Aug 2024');
    vi.useRealTimers();
  });
});
