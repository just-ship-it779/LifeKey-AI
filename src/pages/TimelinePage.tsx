import React, { useState, useMemo } from 'react';
import { Clock, Filter, ChevronDown, FileText, Search, X } from 'lucide-react';
import clsx from 'clsx';
import { useApp } from '../context/AppContext';
import { PageHeader, DemoBanner, EmptyState } from '../components/ui';
import type { DocumentType, VerificationStatus } from '../types';
import { formatDate, getDocumentTypeLabel, getDocumentTypeColor, getVerificationColor, getVerificationLabel } from '../utils/helpers';

const DOC_TYPE_OPTIONS: { value: DocumentType | ''; label: string }[] = [
  { value: '', label: 'All Types' },
  { value: 'blood_report', label: 'Blood Report' },
  { value: 'prescription', label: 'Prescription' },
  { value: 'consultation', label: 'Consultation' },
  { value: 'diagnostic_report', label: 'Diagnostic Report' },
  { value: 'discharge_summary', label: 'Discharge Summary' },
  { value: 'imaging', label: 'Imaging / Scan' },
  { value: 'vaccination', label: 'Vaccination' },
];

const DOC_TYPE_ICONS: Partial<Record<DocumentType, string>> = {
  blood_report: '🩸',
  prescription: '💊',
  consultation: '👨‍⚕️',
  diagnostic_report: '🔬',
  discharge_summary: '🏥',
  imaging: '📷',
  vaccination: '💉',
  other: '📄',
};

export default function TimelinePage() {
  const { timeline } = useApp();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<DocumentType | ''>('');

  const filtered = useMemo(() => {
    return timeline.filter((entry) => {
      const matchSearch = !search ||
        entry.title.toLowerCase().includes(search.toLowerCase()) ||
        entry.hospital?.toLowerCase().includes(search.toLowerCase()) ||
        entry.doctor?.toLowerCase().includes(search.toLowerCase()) ||
        entry.summary.toLowerCase().includes(search.toLowerCase());
      const matchType = !typeFilter || entry.documentType === typeFilter;
      return matchSearch && matchType;
    });
  }, [timeline, search, typeFilter]);

  // Group by year
  const groupedByYear = useMemo(() => {
    const groups: Record<string, typeof filtered> = {};
    filtered.forEach(entry => {
      const year = new Date(entry.date).getFullYear().toString();
      if (!groups[year]) groups[year] = [];
      groups[year].push(entry);
    });
    return Object.entries(groups).sort(([a], [b]) => Number(b) - Number(a));
  }, [filtered]);

  return (
    <div>
      <DemoBanner />
      <PageHeader
        title="Health Timeline"
        subtitle={`${timeline.length} events in your medical history`}
      />

      {/* Filters */}
      <div className="card p-4 mb-6 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            className="input pl-9"
            placeholder="Search timeline…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" onClick={() => setSearch('')}>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="relative">
          <select
            className="input pr-8 appearance-none cursor-pointer min-w-40"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as DocumentType | '')}
          >
            {DOC_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
        </div>
        {(search || typeFilter) && (
          <button onClick={() => { setSearch(''); setTypeFilter(''); }} className="btn-ghost text-sm">
            <X className="w-3.5 h-3.5" /> Clear
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Clock}
            title="No timeline events found"
            description="Upload and approve medical documents to build your health timeline."
          />
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByYear.map(([year, entries]) => (
            <div key={year}>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-14 h-7 bg-navy-700 text-white text-xs font-bold rounded-full flex items-center justify-center">
                  {year}
                </div>
                <div className="flex-1 h-px bg-slate-200" />
                <span className="text-xs text-slate-400">{entries.length} event{entries.length !== 1 ? 's' : ''}</span>
              </div>

              <div className="relative ml-3">
                {/* Vertical line */}
                <div className="absolute left-4 top-0 bottom-0 w-px bg-slate-200" />

                <div className="space-y-4">
                  {entries.map((entry, idx) => (
                    <div key={entry.id} className="relative flex gap-5">
                      {/* Dot */}
                      <div className={clsx(
                        'w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 z-10 border-2 border-white shadow-sm',
                        entry.verificationStatus === 'verified' ? 'bg-teal-100' :
                        entry.verificationStatus === 'pending' ? 'bg-amber-100' : 'bg-slate-100'
                      )}>
                        <span className="text-sm">{DOC_TYPE_ICONS[entry.documentType] ?? '📄'}</span>
                      </div>

                      {/* Card */}
                      <div className="flex-1 card p-4 hover:shadow-card-hover transition-shadow">
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <p className="font-semibold text-navy-700 text-sm">{entry.title}</p>
                            <p className="text-xs text-slate-500 mt-0.5">{formatDate(entry.date)}</p>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className={clsx('badge', getDocumentTypeColor(entry.documentType))}>
                              {getDocumentTypeLabel(entry.documentType)}
                            </span>
                            <span className={clsx('badge', getVerificationColor(entry.verificationStatus))}>
                              {getVerificationLabel(entry.verificationStatus)}
                            </span>
                          </div>
                        </div>

                        {(entry.hospital || entry.doctor) && (
                          <p className="text-xs text-slate-500 mb-2">
                            {entry.hospital}{entry.hospital && entry.doctor ? ' • ' : ''}{entry.doctor}
                          </p>
                        )}

                        <p className="text-sm text-slate-600 leading-relaxed">{entry.summary}</p>

                        {entry.highlights && entry.highlights.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-3">
                            {entry.highlights.map((h) => (
                              <span key={h} className="text-xs bg-teal-50 border border-teal-200 text-teal-700 px-2 py-0.5 rounded-full">
                                {h}
                              </span>
                            ))}
                          </div>
                        )}

                        {entry.isDemo && (
                          <span className="demo-banner mt-2 inline-block">Demo Data</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
