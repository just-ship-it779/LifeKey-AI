import React, { useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, FileText, X, ChevronDown, ExternalLink, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { useApp } from '../context/AppContext';
import { PageHeader, DemoBanner, EmptyState } from '../components/ui';
import DocumentCard from '../components/DocumentCard';
import type { MedicalDocument, DocumentType, VerificationStatus } from '../types';
import { getDocumentTypeLabel } from '../utils/helpers';
import { getSignedUrl, isSupabaseConfigured } from '../lib/supabase';

const DOC_TYPE_OPTIONS: { value: DocumentType | ''; label: string }[] = [
  { value: '', label: 'All Types' },
  { value: 'blood_report', label: 'Blood Report' },
  { value: 'prescription', label: 'Prescription' },
  { value: 'consultation', label: 'Consultation' },
  { value: 'diagnostic_report', label: 'Diagnostic Report' },
  { value: 'discharge_summary', label: 'Discharge Summary' },
  { value: 'imaging', label: 'Imaging / Scan' },
  { value: 'vaccination', label: 'Vaccination' },
  { value: 'other', label: 'Other' },
];

const VERIFY_OPTIONS: { value: VerificationStatus | ''; label: string }[] = [
  { value: '', label: 'All Statuses' },
  { value: 'verified', label: 'Verified' },
  { value: 'pending', label: 'Pending' },
  { value: 'flagged', label: 'Flagged' },
];

export default function RecordsPage() {
  const { documents, documentsLoading, documentsError, refreshDocuments } = useApp();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<DocumentType | ''>('');
  const [statusFilter, setStatusFilter] = useState<VerificationStatus | ''>('');
  const [selectedDoc, setSelectedDoc] = useState<MedicalDocument | null>(null);

  const filtered = useMemo(() => {
    return documents.filter((doc) => {
      const matchSearch = !search || 
        doc.fileName.toLowerCase().includes(search.toLowerCase()) ||
        doc.hospital?.toLowerCase().includes(search.toLowerCase()) ||
        doc.doctor?.toLowerCase().includes(search.toLowerCase()) ||
        doc.summary?.toLowerCase().includes(search.toLowerCase()) ||
        doc.tags?.some(t => t.toLowerCase().includes(search.toLowerCase()));
      const matchType = !typeFilter || doc.documentType === typeFilter;
      const matchStatus = !statusFilter || doc.verificationStatus === statusFilter;
      return matchSearch && matchType && matchStatus;
    });
  }, [documents, search, typeFilter, statusFilter]);

  return (
    <div>
      {!documentsLoading && !documentsError && <DemoBanner />}
      <PageHeader
        title="Medical Records"
        subtitle={documentsLoading ? 'Loading…' : `${documents.length} documents total`}
        actions={
          <div className="flex gap-2">
            <button onClick={() => refreshDocuments()} className="btn-secondary text-sm py-1.5 px-3">Refresh</button>
            <button onClick={() => navigate('/upload')} className="btn-primary">
              <FileText className="w-4 h-4" /> Upload New
            </button>
          </div>
        }
      />

      {documentsLoading && (
        <div className="card p-10 flex flex-col items-center gap-3">
          <div className="w-6 h-6 border-2 border-teal-200 border-t-teal-600 rounded-full animate-spin" />
          <p className="text-sm text-slate-500">Loading your records…</p>
        </div>
      )}

      {documentsError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700 mb-4">
          <strong>Error loading records:</strong> {documentsError}
        </div>
      )}

      {/* Filters */}
      {!documentsLoading && <div className="card p-4 mb-5">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-48">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              className="input pl-9"
              placeholder="Search documents, hospitals, doctors…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                onClick={() => setSearch('')}
              >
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

          <div className="relative">
            <select
              className="input pr-8 appearance-none cursor-pointer min-w-40"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as VerificationStatus | '')}
            >
              {VERIFY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
          </div>

          {(typeFilter || statusFilter || search) && (
            <button
              onClick={() => { setSearch(''); setTypeFilter(''); setStatusFilter(''); }}
              className="btn-ghost text-sm"
            >
              <X className="w-3.5 h-3.5" /> Clear filters
            </button>
          )}
        </div>
      </div>}

      {/* Results count */}
      {(search || typeFilter || statusFilter) && (
        <p className="text-sm text-slate-500 mb-3">
          {filtered.length} result{filtered.length !== 1 ? 's' : ''} found
        </p>
      )}

      {/* Document Grid */}
      {!documentsLoading && filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={FileText}
            title="No documents found"
            description={search || typeFilter || statusFilter ? 'Try adjusting your search or filters.' : 'Upload your first medical document to get started.'}
            action={
              <button onClick={() => navigate('/upload')} className="btn-primary">
                Upload Document
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((doc) => (
            <DocumentCard
              key={doc.id}
              doc={doc}
              onClick={setSelectedDoc}
              selected={selectedDoc?.id === doc.id}
            />
          ))}
        </div>
      )}

      {/* Detail Panel */}
      {selectedDoc && (
        <DocumentDetailPanel doc={selectedDoc} onClose={() => setSelectedDoc(null)} />
      )}
    </div>
  );
}

