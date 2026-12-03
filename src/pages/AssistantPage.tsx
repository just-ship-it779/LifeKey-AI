import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Send, FileText, Info, Sparkles, AlertTriangle,
  ChevronRight, Loader2, Database, Search, BookOpen,
  Pill, AlertCircle, CalendarDays, TrendingUp, Stethoscope,
} from 'lucide-react';
import clsx from 'clsx';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui';
import type { ChatMessage, SourceReference } from '../types';
import { askAssistant } from '../lib/apiService';

// ─── Question categories ──────────────────────────────────────────────────────

const QUESTION_CATEGORIES: Array<{
  label: string;
  icon: React.ReactNode;
  questions: string[];
}> = [
  {
    label: 'Lab Results',
    icon: <Search className="w-3 h-3" />,
    questions: [
      'What was my latest blood test result?',
      'Show my HbA1c results over time.',
      'What was my last thyroid test result?',
      'What were my cholesterol levels in the last report?',
    ],
  },
  {
    label: 'Medications & Allergies',
    icon: <Pill className="w-3 h-3" />,
    questions: [
      'What medications am I currently taking?',
      'What allergies do I have on record?',
      'When was my last prescription?',
    ],
  },
  {
    label: 'Medical History',
    icon: <BookOpen className="w-3 h-3" />,
    questions: [
      'Summarize my medical history.',
      'What conditions have been recorded?',
      'Show my reports from the last 6 months.',
      'How many documents have I uploaded?',
    ],
  },
  {
    label: 'Comparisons',
    icon: <TrendingUp className="w-3 h-3" />,
    questions: [
      'Compare my two most recent blood reports.',
      'Has my HbA1c improved over time?',
      'How has my cholesterol changed since last year?',
    ],
  },
  {
    label: 'Doctor Prep',
    icon: <Stethoscope className="w-3 h-3" />,
    questions: [
      'Prepare a summary for my next doctor appointment.',
      'What important information should I share with my doctor?',
      'What follow-up tests might be due?',
    ],
  },
  {
    label: 'Specific Dates',
    icon: <CalendarDays className="w-3 h-3" />,
    questions: [
      'When was my most recent hospital visit?',
      'What was the date of my last blood report?',
      'What reports do I have from this year?',
    ],
  },
  {
    label: 'Symptom Check',
    icon: <Stethoscope className="w-3 h-3" />,
    questions: [
      'I have been feeling very tired lately — is this related to anything in my records?',
      'I have a headache and dizziness — does my history show anything relevant?',
      'I am feeling nauseous — could this be related to my medications?',
      'I have chest discomfort — what does my cardiac history show?',
    ],
  },
];

// ─── Demo responses (used when backend is not configured) ─────────────────────

