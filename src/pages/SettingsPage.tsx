import React, { useState } from 'react';
import { Settings, Shield, Bell, Database, Info, ChevronRight, Heart } from 'lucide-react';
import clsx from 'clsx';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui';

export default function SettingsPage() {
  const { logout, isSupabaseConfigured, isApiConfigured, apiHealth } = useApp();
  const [notifications, setNotifications] = useState(true);
  const [aiInsights, setAiInsights] = useState(true);
  const [dataRetention, setDataRetention] = useState('forever');

  const Toggle = ({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) => (
    <button
      onClick={() => onChange(!checked)}
      className={clsx(
        'relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200',
        checked ? 'bg-teal-600' : 'bg-slate-200'
      )}
    >
      <span className={clsx(
        'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out',
        checked ? 'translate-x-4' : 'translate-x-0'
      )} />
    </button>
  );

  return (
    <div>
      <PageHeader title="Settings" subtitle="Manage your account preferences and application settings." />

      <div className="max-w-2xl space-y-5">
        {/* Account */}
        <div className="card p-5">
          <h3 className="font-semibold text-navy-700 mb-4 flex items-center gap-2">
            <Settings className="w-4 h-4 text-teal-600" />
            Account
          </h3>
          <div className="space-y-3">
            {[
              { label: 'Change Password', desc: 'Update your account password' },
              { label: 'Two-Factor Authentication', desc: 'Add an extra layer of security' },
              { label: 'Download My Data', desc: 'Export all your medical records and data' },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between p-3 rounded-lg hover:bg-slate-50 cursor-pointer">
                <div>
                  <p className="text-sm font-medium text-slate-800">{item.label}</p>
                  <p className="text-xs text-slate-500">{item.desc}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            ))}
          </div>
        </div>

        {/* Notifications */}
        <div className="card p-5">
          <h3 className="font-semibold text-navy-700 mb-4 flex items-center gap-2">
            <Bell className="w-4 h-4 text-teal-600" />
            Notifications
          </h3>
          <div className="space-y-4">
            {[
              { label: 'Document processing complete', desc: 'Get notified when AI finishes processing', checked: notifications, onChange: setNotifications },
              { label: 'AI health insights', desc: 'Receive proactive insights from your records', checked: aiInsights, onChange: setAiInsights },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-800">{item.label}</p>
                  <p className="text-xs text-slate-500">{item.desc}</p>
                </div>
                <Toggle checked={item.checked} onChange={item.onChange} />
              </div>
            ))}
          </div>
        </div>

        {/* AI & Privacy */}
        <div className="card p-5">
          <h3 className="font-semibold text-navy-700 mb-4 flex items-center gap-2">
            <Shield className="w-4 h-4 text-teal-600" />
            Privacy & AI
          </h3>
          <div className="space-y-4">
            <div>
              <label className="label text-sm">Data Retention</label>
              <select className="input max-w-xs" value={dataRetention} onChange={e => setDataRetention(e.target.value)}>
                <option value="forever">Keep forever</option>
                <option value="2years">2 years</option>
                <option value="1year">1 year</option>
                <option value="6months">6 months</option>
              </select>
              <p className="text-xs text-slate-500 mt-1">Documents older than this period will be automatically deleted.</p>
            </div>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800">
              <p className="font-medium mb-1">How LifeKey AI uses your data:</p>
              <ul className="space-y-0.5 text-blue-700">
                <li>• Documents are processed only to extract and organize your health information</li>
                <li>• Your data is never sold or shared with third parties</li>
                <li>• AI processing uses your documents only to answer your questions</li>
                <li>• You can delete your data at any time</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Backend / API */}
        <div className="card p-5">
          <h3 className="font-semibold text-navy-700 mb-4 flex items-center gap-2">
            <Database className="w-4 h-4 text-teal-600" />
            Backend & API Configuration
          </h3>
          <div className="space-y-3">
            {([
              {
                label: 'Supabase Auth & Database',
                value: isSupabaseConfigured ? 'Connected' : 'Not configured',
                status: isSupabaseConfigured ? 'ok' : 'error',
              },
              {
                label: 'Supabase Storage',
                value: isSupabaseConfigured ? 'Connected' : 'Not configured',
                status: isSupabaseConfigured ? 'ok' : 'error',
              },
              {
                label: 'FastAPI AI Backend',
                value: isApiConfigured ? 'Connected' : 'Not connected',
                status: isApiConfigured ? 'ok' : 'error',
              },
              {
                label: 'Google Gemini API',
                value: apiHealth?.gemini_configured ? 'Configured' : (isApiConfigured ? 'Not configured' : 'Unknown'),
                status: apiHealth?.gemini_configured ? 'ok' : (isApiConfigured ? 'error' : 'warn'),
              },
              {
                label: 'LangGraph Agents',
                value: (apiHealth as { langgraph_configured?: boolean } | null)?.langgraph_configured
                  ? 'Active'
                  : (isApiConfigured ? 'Not installed' : 'Unknown'),
                status: (apiHealth as { langgraph_configured?: boolean } | null)?.langgraph_configured
                  ? 'ok'
                  : 'warn',
              },
            ] as Array<{ label: string; value: string; status: string }>).map((item) => (
              <div key={item.label} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                <p className="text-sm text-slate-700">{item.label}</p>
                <span className={clsx(
                  'text-xs font-medium badge',
                  item.status === 'ok' ? 'badge-green' :
                  item.status === 'error' ? 'badge-red' : 'badge-amber'
                )}>
                  {item.value}
                </span>
              </div>
            ))}
            <div className="bg-teal-50 border border-teal-100 rounded-lg p-3 text-xs text-teal-700">
              Configure environment variables in <code className="font-mono bg-teal-100 px-1 rounded">.env</code> (frontend)
              and <code className="font-mono bg-teal-100 px-1 rounded">backend/.env</code> (backend).
              See <code className="font-mono bg-teal-100 px-1 rounded">SETUP.txt</code> for full setup instructions.
            </div>
          </div>
        </div>

        {/* About */}
        <div className="card p-5">
          <h3 className="font-semibold text-navy-700 mb-4 flex items-center gap-2">
            <Info className="w-4 h-4 text-teal-600" />
            About LifeKey AI
          </h3>
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-teal-600 rounded-xl flex items-center justify-center">
              <Heart className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="font-semibold text-navy-700">LifeKey AI</p>
              <p className="text-xs text-slate-500">Your Medical History. Understood, Organized and Ready When Needed.</p>
            </div>
          </div>
          <div className="text-xs text-slate-500 space-y-1">
            <p>Version: 4.0.0 (Phase 4 — Full Stack + Agentic AI)</p>
            <p>Built for: AI for Social Impact Hackathon</p>
            <p>Tech: React + TypeScript + Tailwind + FastAPI + Gemini + LangGraph</p>
          </div>
          <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
            <p className="text-xs text-amber-800 font-medium">Medical Disclaimer</p>
            <p className="text-xs text-amber-700 mt-0.5">
              LifeKey AI is a personal health record organizer. It does not provide medical diagnoses, 
              treatment recommendations, or clinical advice. Always consult a qualified healthcare professional 
              for medical decisions.
            </p>
          </div>
        </div>

        {/* Danger zone */}
        <div className="card p-5 border-red-200">
          <h3 className="font-semibold text-red-700 mb-3">Danger Zone</h3>
          <div className="flex items-center justify-between p-3 border border-red-200 rounded-lg">
            <div>
              <p className="text-sm font-medium text-slate-800">Delete Account</p>
              <p className="text-xs text-slate-500">Permanently delete your account and all medical records. This cannot be undone.</p>
            </div>
            <button className="btn-secondary text-red-600 border-red-200 hover:bg-red-50 text-sm">
              Delete Account
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
