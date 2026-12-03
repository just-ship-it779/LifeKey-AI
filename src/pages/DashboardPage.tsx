import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileText, Upload, MessageSquare, Clock, AlertCircle,
  ArrowRight, CheckCircle2, Stethoscope,
  Zap, Loader2, Activity, RefreshCw, ChevronDown, ChevronUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatCard, DemoBanner } from '../components/ui';
import { formatDate, getDocumentTypeLabel, getDocumentTypeColor, getVerificationColor, getVerificationLabel, timeAgo } from '../utils/helpers';
import { fetchHealthIndex, type HealthIndexResponse } from '../lib/apiService';
import clsx from 'clsx';

export default function DashboardPage() {
  const { profile, documents, timeline, agentActivity, documentsLoading, isSupabaseConfigured, isApiConfigured, apiHealthChecked, supabaseUser } = useApp();
  const navigate = useNavigate();

  const [healthIndex, setHealthIndex] = useState<HealthIndexResponse | null>(null);
  const [healthIndexLoading, setHealthIndexLoading] = useState(false);
  const [healthIndexExpanded, setHealthIndexExpanded] = useState(false);

  // Is this the demo account (no real Supabase session)?
  const isDemoAccount = !supabaseUser;

  const handleLoadHealthIndex = async () => {
    if (isDemoAccount) {
      // Show a realistic demo Health Index without calling the API
      setHealthIndex({
        overall_score: 68,
        confidence: 'medium',
        confidence_reason: '5 verified blood reports available; some categories lack recent data.',
        categories: [
          { name: 'Blood Tests', score: 65, note: 'HbA1c slightly above target (7.2%). Fasting glucose elevated.', abnormal_values: ['HbA1c: 7.2% (ref: <7.0%)', 'Fasting Glucose: 142 mg/dL (ref: 70–100)'] },
          { name: 'Cardiovascular', score: 72, note: 'LDL borderline elevated at 128 mg/dL. HDL within range.', abnormal_values: ['LDL: 128 mg/dL (ref: <100)'] },
          { name: 'Metabolic', score: 60, note: 'Type 2 Diabetes actively managed. Vitamin D deficiency noted.', abnormal_values: ['Vitamin D: 18.2 ng/mL (ref: 30–100)'] },
          { name: 'Medications & Allergies', score: 80, note: 'Metformin, Atorvastatin and Vitamin D3 prescribed. Severe Penicillin allergy recorded.', abnormal_values: [] },
          { name: 'Records Completeness', score: 75, note: '7 documents uploaded. Most recent report from November 2024.', abnormal_values: [] },
        ],
        positive_findings: [
          'Thyroid function (TSH, T3, T4) all within normal range.',
          'Haemoglobin normal at 13.8 g/dL.',
          'HbA1c showing gradual improvement: 7.8% → 7.3% → 7.2% over 18 months.',
          'Chest X-ray shows no significant abnormality.',
        ],
        areas_to_discuss: [
          'HbA1c remains above the <7.0% target — discuss medication review with doctor.',
          'LDL at 128 mg/dL is above the <100 mg/dL target — lipid management worth reviewing.',
          'Vitamin D deficiency — confirm supplementation response with repeat test.',
        ],
        disclaimer: 'This Health Index is for personal awareness only. It is not a medical assessment. Please consult your healthcare provider for clinical guidance.',
        error: null,
      });
      return;
    }
    setHealthIndexLoading(true);
    const { data } = await fetchHealthIndex();
    setHealthIndexLoading(false);
    if (data) setHealthIndex(data);
  };

  const verifiedDocs = documents.filter(d => d.verificationStatus === 'verified').length;
  const pendingDocs = documents.filter(d => d.verificationStatus === 'pending').length;
  const recentDocs = documents.slice(0, 4);
  const recentActivity = agentActivity.slice(0, 4);
  const timelinePreview = timeline.slice(0, 3);

  const firstName = profile.name.split(' ')[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div>
      <DemoBanner />

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-navy-700">{greeting}, {firstName} 👋</h1>
        <p className="text-slate-500 text-sm mt-1">Here's an overview of your medical records and recent AI activity.</p>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard
          label="Total Documents"
          value={documents.length}
          icon={FileText}
          iconColor="text-teal-600"
          iconBg="bg-teal-50"
        />
        <StatCard
          label="Verified Records"
          value={verifiedDocs}
          icon={CheckCircle2}
          iconColor="text-green-600"
          iconBg="bg-green-50"
        />
        <StatCard
          label="Pending Review"
          value={pendingDocs}
          icon={AlertCircle}
          iconColor="text-amber-600"
          iconBg="bg-amber-50"
        />
        <StatCard
          label="Health Timeline"
          value={`${timeline.length} events`}
          icon={Clock}
          iconColor="text-blue-600"
          iconBg="bg-blue-50"
        />
      </div>

      {/* Health Index Widget */}
      {(isApiConfigured || isDemoAccount) && (
        <div className="card p-5 mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-teal-50 rounded-lg flex items-center justify-center">
                <Activity className="w-4 h-4 text-teal-600" />
              </div>
              <div>
                <h2 className="section-title mb-0">Health Index</h2>
                <p className="text-xs text-slate-500">AI-generated from your verified records</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {healthIndex && (
                <button
                  onClick={() => setHealthIndexExpanded(e => !e)}
                  className="btn-ghost p-1.5 text-xs flex items-center gap-1"
                >
                  {healthIndexExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  {healthIndexExpanded ? 'Less' : 'Details'}
                </button>
              )}
              <button
                onClick={handleLoadHealthIndex}
                disabled={healthIndexLoading}
                className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
              >
                {healthIndexLoading
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : <RefreshCw className="w-3.5 h-3.5" />}
                {healthIndex ? 'Refresh' : 'Generate'}
              </button>
            </div>
          </div>

          {healthIndexLoading && (
            <div className="mt-4 flex items-center gap-2 text-slate-500 text-sm">
              <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
              Analysing your medical records with AI — this takes about 15 seconds…
            </div>
          )}

          {healthIndex && !healthIndexLoading && (
            <div className="mt-4">
              {/* Score bar */}
              <div className="flex items-end gap-4 mb-4">
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-sm text-slate-600">Overall Score</span>
                    <span className={clsx('text-2xl font-bold',
                      healthIndex.overall_score == null ? 'text-slate-400'
                        : healthIndex.overall_score >= 75 ? 'text-green-600'
                        : healthIndex.overall_score >= 50 ? 'text-amber-600'
                        : 'text-red-600'
                    )}>
                      {healthIndex.overall_score != null ? `${healthIndex.overall_score}/100` : '—'}
                    </span>
                  </div>
                  <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={clsx('h-full rounded-full transition-all duration-700',
                        healthIndex.overall_score == null ? 'w-0'
                          : healthIndex.overall_score >= 75 ? 'bg-green-500'
                          : healthIndex.overall_score >= 50 ? 'bg-amber-500'
                          : 'bg-red-500'
                      )}
                      style={{ width: `${healthIndex.overall_score ?? 0}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Confidence: <span className="font-medium capitalize">{healthIndex.confidence}</span>
                    {' · '}{healthIndex.confidence_reason}
                  </p>
                </div>
              </div>

              {/* Category bars */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 mb-4">
                {healthIndex.categories.map(cat => (
                  <div key={cat.name} className="bg-slate-50 rounded-lg p-3">
                    <p className="text-xs text-slate-500 mb-1 font-medium">{cat.name}</p>
                    {cat.score != null ? (
                      <>
                        <p className={clsx('text-lg font-bold',
                          cat.score >= 75 ? 'text-green-600'
                            : cat.score >= 50 ? 'text-amber-600'
                            : 'text-red-600'
                        )}>{cat.score}</p>
                        <div className="h-1.5 bg-slate-200 rounded-full mt-1 overflow-hidden">
                          <div
                            className={clsx('h-full rounded-full',
                              cat.score >= 75 ? 'bg-green-500'
                                : cat.score >= 50 ? 'bg-amber-500'
                                : 'bg-red-500'
                            )}
                            style={{ width: `${cat.score}%` }}
                          />
                        </div>
                      </>
                    ) : (
                      <p className="text-sm text-slate-400">No data</p>
                    )}
                  </div>
                ))}
              </div>

              {/* Expanded details */}
              {healthIndexExpanded && (
                <div className="border-t border-slate-100 pt-4 space-y-4">
                  {healthIndex.positive_findings.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-green-700 mb-1.5">✓ Positive Findings</p>
                      <ul className="space-y-0.5">
                        {healthIndex.positive_findings.map((f, i) => (
                          <li key={i} className="text-xs text-slate-600 flex items-start gap-1.5">
                            <span className="text-green-500 mt-0.5">•</span>{f}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {healthIndex.areas_to_discuss.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-amber-700 mb-1.5">⚑ Areas to Discuss with Your Doctor</p>
                      <ul className="space-y-0.5">
                        {healthIndex.areas_to_discuss.map((a, i) => (
                          <li key={i} className="text-xs text-slate-600 flex items-start gap-1.5">
                            <span className="text-amber-500 mt-0.5">•</span>{a}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {healthIndex.categories.filter(c => c.abnormal_values?.length > 0).map(cat => (
                    <div key={cat.name + '-abnormal'}>
                      <p className="text-xs font-semibold text-red-700 mb-1">{cat.name} — Abnormal Values</p>
                      {cat.abnormal_values.map((v, i) => (
                        <span key={i} className="inline-block bg-red-50 text-red-700 text-xs rounded px-2 py-0.5 mr-1 mb-1">{v}</span>
                      ))}
                    </div>
                  ))}
                  <p className="text-xs text-slate-400 italic border-t border-slate-100 pt-3">{healthIndex.disclaimer}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Documents */}
        <div className="lg:col-span-2 card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="section-title">Recent Documents</h2>
            <Link to="/records" className="text-teal-600 hover:text-teal-700 text-sm flex items-center gap-1">
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="space-y-3">
            {recentDocs.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center gap-3 p-3 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors"
                onClick={() => navigate('/records')}
              >
                <div className="w-9 h-9 bg-slate-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <FileText className="w-4 h-4 text-slate-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{doc.fileName}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className={clsx('badge text-xs', getDocumentTypeColor(doc.documentType))}>
                      {getDocumentTypeLabel(doc.documentType)}
                    </span>
                    <span className="text-xs text-slate-400">{formatDate(doc.documentDate)}</span>
                  </div>
                </div>
                <span className={clsx('badge flex-shrink-0', getVerificationColor(doc.verificationStatus))}>
                  {getVerificationLabel(doc.verificationStatus)}
                </span>
              </div>
            ))}
          </div>
          <button
            onClick={() => navigate('/upload')}
            className="mt-4 w-full btn-primary justify-center"
          >
            <Upload className="w-4 h-4" />
            Upload New Document
          </button>
        </div>

        {/* Right column */}
        <div className="space-y-5">
          {/* Profile snapshot */}
          <div className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="section-title text-base">Profile Overview</h2>
              <Link to="/profile" className="text-teal-600 text-xs hover:underline">Edit</Link>
            </div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-teal-600 rounded-full flex items-center justify-center flex-shrink-0">
                <span className="text-white font-bold text-sm">{profile.avatarInitials}</span>
              </div>
              <div>
                <p className="font-medium text-slate-800 text-sm">{profile.name}</p>
                <p className="text-xs text-slate-500">{profile.email}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="bg-slate-50 rounded-lg p-2">
                <p className="text-slate-400 mb-0.5">Blood Group</p>
                <p className="font-semibold text-navy-700">{profile.bloodGroup ?? 'Not set'}</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-2">
                <p className="text-slate-400 mb-0.5">Allergies</p>
                <p className="font-semibold text-navy-700">{profile.allergies.length} recorded</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-2">
                <p className="text-slate-400 mb-0.5">Medications</p>
                <p className="font-semibold text-navy-700">{profile.medications.length} active</p>
              </div>
              <div className="bg-slate-50 rounded-lg p-2">
                <p className="text-slate-400 mb-0.5">Conditions</p>
                <p className="font-semibold text-navy-700">{profile.conditions.length} tracked</p>
              </div>
            </div>
          </div>

          {/* Timeline preview */}
          <div className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="section-title text-base">Recent History</h2>
              <Link to="/timeline" className="text-teal-600 text-xs hover:underline">Full timeline</Link>
            </div>
            <div className="space-y-3">
              {timelinePreview.map((entry) => (
                <div key={entry.id} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <div className="w-2 h-2 rounded-full bg-teal-500 mt-1 flex-shrink-0" />
                    <div className="w-px flex-1 bg-slate-200 mt-1" />
                  </div>
                  <div className="pb-3 min-w-0">
                    <p className="text-xs font-medium text-slate-700 truncate">{entry.title}</p>
                    <p className="text-xs text-slate-400">{formatDate(entry.date)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Upload Document', icon: Upload, to: '/upload', color: 'bg-teal-50 hover:bg-teal-100 text-teal-700 border-teal-200' },
          { label: 'Ask AI Assistant', icon: MessageSquare, to: '/assistant', color: 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200' },
          { label: 'Doctor Visit Prep', icon: Stethoscope, to: '/doctor-visit', color: 'bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200' },
          { label: 'View Timeline', icon: Clock, to: '/timeline', color: 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200' },
        ].map((action) => (
          <button
            key={action.to}
            onClick={() => navigate(action.to)}
            className={clsx(
              'p-4 rounded-xl border flex flex-col items-center gap-2 text-sm font-medium transition-colors cursor-pointer',
              action.color
            )}
          >
            <action.icon className="w-5 h-5" />
            {action.label}
          </button>
        ))}
      </div>

      {/* AI Activity Log */}
      <div className="mt-6 card p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="section-title flex items-center gap-2">
            <Zap className="w-4 h-4 text-teal-600" />
            Recent AI Activity
          </h2>
        </div>
        <div className="space-y-3">
          {recentActivity.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">No AI activity yet — upload a document to get started.</p>
          ) : recentActivity.map((act) => (
            <div key={act.id} className="flex items-start gap-3 p-3 rounded-lg bg-slate-50">
              <div className={clsx(
                'w-2 h-2 rounded-full mt-1.5 flex-shrink-0',
                act.status === 'completed' ? 'bg-green-500' :
                act.status === 'running' ? 'bg-blue-500 animate-pulse' :
                act.status === 'waiting' ? 'bg-amber-500' : 'bg-red-500'
              )} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-navy-700">{act.agentName}</p>
                <p className="text-xs text-slate-600 mt-0.5">{act.action}</p>
                {act.details && <p className="text-xs text-slate-400 mt-0.5 italic">{act.details}</p>}
              </div>
              <span className="text-xs text-slate-400 flex-shrink-0">{timeAgo(act.timestamp)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Setup notices */}
      {!isSupabaseConfigured && (
        <div className="mt-6 bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <div className="w-8 h-8 bg-amber-100 rounded-lg flex items-center justify-center flex-shrink-0">
            <Zap className="w-4 h-4 text-amber-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-amber-800">Supabase Not Configured — Demo Mode</p>
            <p className="text-xs text-amber-700 mt-0.5">
              Add <code className="font-mono bg-amber-100 px-1 rounded">VITE_SUPABASE_URL</code> and{' '}
              <code className="font-mono bg-amber-100 px-1 rounded">VITE_SUPABASE_ANON_KEY</code> to your{' '}
              <code className="font-mono bg-amber-100 px-1 rounded">.env</code> file, then run the SQL migrations.
              See <strong>README.md</strong> for full setup instructions.
            </p>
          </div>
        </div>
      )}
      {apiHealthChecked && !isApiConfigured && (
        <div className="mt-4 bg-navy-50 border border-navy-200 rounded-xl p-4 flex items-start gap-3">
          <div className="w-8 h-8 bg-navy-100 rounded-lg flex items-center justify-center flex-shrink-0">
            <Zap className="w-4 h-4 text-navy-600" />
          </div>
          <div>
            <p className="text-sm font-medium text-navy-700">AI Processing Not Yet Active</p>
            <p className="text-xs text-navy-500 mt-0.5">
              Connect the FastAPI backend and configure your Gemini API key to enable real AI document extraction,
              intelligent Q&A and agentic workflows. See the README for setup instructions.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