function getDemoResponse(question: string): { content: string; sources?: SourceReference[] } {
  const q = question.toLowerCase();

  if (q.includes('blood test') || q.includes('hba1c') || q.includes('latest test') || q.includes('latest blood')) {
    return {
      content: `Your most recent blood test was conducted on **15 November 2024** at Apollo Hospitals, Mumbai (Dr. R. Nair) [doc:doc-001].\n\n**Key results:**\n- **HbA1c:** 7.2% *(reference: <7.0% — slightly above target)*\n- **Fasting Glucose:** 142 mg/dL *(reference: 70–100 mg/dL — elevated)*\n- **LDL Cholesterol:** 128 mg/dL *(reference: <100 mg/dL — above optimal)*\n- **Haemoglobin:** 13.8 g/dL *(normal)*\n\n*Please discuss these results with your doctor before making any decisions.*`,
      sources: [{ documentId: 'doc-001', documentTitle: 'Apollo_BloodReport_Nov2024.pdf', documentDate: '2024-11-15', excerpt: 'HbA1c: 7.2%, Fasting Glucose: 142 mg/dL' }],
    };
  }
  if (q.includes('summarize') || q.includes('medical history') || q.includes('summary')) {
    return {
      content: `Here is a summary of your uploaded medical records (7 documents) [doc:doc-001][doc:doc-002][doc:doc-005]:\n\n**Conditions recorded in profile:**\n- Type 2 Diabetes (diagnosed June 2023) — actively managed\n- Dyslipidaemia — borderline LDL, under monitoring\n- Vitamin D Deficiency (January 2024) — under supplementation\n\n**HbA1c trend:**\n- June 2023: 7.8% → June 2024: 7.3% → November 2024: 7.2%\n\n**Medications from prescription:**\n- Metformin 500mg twice daily\n- Atorvastatin 10mg at night\n- Vitamin D3 60000 IU weekly\n\n*This summary reflects only your uploaded documents and recorded profile. Consult your doctor for clinical interpretation.*`,
      sources: [
        { documentId: 'doc-001', documentTitle: 'Apollo_BloodReport_Nov2024.pdf', documentDate: '2024-11-15' },
        { documentId: 'doc-002', documentTitle: 'Consultation_Dr_Nair_Jun2024.pdf', documentDate: '2024-06-10' },
        { documentId: 'doc-005', documentTitle: 'Blood_Report_HbA1c_Jun2023.pdf', documentDate: '2023-06-01' },
      ],
    };
  }
  if (q.includes('allergi') || q.includes('allergy')) {
    return {
      content: `Your recorded allergies (from your profile):\n\n1. **Penicillin** — Severity: Severe *(causes rash and breathing difficulty)*\n2. **Peanuts** — Severity: Moderate *(mild swelling)*\n3. **Dust mites** — Severity: Mild\n\n*These are user-recorded allergies from your profile. Please confirm with your doctor, especially before any new medication is prescribed.*`,
    };
  }
  if (q.includes('medication') || q.includes('medicine') || q.includes('drug') || q.includes('currently taking')) {
    return {
      content: `Your recorded medications:\n\n1. **Metformin 500mg** — Twice daily\n2. **Atorvastatin 10mg** — Once at night\n3. **Vitamin D3 60000 IU** — Once weekly\n\n*Last prescribed by Dr. R. Nair, Apollo Hospitals, January 2024 [doc:doc-004]. Do not change or stop any medication without consulting your doctor.*`,
      sources: [{ documentId: 'doc-004', documentTitle: 'Prescription_Metformin_Jan2024.jpg', documentDate: '2024-01-15', excerpt: 'Metformin 500mg BD, Atorvastatin 10mg HS, Vitamin D3 60000IU weekly' }],
    };
  }
  if (q.includes('doctor visit') || q.includes('appointment') || q.includes('prepare') || q.includes('preparation')) {
    return {
      content: `Here is a quick summary for your next doctor visit:\n\n**Key points to discuss:**\n- HbA1c trend: 7.8% → 7.3% → 7.2% (improving, still above 7.0% target)\n- LDL remains at 128 mg/dL (above the <100 mg/dL target)\n- Current medications: Metformin, Atorvastatin, Vitamin D3\n- **Severe allergy on record: Penicillin**\n\n**Suggested questions:**\n1. Should my Metformin dose be reviewed given HbA1c remains above target?\n2. When should I repeat the lipid profile?\n3. Is my Vitamin D level improving with supplementation?\n\n👉 For a full printable summary, go to the **Doctor Visit** page.\n\n*LifeKey AI does not give medical advice. These are for discussion purposes only.*`,
    };
  }
  if (q.includes('thyroid')) {
    return {
      content: `Your most recent Thyroid Function Test (March 2024, SRL Diagnostics) [doc:doc-003]:\n\n- **TSH:** 2.4 mIU/L *(reference: 0.4–4.0 — normal)*\n- **Free T3:** 3.1 pg/mL *(normal)*\n- **Free T4:** 1.1 ng/dL *(normal)*\n\nNo thyroid abnormality was recorded in this report.\n\n*Please discuss with your doctor for clinical interpretation.*`,
      sources: [{ documentId: 'doc-003', documentTitle: 'Thyroid_Profile_Mar2024.pdf', documentDate: '2024-03-20', excerpt: 'TSH: 2.4 mIU/L (0.4-4.0), FT3: 3.1 pg/mL, FT4: 1.1 ng/dL' }],
    };
  }
  if (q.includes('compare') || q.includes('trend') || q.includes('over time') || q.includes('changed')) {
    return {
      content: `**HbA1c trend across your uploaded blood reports:**\n\n| Date | HbA1c | Status |\n|---|---|---|\n| Jun 2023 | 7.8% | Above target |\n| Jun 2024 | 7.3% | Above target |\n| Nov 2024 | 7.2% | Above target |\n\nYour HbA1c has shown a gradual decrease of 0.6% over approximately 18 months [doc:doc-001][doc:doc-005]. The reference target is below 7.0%.\n\n*Please discuss this trend and any medication adjustments with your doctor.*`,
      sources: [
        { documentId: 'doc-001', documentTitle: 'Apollo_BloodReport_Nov2024.pdf', documentDate: '2024-11-15', excerpt: 'HbA1c: 7.2%' },
        { documentId: 'doc-005', documentTitle: 'Blood_Report_HbA1c_Jun2023.pdf', documentDate: '2023-06-01', excerpt: 'HbA1c: 7.8%' },
      ],
    };
  }
  if (q.includes('last 6 months') || q.includes('recent') || q.includes('latest')) {
    return {
      content: `Reports from the last 6 months in your records:\n\n1. **Apollo_BloodReport_Nov2024.pdf** — Blood Report — 15 Nov 2024 [doc:doc-001]\n2. **Consultation_Dr_Nair_Jun2024.pdf** — Consultation — 10 Jun 2024 [doc:doc-002]\n\n*Please discuss your latest results with your healthcare provider.*`,
      sources: [
        { documentId: 'doc-001', documentTitle: 'Apollo_BloodReport_Nov2024.pdf', documentDate: '2024-11-15' },
        { documentId: 'doc-002', documentTitle: 'Consultation_Dr_Nair_Jun2024.pdf', documentDate: '2024-06-10' },
      ],
    };
  }
  // No match
  return {
    content: `I could not find that information in your uploaded records.\n\nI have **7 demo medical documents** available. Try asking:\n- "What was my latest blood test result?"\n- "What allergies do I have on record?"\n- "What medications am I currently taking?"\n- "Compare my blood reports"\n- "Show reports from the last 6 months"\n\n*Connect the FastAPI backend for real Gemini-powered answers grounded in your actual records.*`,
  };
}

