import React, { useState, useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  Upload, FileText, X, CheckCircle2, Loader2, Info, AlertCircle,
  AlertTriangle, ChevronDown, ChevronUp, TrendingUp, TrendingDown,
  Minus, Zap,
} from 'lucide-react';
import clsx from 'clsx';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui';
import type { DocumentType } from '../types';
import { formatFileSize, generateId, getDocumentTypeLabel } from '../utils/helpers';
import type { ProcessDocumentResponse, BackendExtractedValue } from '../lib/apiService';
import { mapExtractedValue } from '../lib/apiService';

const DOC_TYPES: { value: DocumentType; label: string; description: string }[] = [
  { value: 'blood_report',      label: 'Blood Report',      description: 'CBC, HbA1c, lipid profile, etc.' },
  { value: 'prescription',      label: 'Prescription',      description: 'Doctor-issued medication prescription' },
  { value: 'consultation',      label: 'Consultation',      description: 'Clinical notes, follow-up records' },
  { value: 'diagnostic_report', label: 'Diagnostic Report', description: 'Ultrasound, biopsy, ECG reports' },
  { value: 'discharge_summary', label: 'Discharge Summary', description: 'Hospital discharge documentation' },
  { value: 'imaging',           label: 'Imaging / Scan',    description: 'X-ray, MRI, CT scan reports' },
  { value: 'vaccination',       label: 'Vaccination Record',description: 'Immunisation certificates' },
  { value: 'other',             label: 'Other',             description: 'Any other medical document' },
];

type UploadStep = 'select' | 'configure' | 'processing' | 'review' | 'done';

interface UploadedFile {
  file: File;
  preview?: string;
  id: string;
}

// ─── Status badge helpers ────────────────────────────────────────────────────
function ValueStatusIcon({ status }: { status?: string | null }) {
  if (status === 'high' || status === 'critical')
    return <TrendingUp className="w-3.5 h-3.5 text-red-500" />;
  if (status === 'low')
    return <TrendingDown className="w-3.5 h-3.5 text-blue-500" />;
  if (status === 'normal')
    return <Minus className="w-3.5 h-3.5 text-green-500" />;
  return null;
}

function ValueStatusBadge({ status }: { status?: string | null }) {
  if (!status) return null;
  const styles: Record<string, string> = {
    normal:   'bg-green-50 text-green-700 border-green-200',
    low:      'bg-blue-50 text-blue-700 border-blue-200',
    high:     'bg-orange-50 text-orange-700 border-orange-200',
    critical: 'bg-red-50 text-red-700 border-red-200',
  };
  return (
    <span className={clsx('px-1.5 py-0.5 rounded text-xs border font-medium capitalize', styles[status] ?? 'bg-slate-50 text-slate-600 border-slate-200')}>
      {status}
    </span>
  );
}

function ConfidenceDot({ confidence }: { confidence?: number | null }) {
  if (confidence == null) return null;
  const pct = Math.round(confidence * 100);
  const color = pct >= 80 ? 'bg-green-400' : pct >= 50 ? 'bg-yellow-400' : 'bg-red-400';
  return (
    <span className="flex items-center gap-1 text-xs text-slate-400">
      <span className={clsx('w-1.5 h-1.5 rounded-full', color)} />
      {pct}%
    </span>
  );
}

