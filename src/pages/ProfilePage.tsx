import React, { useState } from 'react';
import { Save, Plus, Trash2, AlertCircle, Loader2 } from 'lucide-react';
import clsx from 'clsx';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui';
import type { Allergy, Medication, MedicalCondition } from '../types';
import { generateId } from '../utils/helpers';

export default function ProfilePage() {
  const { profile, updateProfile, profileError } = useApp();
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'personal' | 'allergies' | 'medications' | 'conditions'>('personal');

  // Personal fields local state
  const [name, setName] = useState(profile.name);
  const [email, setEmail] = useState(profile.email);
  const [dob, setDob] = useState(profile.dateOfBirth ?? '');
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [address, setAddress] = useState(profile.address ?? '');
  const [bloodGroup, setBloodGroup] = useState(profile.bloodGroup ?? '');
  const [ecName, setEcName] = useState(profile.emergencyContact?.name ?? '');
  const [ecRelationship, setEcRelationship] = useState(profile.emergencyContact?.relationship ?? '');
  const [ecPhone, setEcPhone] = useState(profile.emergencyContact?.phone ?? '');

  const savePersonal = async () => {
    setSaving(true);
    await updateProfile({
      name,
      email,
      dateOfBirth: dob,
      phone,
      address,
      bloodGroup: bloodGroup || undefined,
      avatarInitials: name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2),
      emergencyContact: ecName ? { name: ecName, relationship: ecRelationship, phone: ecPhone } : undefined,
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  // Allergy management
  const addAllergy = () => {
    const allergy: Allergy = { id: generateId(), name: 'New Allergy', severity: 'mild' };
    updateProfile({ allergies: [...profile.allergies, allergy] });
  };
  const updateAllergy = (id: string, updates: Partial<Allergy>) => {
    updateProfile({ allergies: profile.allergies.map(a => a.id === id ? { ...a, ...updates } : a) });
  };
  const removeAllergy = (id: string) => {
    updateProfile({ allergies: profile.allergies.filter(a => a.id !== id) });
  };

  // Medication management
  const addMedication = () => {
    const med: Medication = { id: generateId(), name: 'New Medication', dosage: '', frequency: 'Once daily' };
    updateProfile({ medications: [...profile.medications, med] });
  };
  const updateMedication = (id: string, updates: Partial<Medication>) => {
    updateProfile({ medications: profile.medications.map(m => m.id === id ? { ...m, ...updates } : m) });
  };
  const removeMedication = (id: string) => {
    updateProfile({ medications: profile.medications.filter(m => m.id !== id) });
  };

  // Condition management
  const addCondition = () => {
    const condition: MedicalCondition = { id: generateId(), name: 'New Condition', status: 'active' };
    updateProfile({ conditions: [...profile.conditions, condition] });
  };
  const updateCondition = (id: string, updates: Partial<MedicalCondition>) => {
    updateProfile({ conditions: profile.conditions.map(c => c.id === id ? { ...c, ...updates } : c) });
  };
  const removeCondition = (id: string) => {
    updateProfile({ conditions: profile.conditions.filter(c => c.id !== id) });
  };

  const tabs = [
    { key: 'personal', label: 'Personal Info' },
    { key: 'allergies', label: `Allergies (${profile.allergies.length})` },
    { key: 'medications', label: `Medications (${profile.medications.length})` },
    { key: 'conditions', label: `Conditions (${profile.conditions.length})` },
  ] as const;

  return (
    <div>
      <PageHeader title="My Profile" subtitle="Manage your personal information, allergies, and medical history." />

      {/* Avatar section */}
      <div className="card p-5 flex items-center gap-4 mb-5">
        <div className="w-16 h-16 bg-teal-600 rounded-full flex items-center justify-center flex-shrink-0">
          <span className="text-white text-xl font-bold">{profile.avatarInitials}</span>
        </div>
        <div>
          <p className="font-bold text-navy-700 text-lg">{profile.name}</p>
          <p className="text-slate-500 text-sm">{profile.email}</p>
          {profile.bloodGroup && (
            <span className="badge badge-red mt-1">{profile.bloodGroup}</span>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-5 bg-slate-100 rounded-xl p-1 overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={clsx(
              'px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors flex-1',
              activeTab === tab.key
                ? 'bg-white text-navy-700 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Personal Info Tab */}
      {activeTab === 'personal' && (
        <div className="card p-6 space-y-5">
          <h3 className="font-semibold text-navy-700">Personal Information</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="label">Full Name</label>
              <input className="input" value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div>
              <label className="label">Email Address</label>
              <input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} />
            </div>
            <div>
              <label className="label">Date of Birth</label>
              <input className="input" type="date" value={dob} onChange={e => setDob(e.target.value)} />
            </div>
            <div>
              <label className="label">Phone Number</label>
              <input className="input" value={phone} onChange={e => setPhone(e.target.value)} />
            </div>
            <div className="md:col-span-2">
              <label className="label">Address</label>
              <input className="input" value={address} onChange={e => setAddress(e.target.value)} />
            </div>
            <div>
              <label className="label">Blood Group <span className="text-xs text-slate-400">(only if confirmed by a doctor)</span></label>
              <select className="input" value={bloodGroup} onChange={e => setBloodGroup(e.target.value)}>
                <option value="">Not provided</option>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-5">
            <h4 className="font-medium text-navy-700 mb-3">Emergency Contact</h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="label">Name</label>
                <input className="input" value={ecName} onChange={e => setEcName(e.target.value)} placeholder="Contact name" />
              </div>
              <div>
                <label className="label">Relationship</label>
                <input className="input" value={ecRelationship} onChange={e => setEcRelationship(e.target.value)} placeholder="e.g., Spouse" />
              </div>
              <div>
                <label className="label">Phone</label>
                <input className="input" value={ecPhone} onChange={e => setEcPhone(e.target.value)} placeholder="+91 98765 43210" />
              </div>
            </div>
          </div>

          {profileError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-700">
              {profileError}
            </div>
          )}
          <button onClick={savePersonal} disabled={saving} className="btn-primary">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Saving…' : saved ? 'Saved!' : 'Save Changes'}
          </button>
        </div>
      )}

      {/* Allergies Tab */}
      {activeTab === 'allergies' && (
        <div className="card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-navy-700">Allergies</h3>
            <button onClick={addAllergy} className="btn-primary text-sm py-1.5">
              <Plus className="w-3.5 h-3.5" /> Add Allergy
            </button>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            Record only confirmed allergies. This information may be shared in your emergency profile and doctor visit summary.
          </div>
          {profile.allergies.length === 0 ? (
            <p className="text-slate-500 text-sm py-4 text-center">No allergies recorded.</p>
          ) : (
            <div className="space-y-3">
              {profile.allergies.map((a) => (
                <div key={a.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="label text-xs">Allergen Name</label>
                      <input className="input text-sm" value={a.name} onChange={e => updateAllergy(a.id, { name: e.target.value })} />
                    </div>
                    <div>
                      <label className="label text-xs">Severity</label>
                      <select className="input text-sm" value={a.severity} onChange={e => updateAllergy(a.id, { severity: e.target.value as Allergy['severity'] })}>
                        <option value="mild">Mild</option>
                        <option value="moderate">Moderate</option>
                        <option value="severe">Severe</option>
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="label text-xs">Notes</label>
                      <input className="input text-sm" placeholder="e.g., causes rash" value={a.notes ?? ''} onChange={e => updateAllergy(a.id, { notes: e.target.value })} />
                    </div>
                  </div>
                  <button onClick={() => removeAllergy(a.id)} className="text-red-500 hover:text-red-700 text-xs flex items-center gap-1">
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Medications Tab */}
      {activeTab === 'medications' && (
        <div className="card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-navy-700">Current Medications</h3>
            <button onClick={addMedication} className="btn-primary text-sm py-1.5">
              <Plus className="w-3.5 h-3.5" /> Add Medication
            </button>
          </div>
          {profile.medications.length === 0 ? (
            <p className="text-slate-500 text-sm py-4 text-center">No medications recorded.</p>
          ) : (
            <div className="space-y-3">
              {profile.medications.map((m) => (
                <div key={m.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="label text-xs">Medication Name</label>
                      <input className="input text-sm" value={m.name} onChange={e => updateMedication(m.id, { name: e.target.value })} />
                    </div>
                    <div>
                      <label className="label text-xs">Dosage</label>
                      <input className="input text-sm" placeholder="e.g., 500mg" value={m.dosage} onChange={e => updateMedication(m.id, { dosage: e.target.value })} />
                    </div>
                    <div>
                      <label className="label text-xs">Frequency</label>
                      <input className="input text-sm" placeholder="e.g., Twice daily" value={m.frequency} onChange={e => updateMedication(m.id, { frequency: e.target.value })} />
                    </div>
                    <div>
                      <label className="label text-xs">Prescribed By</label>
                      <input className="input text-sm" placeholder="Doctor's name" value={m.prescribedBy ?? ''} onChange={e => updateMedication(m.id, { prescribedBy: e.target.value })} />
                    </div>
                  </div>
                  <button onClick={() => removeMedication(m.id)} className="text-red-500 hover:text-red-700 text-xs flex items-center gap-1">
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Conditions Tab */}
      {activeTab === 'conditions' && (
        <div className="card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-navy-700">Medical Conditions</h3>
            <button onClick={addCondition} className="btn-primary text-sm py-1.5">
              <Plus className="w-3.5 h-3.5" /> Add Condition
            </button>
          </div>
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            Record only conditions that have been confirmed by a qualified healthcare provider.
          </div>
          {profile.conditions.length === 0 ? (
            <p className="text-slate-500 text-sm py-4 text-center">No conditions recorded.</p>
          ) : (
            <div className="space-y-3">
              {profile.conditions.map((c) => (
                <div key={c.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="label text-xs">Condition Name</label>
                      <input className="input text-sm" value={c.name} onChange={e => updateCondition(c.id, { name: e.target.value })} />
                    </div>
                    <div>
                      <label className="label text-xs">Status</label>
                      <select className="input text-sm" value={c.status} onChange={e => updateCondition(c.id, { status: e.target.value as MedicalCondition['status'] })}>
                        <option value="active">Active</option>
                        <option value="monitoring">Monitoring</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    </div>
                    <div>
                      <label className="label text-xs">Diagnosed Date</label>
                      <input className="input text-sm" type="date" value={c.diagnosedDate ?? ''} onChange={e => updateCondition(c.id, { diagnosedDate: e.target.value })} />
                    </div>
                  </div>
                  <button onClick={() => removeCondition(c.id)} className="text-red-500 hover:text-red-700 text-xs flex items-center gap-1">
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
