import React, { useState } from 'react';
import { Shield, QrCode, CheckSquare, Square, AlertTriangle, Eye, EyeOff, RefreshCw, Info } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import clsx from 'clsx';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui';

const FIELD_OPTIONS = [
  { key: 'name', label: 'Full Name', description: 'Your name visible to emergency responders' },
  { key: 'bloodGroup', label: 'Blood Group', description: 'Critical for emergency transfusions' },
  { key: 'allergies', label: 'Recorded Allergies', description: 'Especially drug allergies — high importance' },
  { key: 'medications', label: 'Current Medications', description: 'Active prescriptions' },
  { key: 'emergencyContact', label: 'Emergency Contact', description: 'Person to notify in an emergency' },
  { key: 'conditions', label: 'Medical Conditions', description: 'User-confirmed diagnosed conditions' },
];

export default function EmergencyPage() {
  const { profile, updateProfile } = useApp();
  const [showQR, setShowQR] = useState(false);

  const toggleField = (key: string) => {
    const current = profile.emergencyApprovedFields;
    const updated = current.includes(key)
      ? current.filter(f => f !== key)
      : [...current, key];
    updateProfile({ emergencyApprovedFields: updated });
  };

  const toggleEnabled = () => {
    updateProfile({ emergencyProfileEnabled: !profile.emergencyProfileEnabled });
    if (!profile.emergencyProfileEnabled) setShowQR(false);
  };

  // Build the emergency data object
  const emergencyData: Record<string, unknown> = { app: 'LifeKey AI' };
  if (profile.emergencyApprovedFields.includes('name')) emergencyData.name = profile.name;
  if (profile.emergencyApprovedFields.includes('bloodGroup')) emergencyData.bloodGroup = profile.bloodGroup;
  if (profile.emergencyApprovedFields.includes('allergies')) emergencyData.allergies = profile.allergies.map(a => `${a.name} (${a.severity})`);
  if (profile.emergencyApprovedFields.includes('medications')) emergencyData.medications = profile.medications.map(m => `${m.name} ${m.dosage}`);
  if (profile.emergencyApprovedFields.includes('emergencyContact') && profile.emergencyContact) {
    emergencyData.emergencyContact = `${profile.emergencyContact.name} (${profile.emergencyContact.relationship}) — ${profile.emergencyContact.phone}`;
  }
  if (profile.emergencyApprovedFields.includes('conditions')) {
    emergencyData.conditions = profile.conditions.filter(c => c.status === 'active').map(c => c.name);
  }

  const qrPayload = JSON.stringify(emergencyData);

  return (
    <div>
      <PageHeader
        title="Emergency Medical Profile"
        subtitle="Control exactly what emergency responders can see via QR code."
      />

      {/* Warning */}
      <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 mb-5">
        <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-red-800">Important Privacy Notice</p>
          <p className="text-sm text-red-700 mt-0.5">
            Only information you explicitly approve will appear in the emergency QR code. 
            Your full medical history is never exposed. You can revoke access at any time by disabling the emergency profile.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Configuration */}
        <div className="lg:col-span-2 space-y-5">
          {/* Enable toggle */}
          <div className="card p-5 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-navy-700">Emergency Profile</h3>
              <p className="text-sm text-slate-500 mt-0.5">
                {profile.emergencyProfileEnabled
                  ? 'Active — QR code will show approved information'
                  : 'Disabled — QR code will not show any information'}
              </p>
            </div>
            <button
              onClick={toggleEnabled}
              className={clsx(
                'relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none',
                profile.emergencyProfileEnabled ? 'bg-teal-600' : 'bg-slate-200'
              )}
            >
              <span
                className={clsx(
                  'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out',
                  profile.emergencyProfileEnabled ? 'translate-x-5' : 'translate-x-0'
                )}
              />
            </button>
          </div>

          {/* Field selection */}
          <div className="card p-5">
            <h3 className="font-semibold text-navy-700 mb-1">Approved Information</h3>
            <p className="text-sm text-slate-500 mb-4">Select what emergency responders may see when they scan your QR code.</p>

            <div className="space-y-3">
              {FIELD_OPTIONS.map((field) => {
                const isChecked = profile.emergencyApprovedFields.includes(field.key);
                const hasData = (() => {
                  if (field.key === 'name') return !!profile.name;
                  if (field.key === 'bloodGroup') return !!profile.bloodGroup;
                  if (field.key === 'allergies') return profile.allergies.length > 0;
                  if (field.key === 'medications') return profile.medications.length > 0;
                  if (field.key === 'emergencyContact') return !!profile.emergencyContact;
                  if (field.key === 'conditions') return profile.conditions.length > 0;
                  return false;
                })();

                return (
                  <div
                    key={field.key}
                    onClick={() => profile.emergencyProfileEnabled && toggleField(field.key)}
                    className={clsx(
                      'flex items-start gap-3 p-3 rounded-xl border transition-colors',
                      !profile.emergencyProfileEnabled && 'opacity-50 cursor-not-allowed',
                      isChecked
                        ? 'border-teal-300 bg-teal-50 cursor-pointer'
                        : 'border-slate-200 hover:border-slate-300 cursor-pointer'
                    )}
                  >
                    <div className="mt-0.5">
                      {isChecked
                        ? <CheckSquare className="w-5 h-5 text-teal-600" />
                        : <Square className="w-5 h-5 text-slate-400" />}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-slate-800">{field.label}</p>
                        {!hasData && (
                          <span className="text-xs text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">
                            Not configured
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{field.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Profile data preview */}
          <div className="card p-5">
            <h3 className="font-semibold text-navy-700 mb-3">What Will Be Visible</h3>
            <div className="space-y-2 text-sm">
              {profile.emergencyApprovedFields.includes('name') && (
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-teal-500 flex-shrink-0" />
                  <span className="text-slate-600"><strong>Name:</strong> {profile.name}</span>
                </div>
              )}
              {profile.emergencyApprovedFields.includes('bloodGroup') && profile.bloodGroup && (
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-teal-500 flex-shrink-0" />
                  <span className="text-slate-600"><strong>Blood Group:</strong> {profile.bloodGroup}</span>
                </div>
              )}
              {profile.emergencyApprovedFields.includes('allergies') && (
                <div className="flex items-start gap-2">
                  <span className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0 mt-1.5" />
                  <span className="text-slate-600">
                    <strong>Allergies:</strong> {profile.allergies.map(a => a.name).join(', ') || 'None recorded'}
                  </span>
                </div>
              )}
              {profile.emergencyApprovedFields.includes('medications') && (
                <div className="flex items-start gap-2">
                  <span className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0 mt-1.5" />
                  <span className="text-slate-600">
                    <strong>Medications:</strong> {profile.medications.map(m => m.name).join(', ') || 'None recorded'}
                  </span>
                </div>
              )}
              {profile.emergencyApprovedFields.includes('emergencyContact') && profile.emergencyContact && (
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-teal-500 flex-shrink-0" />
                  <span className="text-slate-600">
                    <strong>Emergency Contact:</strong> {profile.emergencyContact.name} — {profile.emergencyContact.phone}
                  </span>
                </div>
              )}
              {profile.emergencyApprovedFields.length === 0 && (
                <p className="text-slate-400 italic">No fields approved — QR code will show no personal data.</p>
              )}
            </div>
          </div>
        </div>

        {/* QR Code Panel */}
        <div className="space-y-4">
          <div className="card p-5 text-center">
            <div className="flex items-center gap-2 justify-center mb-4">
              <Shield className="w-5 h-5 text-teal-600" />
              <h3 className="font-semibold text-navy-700">Emergency QR Code</h3>
            </div>

            {!profile.emergencyProfileEnabled ? (
              <div className="py-8">
                <div className="w-14 h-14 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-3">
                  <Shield className="w-7 h-7 text-slate-300" />
                </div>
                <p className="text-sm text-slate-500">Enable the emergency profile to generate a QR code.</p>
              </div>
            ) : (
              <div>
                <div className="bg-white p-4 rounded-xl border border-slate-200 inline-block mb-3">
                  <QRCodeSVG
                    value={qrPayload}
                    size={180}
                    bgColor="#ffffff"
                    fgColor="#1e3a5f"
                    level="M"
                    includeMargin={false}
                  />
                </div>
                <p className="text-xs text-slate-500 mb-4">
                  Scan to view emergency medical information
                </p>
                <div className="space-y-2">
                  <button
                    onClick={() => setShowQR(!showQR)}
                    className="btn-secondary w-full justify-center text-sm"
                  >
                    {showQR ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showQR ? 'Hide Preview' : 'Preview QR Data'}
                  </button>
                </div>

                {showQR && (
                  <div className="mt-3 bg-slate-50 rounded-lg p-3 text-left">
                    <p className="text-xs font-semibold text-slate-500 mb-1">QR Data Preview:</p>
                    <pre className="text-xs text-slate-700 whitespace-pre-wrap break-all">
                      {JSON.stringify(emergencyData, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="card p-4 bg-navy-700 text-white">
            <div className="flex items-start gap-2">
              <Info className="w-4 h-4 text-teal-300 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium mb-1">How This Works</p>
                <ul className="text-xs text-navy-200 space-y-1">
                  <li>• Only approved fields are encoded</li>
                  <li>• Your full history is never exposed</li>
                  <li>• Disable profile to revoke access instantly</li>
                  <li>• No internet required to scan</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