// ─── Extracted Values Table ───────────────────────────────────────────────────
function ExtractedValuesTable({ values }: { values: BackendExtractedValue[] }) {
  const [expanded, setExpanded] = useState<number | null>(null);

  if (values.length === 0) {
    return <p className="text-sm text-slate-400 italic">No specific test values extracted.</p>;
  }

  return (
    <div className="border border-slate-200 rounded-lg overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            <th className="text-left px-3 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wide">Test / Field</th>
            <th className="text-left px-3 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wide">Value</th>
            <th className="text-left px-3 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wide hidden sm:table-cell">Reference</th>
            <th className="text-left px-3 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wide">Status</th>
            <th className="px-3 py-2 w-6" />
          </tr>
        </thead>
        <tbody>
          {values.map((v, i) => (
            <React.Fragment key={i}>
              <tr
                className={clsx(
                  'border-b border-slate-100 last:border-0 cursor-pointer hover:bg-slate-50',
                  expanded === i && 'bg-slate-50',
                )}
                onClick={() => setExpanded(expanded === i ? null : i)}
              >
                <td className="px-3 py-2.5 font-medium text-slate-700">
                  <div className="flex items-center gap-1.5">
                    <ValueStatusIcon status={v.status} />
                    {v.name}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-slate-700">
                  {v.value}{v.unit && <span className="text-slate-400 ml-1 text-xs">{v.unit}</span>}
                </td>
                <td className="px-3 py-2.5 text-slate-400 text-xs hidden sm:table-cell">
                  {v.reference_range ?? '—'}
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <ValueStatusBadge status={v.status} />
                    <ConfidenceDot confidence={v.confidence} />
                  </div>
                </td>
                <td className="px-3 py-2.5 text-slate-300">
                  {expanded === i ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </td>
              </tr>
              {expanded === i && v.source_text && (
                <tr className="bg-slate-50 border-b border-slate-100">
                  <td colSpan={5} className="px-3 py-2">
                    <p className="text-xs text-slate-500 font-semibold mb-1">Source text from document:</p>
                    <p className="text-xs text-slate-600 italic bg-white border border-slate-200 rounded px-2 py-1.5 leading-relaxed">
                      "{v.source_text}"
                    </p>
                  </td>
                </tr>
              )}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function UploadPage() {
  const { addDocument, processDocument, isApiConfigured, isSupabaseConfigured } = useApp();

  const [step, setStep]                         = useState<UploadStep>('select');
  const [uploadedFiles, setUploadedFiles]       = useState<UploadedFile[]>([]);
  const [docType, setDocType]                   = useState<DocumentType>('other');
  const [docDate, setDocDate]                   = useState('');
  const [hospital, setHospital]                 = useState('');
  const [doctor, setDoctor]                     = useState('');
  const [processingProgress, setProcessingProgress] = useState(0);
  const [processingStep, setProcessingStep]     = useState('');
  const [apiResult, setApiResult]               = useState<ProcessDocumentResponse | null>(null);
  const [uploadError, setUploadError]           = useState<string | null>(null);
  // User may edit extracted date/hospital/doctor before approving
  const [reviewDate, setReviewDate]             = useState('');
  const [reviewHospital, setReviewHospital]     = useState('');
  const [reviewDoctor, setReviewDoctor]         = useState('');

  const onDrop = useCallback((accepted: File[]) => {
    const files = accepted.map(f => ({
      file: f,
      id: generateId(),
      preview: f.type.startsWith('image/') ? URL.createObjectURL(f) : undefined,
    }));
    setUploadedFiles(prev => [...prev, ...files]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'], 'image/jpeg': ['.jpg', '.jpeg'], 'image/png': ['.png'] },
    maxSize: 20 * 1024 * 1024,
    maxFiles: 5,
  });

  const removeFile = (id: string) => {
    setUploadedFiles(prev => {
      const f = prev.find(f => f.id === id);
      if (f?.preview) URL.revokeObjectURL(f.preview);
      return prev.filter(f => f.id !== id);
    });
  };

  // ─── Real processing via FastAPI ─────────────────────────────────────────────
  const handleProcess = async () => {
    if (!uploadedFiles[0]) return;
    setStep('processing');
    setUploadError(null);
    setProcessingProgress(5);

    if (!isApiConfigured) {
      // Demo fallback — no backend
      const demoSteps = [
        'Validating file format and size…',
        'Preparing document locally…',
        'Sending to Document Understanding Agent…',
        'Identifying document type and structure…',
        'Extracting medical values and dates…',
        'Generating plain-language summary…',
        'Running Verification Agent…',
        'Preparing for your review…',
      ];
      for (let i = 0; i < demoSteps.length; i++) {
        setProcessingStep(demoSteps[i]);
        setProcessingProgress(Math.round(((i + 1) / demoSteps.length) * 100));
        await new Promise(r => setTimeout(r, 600));
      }
      // Synthetic result for demo mode
      const f = uploadedFiles[0];
      const demoDocId = generateId();
      setApiResult({
        workflow_run_id: demoDocId,
        document_id: demoDocId,
        storage_path: null,
        file_name: f.file.name,
        file_type: f.file.name.split('.').pop() ?? 'pdf',
        file_size: f.file.size,
        processing_steps: demoSteps,
        extraction: {
          document_type: docType,
          document_date: docDate || null,
          hospital: hospital || null,
          doctor: doctor || null,
          extracted_values: [],
          tags: [],
          summary: 'AI backend not configured. Connect the FastAPI backend with a Gemini API key for real document extraction and understanding.',
          summary_bullet_points: ['Configure VITE_API_URL in your .env file', 'Start the FastAPI backend (see README)', 'Add a valid GEMINI_API_KEY to backend/.env'],
          uncertain_fields: [],
          missing_fields: [],
          ocr_was_used: false,
          overall_confidence: 0,
        },
        verification: { passed: true, flags: [], conflict_warnings: [], duplicate_risk: false, duplicate_document_ids: [] },
        organiser: { category: 'Medical Records' },
        requires_user_approval: true,
        record_saved: false,
        activity_log: [],
        error: null,
      });
      setReviewDate(docDate);
      setReviewHospital(hospital);
      setReviewDoctor(doctor);
      setStep('review');
      return;
    }

    // Real API call
    const { data, error } = await processDocument(
      uploadedFiles[0].file,
      docType,
      (s, pct) => { setProcessingStep(s); setProcessingProgress(pct); },
    );

    if (error || !data) {
      setUploadError(error ?? 'Processing failed. Please try again.');
      setStep('configure');
      return;
    }

    const ext = data.extraction;
    setApiResult(data);
    setReviewDate(ext.document_date ?? docDate);
    setReviewHospital(ext.hospital ?? hospital);
    setReviewDoctor(ext.doctor ?? doctor);
    setDocType(ext.document_type ?? docType);
    setStep('review');
  };

  // ─── Approve & save ───────────────────────────────────────────────────────────
  const handleApproveAndSave = async () => {
    if (!uploadedFiles[0] || !apiResult) return;
    setStep('processing');
    setProcessingStep('Saving approved document to your records…');
    setProcessingProgress(50);

    const extractedValues = apiResult.extraction.extracted_values.map(mapExtractedValue);

    const { error } = await addDocument({
      file: uploadedFiles[0].file,
      documentType: apiResult.extraction.document_type ?? docType,
      documentDate: reviewDate || new Date().toISOString().split('T')[0],
      hospital: reviewHospital || undefined,
      doctor: reviewDoctor || undefined,
      summary: apiResult.extraction.summary,
      summaryBulletPoints: apiResult.extraction.summary_bullet_points,
      extractedValues,
      rawExtractedValues: apiResult.extraction.extracted_values,
      tags: apiResult.extraction.tags,
      activityLog: apiResult.activity_log,
      existingDocumentId: isApiConfigured ? apiResult.document_id : undefined,
      storagePath: apiResult.storage_path ?? undefined,
    });

    if (error) {
      setUploadError(error);
      setStep('review');
    } else {
      setProcessingProgress(100);
      setStep('done');
    }
  };

  const handleReset = () => {
    setUploadedFiles([]);
    setStep('select');
    setDocDate(''); setHospital(''); setDoctor('');
    setApiResult(null);
    setProcessingProgress(0);
    setUploadError(null);
    setReviewDate(''); setReviewHospital(''); setReviewDoctor('');
  };

  const STEPS: UploadStep[] = ['select', 'configure', 'processing', 'review', 'done'];
  const stepIdx = STEPS.indexOf(step);

  return (
    <div className="max-w-2xl mx-auto">
      <PageHeader
        title="Upload Medical Document"
        subtitle="Upload prescriptions, lab reports, discharge summaries and more."
      />

      {/* AI availability notice */}
      {!isApiConfigured && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 mb-5">
          <Info className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-amber-800">AI Processing Not Configured</p>
            <p className="text-xs text-amber-700 mt-0.5">
              File upload and UI workflow are fully functional. To enable real Gemini-powered document
              extraction, start the FastAPI backend and set <code className="bg-amber-100 px-1 rounded">VITE_API_URL</code> in your <code className="bg-amber-100 px-1 rounded">.env</code>. See README for instructions.
            </p>
          </div>
        </div>
      )}

      {/* Step indicators */}
      <div className="flex items-center gap-2 mb-6">
        {STEPS.map((s, i) => (
          <React.Fragment key={s}>
            <div className={clsx(
              'w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0',
              step === s ? 'bg-teal-600 text-white' :
              stepIdx > i ? 'bg-teal-100 text-teal-600' : 'bg-slate-100 text-slate-400'
            )}>
              {i + 1}
            </div>
            {i < STEPS.length - 1 && (
              <div className={clsx('flex-1 h-0.5', i < stepIdx ? 'bg-teal-400' : 'bg-slate-200')} />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* ── STEP 1: Select Files ───────────────────────────────────────────────── */}
      {step === 'select' && (
        <div className="space-y-5">
          <div
            {...getRootProps()}
            className={clsx(
              'border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors',
              isDragActive ? 'border-teal-500 bg-teal-50' : 'border-slate-200 hover:border-teal-400 hover:bg-slate-50'
            )}
          >
            <input {...getInputProps()} />
            <Upload className={clsx('w-10 h-10 mx-auto mb-3', isDragActive ? 'text-teal-500' : 'text-slate-400')} />
            <p className="text-slate-700 font-medium">
              {isDragActive ? 'Drop your files here' : 'Drag & drop files here'}
            </p>
            <p className="text-slate-400 text-sm mt-1">or click to browse</p>
            <p className="text-xs text-slate-400 mt-3">Supports PDF, JPG, PNG • Max 20 MB per file • Up to 5 files</p>
          </div>

          {uploadedFiles.length > 0 && (
            <div className="space-y-2">
              {uploadedFiles.map((uf) => (
                <div key={uf.id} className="flex items-center gap-3 p-3 card">
                  {uf.preview ? (
                    <img src={uf.preview} className="w-10 h-10 object-cover rounded" alt="preview" />
                  ) : (
                    <div className="w-10 h-10 bg-red-50 border border-red-100 rounded-lg flex items-center justify-center">
                      <FileText className="w-5 h-5 text-red-500" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-700 truncate">{uf.file.name}</p>
                    <p className="text-xs text-slate-400">{formatFileSize(uf.file.size)}</p>
                  </div>
                  <button onClick={() => removeFile(uf.id)} className="text-slate-400 hover:text-red-500 p-1">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            onClick={() => setStep('configure')}
            disabled={uploadedFiles.length === 0}
            className="btn-primary w-full justify-center py-2.5"
          >
            Continue
          </button>
        </div>
      )}

      {/* ── STEP 2: Configure ─────────────────────────────────────────────────── */}
      {step === 'configure' && (
        <div className="card p-6 space-y-5">
          <h3 className="font-semibold text-navy-700">Document Details</h3>
          <p className="text-sm text-slate-500 -mt-3">
            Provide details to help the AI process your document accurately.
            All fields are optional — the AI will attempt to extract them automatically.
          </p>

          <div>
            <label className="label">Document Type <span className="text-slate-400 font-normal">(required)</span></label>
            <div className="grid grid-cols-2 gap-2">
              {DOC_TYPES.map((dt) => (
                <button
                  key={dt.value}
                  onClick={() => setDocType(dt.value)}
                  className={clsx(
                    'text-left p-3 rounded-lg border text-sm transition-colors',
                    docType === dt.value
                      ? 'border-teal-500 bg-teal-50 text-teal-700'
                      : 'border-slate-200 hover:border-slate-300 text-slate-700'
                  )}
                >
                  <p className="font-medium">{dt.label}</p>
                  <p className={clsx('text-xs mt-0.5', docType === dt.value ? 'text-teal-600' : 'text-slate-400')}>
                    {dt.description}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label">Document Date <span className="text-slate-400 font-normal">(optional)</span></label>
            <input type="date" className="input" value={docDate} onChange={e => setDocDate(e.target.value)} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Hospital / Provider <span className="text-slate-400 font-normal">(optional)</span></label>
              <input type="text" className="input" placeholder="Apollo Hospitals" value={hospital} onChange={e => setHospital(e.target.value)} />
            </div>
            <div>
              <label className="label">Doctor Name <span className="text-slate-400 font-normal">(optional)</span></label>
              <input type="text" className="input" placeholder="Dr. R. Nair" value={doctor} onChange={e => setDoctor(e.target.value)} />
            </div>
          </div>

          {uploadError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <p>{uploadError}</p>
            </div>
          )}

          <div className="flex gap-3">
            <button onClick={() => setStep('select')} className="btn-secondary flex-1 justify-center">Back</button>
            <button onClick={handleProcess} className="btn-primary flex-1 justify-center">
              <Upload className="w-4 h-4" /> Process Document
            </button>
          </div>
        </div>
      )}

      {/* ── STEP 3: Processing ────────────────────────────────────────────────── */}
      {step === 'processing' && (
        <div className="card p-10 text-center">
          <div className="w-16 h-16 bg-teal-50 rounded-full flex items-center justify-center mx-auto mb-4">
            <Loader2 className="w-8 h-8 text-teal-600 animate-spin" />
          </div>
          <h3 className="font-semibold text-navy-700 mb-2">AI Agent Processing…</h3>
          <p className="text-sm text-slate-500 mb-6">{processingStep || 'Initialising…'}</p>
          <div className="w-full bg-slate-100 rounded-full h-2 mb-2">
            <div
              className="bg-teal-500 h-2 rounded-full transition-all duration-500"
              style={{ width: `${processingProgress}%` }}
            />
          </div>
          <p className="text-xs text-slate-400">{processingProgress}% complete</p>

          <div className="mt-6 text-left space-y-1.5">
            {[
              ['Document Understanding Agent', 20],
              ['Text & OCR Extraction',         45],
              ['Structured Data Extraction',    70],
              ['Verification Agent',            90],
            ].map(([agent, threshold]) => (
              <div key={agent as string} className={clsx(
                'flex items-center gap-2 text-xs p-2 rounded-lg',
                processingProgress >= (threshold as number) ? 'text-teal-700 bg-teal-50' : 'text-slate-400'
              )}>
                <div className={clsx(
                  'w-1.5 h-1.5 rounded-full',
                  processingProgress > (threshold as number) ? 'bg-teal-500' :
                  processingProgress >= (threshold as number) ? 'bg-teal-400 animate-pulse' : 'bg-slate-300'
                )} />
                {agent}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── STEP 4: Review ───────────────────────────────────────────────────── */}
      {step === 'review' && apiResult && (
        <div className="space-y-5">
          <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-teal-800">Agent Workflow Complete</p>
              <p className="text-xs text-teal-700 mt-0.5">
                Review the AI-extracted information below. You may correct any fields before saving.
              </p>
            </div>
          </div>

          {/* Verification flags */}
          {apiResult.verification && (apiResult.verification.flags.length > 0 || apiResult.verification.conflict_warnings.length > 0 || apiResult.verification.duplicate_risk) && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                <p className="text-sm font-semibold text-amber-800">Verification Agent Findings</p>
              </div>
              {apiResult.verification.duplicate_risk && (
                <p className="text-xs text-amber-700 bg-amber-100 rounded px-2 py-1">
                  ⚠️ A document of this type from the same date may already exist in your records.
                </p>
              )}
              {apiResult.verification.conflict_warnings.map((w, i) => (
                <p key={i} className="text-xs text-amber-700">• {w}</p>
              ))}
              {apiResult.verification.flags.slice(0, 3).map((f, i) => (
                <p key={i} className="text-xs text-amber-600">• {f}</p>
              ))}
            </div>
          )}

          {/* Agent activity log */}
          {apiResult.activity_log && apiResult.activity_log.length > 0 && (
            <div className="card p-4">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Agent Activity Log</p>
              <div className="space-y-1.5">
                {apiResult.activity_log.map((entry, i) => (
                  <div key={entry.id ?? i} className="flex items-start gap-2 text-xs">
                    <div className={clsx(
                      'w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0',
                      entry.status === 'completed' ? 'bg-teal-500' :
                      entry.status === 'failed' ? 'bg-red-500' : 'bg-amber-400'
                    )} />
                    <div>
                      <span className="font-medium text-slate-700">{entry.agentName}</span>
                      <span className="text-slate-500 mx-1">—</span>
                      <span className="text-slate-600">{entry.action}</span>
                      {entry.details && <span className="text-slate-400 ml-1">({entry.details})</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Confidence + OCR notice */}
          {isApiConfigured && (
            <div className="flex items-center gap-4 text-xs text-slate-500">
              <span className="flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-teal-500" />
                Overall confidence: <strong className="text-slate-700">{Math.round(apiResult.extraction.overall_confidence * 100)}%</strong>
              </span>
              {apiResult.extraction.ocr_was_used && (
                <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded">
                  OCR was used
                </span>
              )}
            </div>
          )}

          {/* Editable metadata */}
          <div className="card p-5 space-y-4">
            <h3 className="font-semibold text-navy-700">Document Details</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label text-xs">Document Type</label>
                <div className="input bg-slate-50 text-slate-600 text-sm">{getDocumentTypeLabel(apiResult.extraction.document_type ?? docType)}</div>
              </div>
              <div>
                <label className="label text-xs">File</label>
                <div className="input bg-slate-50 text-slate-600 text-sm truncate">{apiResult.file_name}</div>
              </div>
              <div>
                <label className="label text-xs">Date <span className="text-slate-400">(editable)</span></label>
                <input type="date" className="input text-sm" value={reviewDate} onChange={e => setReviewDate(e.target.value)} />
              </div>
              <div>
                <label className="label text-xs">File Size</label>
                <div className="input bg-slate-50 text-slate-600 text-sm">{formatFileSize(apiResult.file_size)}</div>
              </div>
              <div>
                <label className="label text-xs">Hospital / Provider <span className="text-slate-400">(editable)</span></label>
                <input type="text" className="input text-sm" placeholder="—" value={reviewHospital} onChange={e => setReviewHospital(e.target.value)} />
              </div>
              <div>
                <label className="label text-xs">Doctor <span className="text-slate-400">(editable)</span></label>
                <input type="text" className="input text-sm" placeholder="—" value={reviewDoctor} onChange={e => setReviewDoctor(e.target.value)} />
              </div>
            </div>

            {/* Tags */}
            {apiResult.extraction.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {apiResult.extraction.tags.map(tag => (
                  <span key={tag} className="px-2 py-0.5 bg-teal-50 text-teal-700 border border-teal-200 rounded-full text-xs">{tag}</span>
                ))}
              </div>
            )}
          </div>

          {/* AI Summary */}
          <div className="card p-5 space-y-3">
            <h3 className="font-semibold text-navy-700">AI Summary</h3>
            <div className="bg-teal-50 border border-teal-100 rounded-lg p-3">
              <p className="text-sm text-slate-700 leading-relaxed">{apiResult.extraction.summary}</p>
              <p className="text-xs text-teal-600 mt-2 italic">AI-generated • Review for accuracy before saving</p>
            </div>
            {apiResult.extraction.summary_bullet_points.length > 0 && (
              <ul className="space-y-1">
                {apiResult.extraction.summary_bullet_points.map((pt, i) => (
                  <li key={i} className="text-sm text-slate-600 flex items-start gap-2">
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-teal-400 flex-shrink-0" />
                    {pt}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Extracted Values */}
          <div className="card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-navy-700">Extracted Values</h3>
              <span className="text-xs text-slate-400">{apiResult.extraction.extracted_values.length} value{apiResult.extraction.extracted_values.length !== 1 ? 's' : ''}</span>
            </div>
            <ExtractedValuesTable values={apiResult.extraction.extracted_values} />
          </div>

          {/* Uncertain / Missing fields */}
          {(apiResult.extraction.uncertain_fields.length > 0 || apiResult.extraction.missing_fields.length > 0) && (
            <div className="card p-5 space-y-3">
              {apiResult.extraction.uncertain_fields.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <AlertTriangle className="w-4 h-4 text-amber-500" />
                    <p className="text-sm font-semibold text-amber-700">Uncertain Fields</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {apiResult.extraction.uncertain_fields.map(f => (
                      <span key={f} className="px-2 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded text-xs">{f}</span>
                    ))}
                  </div>
                </div>
              )}
              {apiResult.extraction.missing_fields.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Info className="w-4 h-4 text-slate-400" />
                    <p className="text-sm font-semibold text-slate-500">Missing Fields</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {apiResult.extraction.missing_fields.map(f => (
                      <span key={f} className="px-2 py-0.5 bg-slate-50 text-slate-500 border border-slate-200 rounded text-xs">{f}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Demo mode notice */}
          {!isApiConfigured && (
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-700">
              <strong>Demo mode:</strong> AI extraction is not active. Connect the backend API for real Gemini-powered document understanding.
              {!isSupabaseConfigured && ' The file will only be saved locally (not to any database).'}
            </div>
          )}

          {uploadError && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-2 text-sm text-red-700">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">Save failed</p>
                <p className="mt-0.5">{uploadError}</p>
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <button onClick={() => setStep('configure')} className="btn-secondary flex-1 justify-center">
              Reject &amp; Re-process
            </button>
            <button onClick={handleApproveAndSave} className="btn-primary flex-1 justify-center">
              <CheckCircle2 className="w-4 h-4" /> Approve &amp; Save
            </button>
          </div>
        </div>
      )}

      {/* ── STEP 5: Done ─────────────────────────────────────────────────────── */}
      {step === 'done' && (
        <div className="card p-10 text-center">
          <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8 text-green-500" />
          </div>
          <h3 className="font-semibold text-navy-700 mb-2">Document Saved</h3>
          <p className="text-sm text-slate-500 mb-6">
            Your document has been approved and added to your medical records.
          </p>
          <div className="flex gap-3 justify-center">
            <button onClick={handleReset} className="btn-secondary">Upload Another</button>
            <a href="/records" className="btn-primary">View Records</a>
          </div>
        </div>
      )}
    </div>
  );
}