function DocumentDetailPanel({ doc, onClose }: { doc: MedicalDocument; onClose: () => void }) {
  const formatDate = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const formatFileSize = (b: number) => b < 1024*1024 ? `${(b/1024).toFixed(1)} KB` : `${(b/1024/1024).toFixed(1)} MB`;
  const [urlLoading, setUrlLoading] = useState(false);

  const handleViewFile = useCallback(async () => {
    if (!doc.storagePath || !isSupabaseConfigured) return;
    setUrlLoading(true);
    const url = await getSignedUrl(doc.storagePath);
    setUrlLoading(false);
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }, [doc.storagePath]);

  return (
    <div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-5 border-b border-slate-100">
          <div>
            <h3 className="font-semibold text-navy-700 text-base">{doc.fileName}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{formatDate(doc.documentDate)}</p>
          </div>
          <div className="flex items-center gap-2">
            {doc.storagePath && isSupabaseConfigured && (
              <button
                onClick={handleViewFile}
                disabled={urlLoading}
                className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
                title="Open original file in a new tab"
              >
                {urlLoading
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : <ExternalLink className="w-3.5 h-3.5" />}
                View File
              </button>
            )}
            <button onClick={onClose} className="btn-ghost p-2">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Meta info */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            {[
              ['Provider', doc.hospital ?? '—'],
              ['Doctor', doc.doctor ?? '—'],
              ['File size', formatFileSize(doc.fileSize)],
              ['File type', doc.fileType.toUpperCase()],
            ].map(([label, val]) => (
              <div key={label} className="bg-slate-50 rounded-lg p-3">
                <p className="text-xs text-slate-400 mb-0.5">{label}</p>
                <p className="font-medium text-slate-700">{val}</p>
              </div>
            ))}
          </div>

          {/* AI Summary */}
          {doc.summary && (
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">AI-Generated Summary</p>
              <div className="bg-teal-50 border border-teal-100 rounded-lg p-3">
                <p className="text-sm text-slate-700 leading-relaxed">{doc.summary}</p>
                <p className="text-xs text-teal-600 mt-2 italic">AI-generated • Always verify with your doctor</p>
              </div>
            </div>
          )}

          {/* Extracted values */}
          {doc.extractedValues && doc.extractedValues.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Extracted Values</p>
              <div className="grid grid-cols-2 gap-2">
                {doc.extractedValues.map((val) => (
                  <div
                    key={val.name}
                    className={clsx(
                      'rounded-lg border p-3',
                      val.status === 'high' ? 'bg-amber-50 border-amber-200' :
                      val.status === 'low' ? 'bg-blue-50 border-blue-200' :
                      val.status === 'critical' ? 'bg-red-50 border-red-200' :
                      'bg-slate-50 border-slate-200'
                    )}
                  >
                    <p className="text-xs text-slate-500 mb-0.5">{val.name}</p>
                    <p className={clsx(
                      'font-bold',
                      val.status === 'high' ? 'text-amber-700' :
                      val.status === 'low' ? 'text-blue-700' :
                      val.status === 'critical' ? 'text-red-700' :
                      'text-slate-800'
                    )}>
                      {val.value} {val.unit}
                    </p>
                    {val.referenceRange && (
                      <p className="text-xs text-slate-400">Ref: {val.referenceRange}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tags */}
          {doc.tags && doc.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {doc.tags.map(tag => (
                <span key={tag} className="badge badge-slate">{tag}</span>
              ))}
            </div>
          )}

          {doc.isDemo && (
            <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded px-2 py-1 text-center">
              This is demo data. Upload a real document to see actual AI extraction.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
