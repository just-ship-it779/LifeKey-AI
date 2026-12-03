import React, { useState } from 'react';
import { Stethoscope, FileText, CheckSquare, Square, Download, Sparkles, AlertTriangle, Info, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { useApp } from '../context/AppContext';
import { PageHeader, DemoBanner } from '../components/ui';
import { formatDate } from '../utils/helpers';
import { generateDoctorVisit, type DoctorVisitResponse } from '../lib/apiService';

export default function DoctorVisitPage() {
  const { profile, documents, isApiConfigured } = useApp();
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [aiResult, setAiResult] = useState<DoctorVisitResponse | null>(null);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [includeAllergies, setIncludeAllergies] = useState(true);
  const [includeMedications, setIncludeMedications] = useState(true);
  const [includeConditions, setIncludeConditions] = useState(true);
  const [doctorName, setDoctorName] = useState('');
  const [visitReason, setVisitReason] = useState('');

  const toggleDoc = (id: string) => {
    setSelectedDocIds(prev =>
      prev.includes(id) ? prev.filter(d => d !== id) : [...prev, id]
    );
  };

  const selectedDocs = documents.filter(d => selectedDocIds.includes(d.id));

  const handleGenerate = async () => {
    setGenerating(true);
    setGenerateError(null);

    if (isApiConfigured) {
      const { data, error } = await generateDoctorVisit(selectedDocIds, {
        name: profile.name,
        date_of_birth: profile.dateOfBirth,
        blood_group: profile.bloodGroup,
        allergies: profile.allergies,
        medications: profile.medications,
        conditions: profile.conditions,
      });
      if (error || !data) {
        setGenerateError(error ?? 'Generation failed');
      } else {
        setAiResult(data);
      }
    } else {
      // Demo fallback
      await new Promise(r => setTimeout(r, 2000));
    }

    setGenerating(false);
    setGenerated(true);
  };

  const handlePrint = () => {
    window.print();
  };

  // Use AI-generated questions if available, else derive from profile
  const suggestedQuestions = aiResult?.suggested_questions ?? [
    profile.conditions.some(c => c.name.includes('Diabetes'))
      ? 'Should my Metformin dose be adjusted given the HbA1c remains above 7%?'
      : null,
    profile.conditions.some(c => c.name.includes('Dys'))
      ? 'When should I repeat my lipid profile? Is my LDL level a concern?'
      : null,
    profile.conditions.some(c => c.name.includes('Vitamin'))
      ? 'Has my Vitamin D level improved with supplementation?'
      : null,
    'Are there any interactions between my current medications?',
    'What lifestyle changes would have the most impact on my health?',
    'What tests do you recommend in my next health check?',
  ].filter(Boolean) as string[];

  return (
    <div>
      <DemoBanner />
      <PageHeader
        title="Doctor Visit Preparation"
        subtitle="Generate a structured summary to bring to your next appointment."
      />

      {!isApiConfigured && !generated && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 mb-5">
          <Info className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-amber-800">
            <strong>Demo Mode:</strong> The summary will be generated from your demo profile data.
            Connect the AI backend for a Gemini-powered summary with AI-generated clinical insights and questions.
          </p>
        </div>
      )}
      {generateError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-center gap-2 text-sm text-red-700 mb-4">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>Generation error: {generateError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Configuration Panel */}
        <div className="lg:col-span-1 space-y-5">
          {/* Visit details */}
          <div className="card p-4">
            <h3 className="text-sm font-semibold text-navy-700 mb-3">Visit Details</h3>
            <div className="space-y-3">
              <div>
                <label className="label text-xs">Doctor's Name <span className="text-slate-400">(optional)</span></label>
                <input className="input text-sm" placeholder="Dr. R. Nair" value={doctorName} onChange={e => setDoctorName(e.target.value)} />
              </div>
              <div>
                <label className="label text-xs">Reason for Visit <span className="text-slate-400">(optional)</span></label>
                <input className="input text-sm" placeholder="e.g., Diabetes follow-up" value={visitReason} onChange={e => setVisitReason(e.target.value)} />
              </div>
            </div>
          </div>

          {/* Include sections */}
          <div className="card p-4">
            <h3 className="text-sm font-semibold text-navy-700 mb-3">Include in Summary</h3>
            <div className="space-y-2">
              {[
                { label: `Allergies (${profile.allergies.length})`, checked: includeAllergies, onChange: setIncludeAllergies },
                { label: `Current Medications (${profile.medications.length})`, checked: includeMedications, onChange: setIncludeMedications },
                { label: `Medical Conditions (${profile.conditions.length})`, checked: includeConditions, onChange: setIncludeConditions },
              ].map(({ label, checked, onChange }) => (
                <button key={label} onClick={() => onChange(!checked)} className="flex items-center gap-2 text-sm text-slate-700 w-full text-left hover:text-teal-700">
                  {checked ? <CheckSquare className="w-4 h-4 text-teal-600" /> : <Square className="w-4 h-4 text-slate-400" />}
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Select documents */}
          <div className="card p-4">
            <h3 className="text-sm font-semibold text-navy-700 mb-3">Select Records to Include</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {documents.map((doc) => (
                <button
                  key={doc.id}
                  onClick={() => toggleDoc(doc.id)}
                  className={clsx(
                    'flex items-center gap-2 w-full text-left p-2 rounded-lg border text-xs transition-colors',
                    selectedDocIds.includes(doc.id)
                      ? 'border-teal-300 bg-teal-50 text-teal-800'
                      : 'border-slate-200 hover:border-slate-300 text-slate-700'
                  )}
                >
                  {selectedDocIds.includes(doc.id)
                    ? <CheckSquare className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
                    : <Square className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />}
                  <div className="flex-1 min-w-0">
                    <p className="truncate font-medium">{doc.fileName}</p>
                    <p className="text-slate-400">{formatDate(doc.documentDate)}</p>
                  </div>
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400 mt-2">{selectedDocIds.length} selected</p>
          </div>

          <button
            onClick={handleGenerate}
            disabled={generating}
            className="btn-primary w-full justify-center py-2.5"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generating Summary…
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generate Summary
              </>
            )}
          </button>
        </div>

        {/* Summary Preview */}
        <div className="lg:col-span-2">
          {!generated && !generating && (
            <div className="card flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 bg-teal-50 rounded-full flex items-center justify-center mb-4">
                <Stethoscope className="w-8 h-8 text-teal-500" />
              </div>
              <h3 className="text-base font-semibold text-navy-700 mb-2">Ready to Generate</h3>
              <p className="text-sm text-slate-500 max-w-xs">
                Select your records and click "Generate Summary" to create a structured visit preparation document.
              </p>
            </div>
          )}

          {generating && (
            <div className="card flex flex-col items-center justify-center py-20 text-center">
              <Loader2 className="w-10 h-10 text-teal-500 animate-spin mb-4" />
              <p className="text-sm font-medium text-navy-700">Doctor Visit Preparation Agent is working…</p>
              <p className="text-xs text-slate-500 mt-1">Retrieving relevant history and generating summary</p>
            </div>
          )}

          {generated && (
            <div className="card overflow-hidden" id="visit-summary">
              {/* Header */}
              <div className="bg-navy-700 p-5 text-white">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg font-bold">Doctor Visit Summary</h2>
                    <p className="text-navy-200 text-sm mt-0.5">Generated {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
                  </div>
                  <button onClick={handlePrint} className="btn-secondary text-navy-700 bg-white hover:bg-slate-100 text-sm">
                    <Download className="w-4 h-4" /> Export PDF
                  </button>
                </div>
                {doctorName && <p className="text-teal-300 text-sm mt-1">For: {doctorName}</p>}
                {visitReason && <p className="text-teal-300 text-sm">Reason: {visitReason}</p>}
              </div>

              <div className="p-5 space-y-5">
                {/* AI Notice */}
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2 text-xs text-amber-800">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span>
                    <strong>AI-Generated Summary — Review Before Sharing.</strong>{' '}
                    {aiResult?.ai_generated_disclaimer ?? 'This document is based on your uploaded records and profile. Always review for accuracy. LifeKey AI does not diagnose or recommend treatment changes.'}
                  </span>
                </div>

                {/* AI Narrative Summary */}
                {aiResult?.summary_text && (
                  <section>
                    <h3 className="text-sm font-bold text-navy-700 uppercase tracking-wide mb-3 border-b border-slate-200 pb-1">
                      AI Clinical Summary
                    </h3>
                    <div className="bg-teal-50 border border-teal-100 rounded-lg p-3 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                      {aiResult.summary_text}
                    </div>
                    {aiResult.key_findings.length > 0 && (
                      <ul className="mt-3 space-y-1">
                        {aiResult.key_findings.map((f, i) => (
                          <li key={i} className="text-sm text-slate-700 flex items-start gap-2">
                            <span className="mt-1 w-1.5 h-1.5 rounded-full bg-teal-500 flex-shrink-0" />
                            {f}
                          </li>
                        ))}
                      </ul>
                    )}
                    {aiResult.critical_values.length > 0 && (
                      <div className="mt-3">
                        <p className="text-xs font-semibold text-red-600 mb-1">⚠️ Critical / Abnormal Values:</p>
                        {aiResult.critical_values.map((v, i) => (
                          <div key={i} className="text-xs bg-red-50 border border-red-200 rounded px-2 py-1 mb-1">
                            <span className="font-semibold">{v.name}: {v.value}</span>
                            {v.note && <span className="text-red-600 ml-1">— {v.note}</span>}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Patient Info */}
                <section>
                  <h3 className="text-sm font-bold text-navy-700 uppercase tracking-wide mb-3 border-b border-slate-200 pb-1">Patient Information</h3>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    {[
                      ['Name', profile.name],
                      ['Blood Group', profile.bloodGroup ?? 'Not provided'],
                      ['Date of Birth', profile.dateOfBirth ? formatDate(profile.dateOfBirth) : 'Not provided'],
                      ['Phone', profile.phone ?? 'Not provided'],
                    ].map(([k, v]) => (
                      <div key={k} className="bg-slate-50 rounded p-2.5">
                        <p className="text-xs text-slate-400">{k}</p>
                        <p className="font-medium text-slate-700">{v}</p>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Allergies */}
                {includeAllergies && (
                  <section>
                    <h3 className="text-sm font-bold text-navy-700 uppercase tracking-wide mb-3 border-b border-slate-200 pb-1">
                      ⚠️ Known Allergies
                    </h3>
                    {profile.allergies.length === 0 ? (
                      <p className="text-sm text-slate-500">No allergies recorded.</p>
                    ) : (
                      <div className="space-y-2">
                        {profile.allergies.map((a) => (
                          <div key={a.id} className={clsx(
                            'flex items-center gap-3 p-2.5 rounded-lg border',
                            a.severity === 'severe' ? 'bg-red-50 border-red-200' :
                            a.severity === 'moderate' ? 'bg-amber-50 border-amber-200' :
                            'bg-slate-50 border-slate-200'
                          )}>
                            <span className={clsx(
                              'badge flex-shrink-0',
                              a.severity === 'severe' ? 'badge-red' :
                              a.severity === 'moderate' ? 'badge-amber' : 'badge-slate'
                            )}>
                              {a.severity}
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-slate-800">{a.name}</p>
                              {a.notes && <p className="text-xs text-slate-500">{a.notes}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* Medications */}
                {includeMedications && (
                  <section>
                    <h3 className="text-sm font-bold text-navy-700 uppercase tracking-wide mb-3 border-b border-slate-200 pb-1">
                      Current Medications
                    </h3>
                    {profile.medications.length === 0 ? (
                      <p className="text-sm text-slate-500">No medications recorded.</p>
                    ) : (
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-xs text-slate-400 border-b border-slate-200">
                            <th className="text-left pb-1">Medication</th>
                            <th className="text-left pb-1">Dosage</th>
                            <th className="text-left pb-1">Frequency</th>
                            <th className="text-left pb-1">Prescribed By</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {profile.medications.map((m) => (
                            <tr key={m.id} className="text-slate-700">
                              <td className="py-1.5 font-medium">{m.name}</td>
                              <td className="py-1.5">{m.dosage}</td>
                              <td className="py-1.5">{m.frequency}</td>
                              <td className="py-1.5 text-slate-500">{m.prescribedBy ?? '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </section>
                )}

                {/* Conditions */}
                {includeConditions && profile.conditions.length > 0 && (
                  <section>
                    <h3 className="text-sm font-bold text-navy-700 uppercase tracking-wide mb-3 border-b border-slate-200 pb-1">
                      Medical Conditions
                    </h3>
                    <div className="space-y-1.5">
                      {profile.conditions.map((c) => (
                        <div key={c.id} className="flex items-center justify-between text-sm p-2 bg-slate-50 rounded-lg">
                          <span className="font-medium text-slate-800">{c.name}</span>
                          <div className="flex items-center gap-2">
                            {c.diagnosedDate && <span className="text-xs text-slate-400">Since {formatDate(c.diagnosedDate)}</span>}
                            <span className={clsx(
                              'badge text-xs',
                              c.status === 'active' ? 'badge-red' :
                              c.status === 'monitoring' ? 'badge-amber' : 'badge-green'
                            )}>
                              {c.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Selected Documents */}
                {selectedDocs.length > 0 && (
                  <section>
                    <h3 className="text-sm font-bold text-navy-700 uppercase tracking-wide mb-3 border-b border-slate-200 pb-1">
                      Attached Reports
                    </h3>
                    <div className="space-y-2">
                      {selectedDocs.map((doc) => (
                        <div key={doc.id} className="flex items-center gap-2 p-2.5 bg-slate-50 rounded-lg">
                          <FileText className="w-4 h-4 text-slate-400" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-700 truncate">{doc.fileName}</p>
                            <p className="text-xs text-slate-400">{formatDate(doc.documentDate)}{doc.hospital ? ` • ${doc.hospital}` : ''}</p>
                          </div>
                          {doc.extractedValues && doc.extractedValues.filter(v => v.status !== 'normal').length > 0 && (
                            <div className="flex gap-1 flex-wrap justify-end">
                              {doc.extractedValues.filter(v => v.status !== 'normal').slice(0, 2).map(v => (
                                <span key={v.name} className="text-xs badge badge-amber">{v.name}: {v.value} {v.unit}</span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Suggested Questions */}
                <section>
                  <h3 className="text-sm font-bold text-navy-700 uppercase tracking-wide mb-3 border-b border-slate-200 pb-1">
                    Suggested Questions for Your Doctor
                  </h3>
                  <div className="space-y-1.5">
                    {suggestedQuestions.map((q, i) => (
                      <div key={i} className="flex items-start gap-2 text-sm text-slate-700 p-2 bg-slate-50 rounded-lg">
                        <span className="text-teal-500 font-bold flex-shrink-0">{i + 1}.</span>
                        {q}
                      </div>
                    ))}
                  </div>
                </section>

                <p className="text-xs text-slate-400 text-center pt-2 border-t border-slate-200">
                  Generated by LifeKey AI • {new Date().toLocaleString('en-IN')} • For informational use only
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