// ─── Helper: detect "not found" answers ──────────────────────────────────────

function isNotFoundAnswer(answer: string): boolean {
  const lower = answer.toLowerCase();
  return (
    lower.includes("could not find") ||
    lower.includes("couldn't find") ||
    lower.includes("not found in your") ||
    lower.includes("no information") ||
    lower.includes("not available in") ||
    lower.includes("not in your uploaded")
  );
}

// ─── Markdown renderer ────────────────────────────────────────────────────────

function renderMarkdown(content: string): React.ReactNode {
  const lines = content.split('\n');
  const nodes: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank line
    if (line.trim() === '') {
      nodes.push(<div key={i} className="h-1.5" />);
      i++;
      continue;
    }

    // Markdown table (detect by | chars)
    if (line.includes('|') && i + 1 < lines.length && lines[i + 1].includes('---')) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].includes('|')) {
        tableLines.push(lines[i]);
        i++;
      }
      // Skip separator row
      const rows = tableLines.filter(r => !r.match(/^\|[-| ]+\|$/));
      if (rows.length > 0) {
        const headers = rows[0].split('|').filter(c => c.trim() !== '').map(c => c.trim());
        const dataRows = rows.slice(1);
        nodes.push(
          <div key={i} className="overflow-x-auto my-2">
            <table className="text-xs w-full border-collapse">
              <thead>
                <tr className="bg-slate-100">
                  {headers.map((h, hi) => (
                    <th key={hi} className="text-left px-2 py-1 border border-slate-200 font-semibold text-slate-700">
                      {renderInline(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dataRows.map((row, ri) => {
                  const cells = row.split('|').filter(c => c.trim() !== '').map(c => c.trim());
                  return (
                    <tr key={ri} className={ri % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                      {cells.map((cell, ci) => (
                        <td key={ci} className="px-2 py-1 border border-slate-200 text-slate-700">
                          {renderInline(cell)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    // Heading
    if (line.startsWith('### ')) {
      nodes.push(<p key={i} className="font-semibold text-slate-700 mt-2 mb-0.5">{renderInline(line.slice(4))}</p>);
      i++; continue;
    }
    if (line.startsWith('## ')) {
      nodes.push(<p key={i} className="font-bold text-navy-700 mt-2 mb-1">{renderInline(line.slice(3))}</p>);
      i++; continue;
    }

    // Bulleted list item
    if (line.startsWith('- ') || line.startsWith('* ')) {
      nodes.push(
        <div key={i} className="flex items-start gap-1.5 ml-2">
          <span className="mt-1.5 w-1 h-1 rounded-full bg-teal-500 flex-shrink-0" />
          <span>{renderInline(line.slice(2))}</span>
        </div>
      );
      i++; continue;
    }

    // Numbered list item
    const numMatch = line.match(/^(\d+)\.\s+(.*)/);
    if (numMatch) {
      nodes.push(
        <div key={i} className="flex items-start gap-1.5 ml-2">
          <span className="text-teal-600 font-semibold flex-shrink-0 min-w-[1.25rem]">{numMatch[1]}.</span>
          <span>{renderInline(numMatch[2])}</span>
        </div>
      );
      i++; continue;
    }

    // Callout / note lines
    if (line.startsWith('⚠️') || line.startsWith('*Please') || line.startsWith('*LifeKey')) {
      nodes.push(
        <p key={i} className="text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1 mt-1 text-xs italic">
          {renderInline(line.replace(/^\*|\*$/g, ''))}
        </p>
      );
      i++; continue;
    }
    if (line.startsWith('👉')) {
      nodes.push(
        <p key={i} className="text-teal-700 bg-teal-50 border border-teal-200 rounded px-2 py-1 mt-1 text-xs">
          {renderInline(line)}
        </p>
      );
      i++; continue;
    }
    if (line.startsWith('📌')) {
      nodes.push(
        <p key={i} className="text-slate-500 text-xs italic">{renderInline(line)}</p>
      );
      i++; continue;
    }

    // Regular paragraph
    nodes.push(<p key={i} className="leading-relaxed">{renderInline(line)}</p>);
    i++;
  }

  return <>{nodes}</>;
}

function renderInline(text: string): React.ReactNode {
  // Strip doc citation refs [doc:xxx] from display text (they show in source chips)
  const cleaned = text.replace(/\[doc:[^\]]+\]/g, '').trim();
  // Bold **text**
  const parts = cleaned.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={i} className="font-semibold text-slate-800">{part.slice(2, -2)}</strong>;
        }
        // Italic *text*
        const italicParts = part.split(/(\*[^*]+\*)/g);
        return (
          <React.Fragment key={i}>
            {italicParts.map((ip, ii) => {
              if (ip.startsWith('*') && ip.endsWith('*') && ip.length > 2) {
                return <em key={ii} className="text-slate-500 not-italic text-xs">{ip.slice(1, -1)}</em>;
              }
              return ip;
            })}
          </React.Fragment>
        );
      })}
    </>
  );
}

// ─── ChatBubble ───────────────────────────────────────────────────────────────

function ChatBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';
  const notFound = !isUser && isNotFoundAnswer(message.content);

  return (
    <div className={clsx('flex items-start gap-3', isUser && 'flex-row-reverse')}>
      {/* Avatar */}
      <div className={clsx(
        'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0',
        isUser ? 'bg-navy-700' : (notFound ? 'bg-slate-400' : 'bg-teal-600')
      )}>
        {isUser ? (
          <span className="text-white text-xs font-bold">You</span>
        ) : (
          <Sparkles className="w-4 h-4 text-white" />
        )}
      </div>

      {/* Bubble */}
      <div className={clsx(
        'max-w-[76%] rounded-2xl px-4 py-3 text-sm',
        isUser
          ? 'bg-navy-700 text-white rounded-tr-sm'
          : notFound
            ? 'bg-slate-50 border border-slate-200 text-slate-600 rounded-tl-sm'
            : 'bg-white border border-slate-200 text-slate-700 rounded-tl-sm shadow-sm'
      )}>
        {/* Not-found notice */}
        {notFound && (
          <div className="flex items-center gap-1.5 mb-2 text-slate-500 text-xs">
            <AlertCircle className="w-3.5 h-3.5" />
            <span>Information not found in your records</span>
          </div>
        )}

        {/* Content */}
        <div className={clsx('leading-relaxed space-y-0.5', isUser ? 'text-white' : 'text-slate-700')}>
          {isUser ? message.content : renderMarkdown(message.content)}
        </div>

        {/* Source references */}
        {!isUser && message.sources && message.sources.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-100">
            <p className="text-xs text-slate-400 mb-1.5 font-medium flex items-center gap-1">
              <FileText className="w-3 h-3" /> Sources from your records:
            </p>
            <div className="space-y-1">
              {message.sources.map((src, si) => (
                <div
                  key={src.documentId || si}
                  className="rounded-lg bg-teal-50 border border-teal-100 px-2.5 py-1.5"
                >
                  <div className="flex items-center gap-2 text-xs">
                    <FileText className="w-3 h-3 text-teal-600 flex-shrink-0" />
                    <span className="font-medium text-teal-700 truncate">{src.documentTitle}</span>
                    <span className="text-slate-400 flex-shrink-0 ml-auto">{src.documentDate}</span>
                  </div>
                  {src.excerpt && (
                    <p className="text-xs text-slate-500 mt-0.5 italic line-clamp-2 pl-5">
                      "{src.excerpt}"
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Timestamp */}
        <p className={clsx('text-xs mt-1.5', isUser ? 'text-blue-200' : 'text-slate-400')}>
          {new Date(message.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function AssistantPage() {
  const {
    chatMessages,
    persistChatMessage,
    documents,
    isApiConfigured,
    conversationId,
  } = useApp();

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [ragStats, setRagStats] = useState<{ searched: number; used: number; intent?: string } | null>(null);
  const [activeCategory, setActiveCategory] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isLoading]);

  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || isLoading) return;
    setInput('');
    setRagStats(null);

    // Persist user message
    await persistChatMessage('user', text.trim());
    setIsLoading(true);

    if (isApiConfigured) {
      // Build conversation history from recent messages for multi-turn context
      const recentHistory = chatMessages.slice(-8).map(m => ({
        role: m.role,
        content: m.content.slice(0, 400),
      }));

      const { data, error } = await askAssistant(text.trim(), conversationId ?? undefined, recentHistory);

      if (error || !data) {
        await persistChatMessage(
          'assistant',
          `I encountered an error while searching your records: ${error ?? 'Unknown error'}. Please try again.`
        );
      } else {
        setRagStats({
          searched: data.records_searched,
          used: data.records_used,
          intent: data.intent,
        });
        const sources: SourceReference[] = data.sources.map(s => ({
          documentId: s.document_id,
          documentTitle: s.document_title,
          documentDate: s.document_date,
          excerpt: s.excerpt,
        }));
        await persistChatMessage('assistant', data.answer, sources);
      }
    } else {
      // Demo fallback — no backend
      await new Promise(r => setTimeout(r, 1000 + Math.random() * 600));
      const response = getDemoResponse(text);
      await persistChatMessage('assistant', response.content, response.sources ?? []);
    }

    setIsLoading(false);
  }, [isLoading, isApiConfigured, chatMessages, conversationId, persistChatMessage]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-5rem)]">
      <PageHeader
        title="AI Medical Assistant"
        subtitle="Ask questions about your uploaded medical records. Answers are grounded only in your records."
      />

      {/* Status banner */}
      {isApiConfigured ? (
        <div className="bg-teal-50 border border-teal-200 rounded-xl p-2.5 flex items-center gap-2 text-teal-800 text-xs mb-4 flex-shrink-0">
          <Database className="w-3.5 h-3.5 flex-shrink-0" />
          <span>
            <strong>Live RAG mode</strong> — answers grounded in your uploaded records via Gemini.
            {ragStats && (
              <span className="ml-2 text-teal-600">
                Last query: {ragStats.searched} record{ragStats.searched !== 1 ? 's' : ''} searched,
                {' '}{ragStats.used} used as context
                {ragStats.intent ? ` (${ragStats.intent.replace('_', ' ')})` : ''}.
              </span>
            )}
          </span>
        </div>
      ) : (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 flex items-center gap-2 text-amber-800 text-xs mb-4 flex-shrink-0">
          <Info className="w-3.5 h-3.5 flex-shrink-0" />
          <span>
            <strong>Demo mode</strong> — responses are generated from demo data.
            Connect the FastAPI backend for real Gemini-powered answers grounded in your records.
          </span>
        </div>
      )}

      <div className="flex gap-5 flex-1 min-h-0">
        {/* ── Chat Area ────────────────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col card overflow-hidden">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {chatMessages.map((msg) => (
              <ChatBubble key={msg.id} message={msg} />
            ))}

            {/* Typing indicator */}
            {isLoading && (
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 bg-teal-600 rounded-full flex items-center justify-center flex-shrink-0">
                  <Sparkles className="w-4 h-4 text-white" />
                </div>
                <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
                  <div className="flex gap-1 items-center">
                    <div className="w-1.5 h-1.5 bg-teal-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <div className="w-1.5 h-1.5 bg-teal-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <div className="w-1.5 h-1.5 bg-teal-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                  <p className="text-xs text-slate-400 mt-1">Searching your records…</p>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="border-t border-slate-100 p-4">
            <form onSubmit={handleSubmit} className="flex gap-2">
              <input
                className="input flex-1 text-sm"
                placeholder="Ask about your medical records…"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={isLoading}
              />
              <button
                type="submit"
                className="btn-primary px-3 py-2 flex-shrink-0"
                disabled={!input.trim() || isLoading}
              >
                {isLoading
                  ? <Loader2 className="w-4 h-4 animate-spin" />
                  : <Send className="w-4 h-4" />}
              </button>
            </form>
            <p className="text-xs text-slate-400 mt-1.5 text-center">
              LifeKey AI does not diagnose conditions or recommend treatments. For medical advice, consult your doctor.
            </p>
          </div>
        </div>

        {/* ── Sidebar ───────────────────────────────────────────────────────── */}
        <div className="w-64 flex-shrink-0 hidden lg:flex flex-col gap-3">
          {/* Suggested questions */}
          <div className="card p-4 flex-1 overflow-hidden flex flex-col">
            <h3 className="text-xs font-semibold text-navy-700 mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-teal-500" />
              Suggested Questions
            </h3>

            {/* Category tabs */}
            <div className="flex flex-wrap gap-1 mb-2">
              {QUESTION_CATEGORIES.map((cat, ci) => (
                <button
                  key={ci}
                  onClick={() => setActiveCategory(ci)}
                  className={clsx(
                    'flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border transition-colors',
                    activeCategory === ci
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'border-slate-200 text-slate-500 hover:border-teal-300 hover:text-teal-700'
                  )}
                >
                  {cat.icon}
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="space-y-1 overflow-y-auto flex-1">
              {QUESTION_CATEGORIES[activeCategory].questions.map((q) => (
                <button
                  key={q}
                  onClick={() => sendMessage(q)}
                  disabled={isLoading}
                  className="w-full text-left text-xs p-2 rounded-lg hover:bg-teal-50 hover:text-teal-700 text-slate-600 border border-transparent hover:border-teal-100 transition-colors flex items-start gap-1.5 disabled:opacity-40"
                >
                  <ChevronRight className="w-3 h-3 flex-shrink-0 mt-0.5" />
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Records summary */}
          <div className="card p-4">
            <h3 className="text-xs font-semibold text-navy-700 mb-2 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              Your Records ({documents.length})
            </h3>
            {documents.length === 0 ? (
              <p className="text-xs text-slate-400">No documents uploaded yet.</p>
            ) : (
              <div className="space-y-1">
                {documents.slice(0, 5).map(doc => (
                  <div key={doc.id} className="text-xs text-slate-600 truncate flex items-center gap-1">
                    <span className="w-1 h-1 rounded-full bg-teal-400 flex-shrink-0" />
                    {doc.fileName}
                  </div>
                ))}
                {documents.length > 5 && (
                  <p className="text-xs text-slate-400">+{documents.length - 5} more</p>
                )}
              </div>
            )}
          </div>

          {/* Disclaimer */}
          <div className="card p-3 bg-amber-50 border-amber-200">
            <div className="flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-amber-700 leading-relaxed">
                LifeKey AI does not diagnose conditions, prescribe treatment or replace your healthcare provider.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
