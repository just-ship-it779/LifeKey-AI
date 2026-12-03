import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Heart, Upload, MessageSquare, Clock, Shield, Stethoscope,
  FileText, Zap, ChevronRight, QrCode, Activity, CheckCircle2,
} from 'lucide-react';

// ─── Animated counter ─────────────────────────────────────────────────────────
function Counter({ to, suffix = '' }: { to: number; suffix?: string }) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    let start = 0;
    const step = Math.ceil(to / 60);
    const timer = setInterval(() => {
      start += step;
      if (start >= to) { setVal(to); clearInterval(timer); }
      else setVal(start);
    }, 20);
    return () => clearInterval(timer);
  }, [to]);
  return <>{val.toLocaleString()}{suffix}</>;
}

// ─── Feature card ─────────────────────────────────────────────────────────────
function FeatureCard({
  icon: Icon, title, desc, color,
}: { icon: React.ElementType; title: string; desc: string; color: string }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 p-6 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200">
      <div className={`w-11 h-11 rounded-xl flex items-center justify-center mb-4 ${color}`}>
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="font-semibold text-navy-700 mb-2 text-base">{title}</h3>
      <p className="text-slate-500 text-sm leading-relaxed">{desc}</p>
    </div>
  );
}

// ─── Step ─────────────────────────────────────────────────────────────────────
function Step({ n, title, desc }: { n: number; title: string; desc: string }) {
  return (
    <div className="flex gap-4">
      <div className="flex-shrink-0 w-9 h-9 bg-teal-600 text-white rounded-full flex items-center justify-center font-bold text-sm">
        {n}
      </div>
      <div>
        <p className="font-semibold text-navy-700 text-sm">{title}</p>
        <p className="text-slate-500 text-sm mt-0.5 leading-relaxed">{desc}</p>
      </div>
    </div>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────
export default function HomePage() {
  const [menuOpen, setMenuOpen] = useState(false);

  const features = [
    {
      icon: Upload,
      title: 'Smart Document Upload',
      desc: 'Upload PDFs, scans, or photos of your medical reports. AI reads and understands them instantly.',
      color: 'bg-teal-50 text-teal-600',
    },
    {
      icon: Zap,
      title: 'AI Data Extraction',
      desc: 'Gemini AI extracts test values, diagnoses, medications, and dates — accurately, with confidence scores.',
      color: 'bg-purple-50 text-purple-600',
    },
    {
      icon: MessageSquare,
      title: 'Medical Assistant',
      desc: 'Ask questions about your records in plain English. Get clear answers sourced directly from your documents.',
      color: 'bg-blue-50 text-blue-600',
    },
    {
      icon: Clock,
      title: 'Health Timeline',
      desc: 'Your entire medical history in a clean chronological view — visits, tests, prescriptions, all in one place.',
      color: 'bg-amber-50 text-amber-600',
    },
    {
      icon: Stethoscope,
      title: 'Doctor Visit Prep',
      desc: 'Generate a structured summary of your records before any appointment. Know what to ask your doctor.',
      color: 'bg-green-50 text-green-600',
    },
    {
      icon: QrCode,
      title: 'Emergency Profile',
      desc: 'Create a QR code with your critical info — blood group, allergies, medications — for emergency responders.',
      color: 'bg-red-50 text-red-600',
    },
    {
      icon: Activity,
      title: 'Health Index',
      desc: 'Get an AI-generated health score from your verified records with category breakdowns and trend analysis.',
      color: 'bg-indigo-50 text-indigo-600',
    },
    {
      icon: Shield,
      title: 'Private & Secure',
      desc: 'Your records are encrypted and stored securely. You control exactly what is shared and with whom.',
      color: 'bg-slate-100 text-slate-600',
    },
  ];

  return (
    <div className="min-h-screen bg-white font-sans">

      {/* ── Navbar ── */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/90 backdrop-blur border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          {/* Logo */}
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-teal-600 rounded-xl flex items-center justify-center">
              <Heart className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-navy-700 text-lg tracking-tight">LifeKey AI</span>
          </Link>

          {/* Desktop nav links */}
          <div className="hidden md:flex items-center gap-8 text-sm text-slate-600">
            <a href="#features" className="hover:text-teal-600 transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-teal-600 transition-colors">How It Works</a>
            <a href="#why" className="hover:text-teal-600 transition-colors">Why LifeKey</a>
          </div>

          {/* CTA buttons */}
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="hidden sm:inline-flex px-4 py-2 text-sm font-medium text-navy-700 hover:text-teal-600 transition-colors"
            >
              Log In
            </Link>
            <Link
              to="/signup"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium rounded-lg transition-colors"
            >
              Get Started <ChevronRight className="w-3.5 h-3.5" />
            </Link>
            {/* Mobile menu toggle */}
            <button
              className="sm:hidden ml-1 p-2 rounded-lg hover:bg-slate-100"
              onClick={() => setMenuOpen(o => !o)}
            >
              <div className="w-4 h-0.5 bg-slate-600 mb-1" />
              <div className="w-4 h-0.5 bg-slate-600 mb-1" />
              <div className="w-4 h-0.5 bg-slate-600" />
            </button>
          </div>
        </div>
        {/* Mobile menu */}
        {menuOpen && (
          <div className="sm:hidden border-t border-slate-100 px-5 py-4 bg-white flex flex-col gap-3 text-sm">
            <a href="#features" onClick={() => setMenuOpen(false)} className="text-slate-600">Features</a>
            <a href="#how-it-works" onClick={() => setMenuOpen(false)} className="text-slate-600">How It Works</a>
            <Link to="/login" onClick={() => setMenuOpen(false)} className="text-slate-600">Log In</Link>
          </div>
        )}
      </nav>

      {/* ── Hero ── */}
      <section className="pt-32 pb-20 px-5 bg-gradient-to-br from-navy-900 via-navy-700 to-teal-800 text-white">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-white/10 border border-white/20 rounded-full px-4 py-1.5 text-xs font-medium text-teal-200 mb-6">
            <Zap className="w-3 h-3" /> Powered by Google Gemini AI + LangGraph Agents
          </div>
          <h1 className="text-4xl md:text-6xl font-bold leading-tight mb-6">
            Your Medical History.{' '}
            <span className="text-teal-300">Understood.</span>
          </h1>
          <p className="text-lg md:text-xl text-navy-200 max-w-2xl mx-auto leading-relaxed mb-10">
            LifeKey AI turns scattered medical documents into a secure, searchable, and
            AI-powered personal health record — so you always know what your reports say.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/signup"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-teal-500 hover:bg-teal-400 text-white font-semibold rounded-xl transition-colors text-base"
            >
              Start for Free <ChevronRight className="w-4 h-4" />
            </Link>
            <Link
              to="/login"
              onClick={async () => {
                // pre-fill demo — handled by login page's Try Demo button
              }}
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold rounded-xl transition-colors text-base"
            >
              Try Demo
            </Link>
          </div>
          {/* Stats row */}
          <div className="mt-14 grid grid-cols-3 gap-4 max-w-sm mx-auto">
            {[
              { n: 8, suffix: '+', label: 'AI Features' },
              { n: 100, suffix: '%', label: 'Private' },
              { n: 7, suffix: ' doc types', label: 'Supported' },
            ].map(s => (
              <div key={s.label} className="text-center">
                <p className="text-2xl font-bold text-teal-300">
                  <Counter to={s.n} suffix={s.suffix} />
                </p>
                <p className="text-xs text-navy-300 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Features ── */}
      <section id="features" className="py-20 px-5 bg-slate-50">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <p className="text-teal-600 text-sm font-semibold uppercase tracking-widest mb-2">Everything You Need</p>
            <h2 className="text-3xl md:text-4xl font-bold text-navy-700">
              One platform for all your health data
            </h2>
            <p className="text-slate-500 mt-4 max-w-xl mx-auto text-base leading-relaxed">
              From uploading a blood report to asking your AI assistant what your cholesterol trend looks like —
              LifeKey handles it all.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {features.map(f => (
              <FeatureCard key={f.title} {...f} />
            ))}
          </div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section id="how-it-works" className="py-20 px-5 bg-white">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <p className="text-teal-600 text-sm font-semibold uppercase tracking-widest mb-2">Simple Process</p>
            <h2 className="text-3xl md:text-4xl font-bold text-navy-700">Up and running in minutes</h2>
          </div>
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <Step n={1} title="Create your account" desc="Sign up in seconds. Your data is tied to your secure Supabase account — no one else can access it." />
              <Step n={2} title="Upload your documents" desc="Drag and drop any PDF, scan, or photo of a medical report. Lab tests, prescriptions, discharge summaries — anything." />
              <Step n={3} title="AI analyses instantly" desc="Gemini AI reads the document, extracts all medical values, generates a plain-language summary, and flags anything unusual." />
              <Step n={4} title="Review and approve" desc="Check the AI's work before it saves. You're always in control — nothing is stored without your approval." />
              <Step n={5} title="Ask, explore, prepare" desc="Chat with your AI assistant, view your health timeline, generate a doctor visit summary, or check your Health Index." />
            </div>
            {/* Visual card mockup */}
            <div className="hidden md:block">
              <div className="bg-gradient-to-br from-navy-800 to-teal-800 rounded-2xl p-6 shadow-2xl text-white">
                <div className="flex items-center gap-2 mb-5">
                  <div className="w-7 h-7 bg-teal-500 rounded-lg flex items-center justify-center">
                    <Heart className="w-3.5 h-3.5 text-white" />
                  </div>
                  <span className="text-sm font-semibold">LifeKey AI</span>
                  <span className="ml-auto text-xs bg-green-500/20 text-green-300 border border-green-500/30 rounded-full px-2 py-0.5">AI Active</span>
                </div>
                <div className="bg-white/10 rounded-xl p-4 mb-3">
                  <p className="text-xs text-teal-200 mb-1">Blood Report — 12 Nov 2024</p>
                  <p className="text-sm font-medium">Complete Blood Count</p>
                  <div className="mt-3 space-y-2">
                    {[
                      { name: 'Haemoglobin', val: '13.8 g/dL', status: 'normal' },
                      { name: 'HbA1c', val: '7.2%', status: 'high' },
                      { name: 'LDL Cholesterol', val: '128 mg/dL', status: 'high' },
                    ].map(r => (
                      <div key={r.name} className="flex items-center justify-between text-xs">
                        <span className="text-navy-200">{r.name}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{r.val}</span>
                          <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${r.status === 'normal' ? 'bg-green-500/20 text-green-300' : 'bg-red-500/20 text-red-300'}`}>
                            {r.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="bg-white/10 rounded-xl p-3 text-xs text-navy-200 leading-relaxed">
                  <span className="text-teal-300 font-medium">AI Summary: </span>
                  Your blood count is within normal range. HbA1c is slightly above target — worth discussing with your doctor at your next visit.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Why LifeKey ── */}
      <section id="why" className="py-20 px-5 bg-slate-50">
        <div className="max-w-4xl mx-auto text-center">
          <p className="text-teal-600 text-sm font-semibold uppercase tracking-widest mb-2">The Problem We Solve</p>
          <h2 className="text-3xl md:text-4xl font-bold text-navy-700 mb-6">
            Medical records are confusing, scattered, and inaccessible
          </h2>
          <p className="text-slate-500 text-base leading-relaxed max-w-2xl mx-auto mb-12">
            Most people have reports spread across emails, WhatsApp, old folders, and clinic systems — in formats only doctors
            understand. LifeKey AI brings everything together and translates it into plain language you can actually use.
          </p>
          <div className="grid sm:grid-cols-3 gap-6">
            {[
              { icon: FileText, title: 'Understand Your Reports', desc: 'Plain-language explanations of every test value — no medical degree required.' },
              { icon: CheckCircle2, title: 'Never Lose a Record', desc: 'All your documents in one secure, searchable place. Find anything in seconds.' },
              { icon: Shield, title: 'Built for Privacy', desc: 'Row-level security ensures only you can see your data. No third-party sharing.' },
            ].map(item => (
              <div key={item.title} className="bg-white rounded-2xl border border-slate-100 p-6 text-left hover:shadow-md transition-shadow">
                <item.icon className="w-6 h-6 text-teal-600 mb-3" />
                <p className="font-semibold text-navy-700 mb-2">{item.title}</p>
                <p className="text-slate-500 text-sm leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="py-20 px-5 bg-gradient-to-br from-navy-800 to-teal-800 text-white text-center">
        <div className="max-w-2xl mx-auto">
          <div className="w-14 h-14 bg-teal-500/30 border border-teal-400/30 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Heart className="w-7 h-7 text-teal-300" />
          </div>
          <h2 className="text-3xl md:text-4xl font-bold mb-4">Take control of your health story</h2>
          <p className="text-navy-200 text-base mb-8 leading-relaxed">
            Join LifeKey AI and finally have your medical history organised, understood, and ready when you need it.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              to="/signup"
              className="inline-flex items-center justify-center gap-2 px-8 py-3.5 bg-teal-500 hover:bg-teal-400 text-white font-semibold rounded-xl transition-colors"
            >
              Create Free Account <ChevronRight className="w-4 h-4" />
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-2 px-8 py-3.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold rounded-xl transition-colors"
            >
              Sign In
            </Link>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="bg-navy-900 text-navy-300 py-8 px-5">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-sm">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 bg-teal-600 rounded-lg flex items-center justify-center">
              <Heart className="w-3 h-3 text-white" />
            </div>
            <span className="font-semibold text-white">LifeKey AI</span>
            <span className="text-navy-400">— AI for Social Impact Hackathon</span>
          </div>
          <p className="text-navy-400 text-xs text-center">
            LifeKey AI does not replace professional medical advice. Always consult a qualified healthcare provider.
          </p>
          <div className="flex gap-5 text-xs">
            <Link to="/login" className="hover:text-teal-400 transition-colors">Log In</Link>
            <Link to="/signup" className="hover:text-teal-400 transition-colors">Sign Up</Link>
          </div>
        </div>
      </footer>

    </div>
  );
}
