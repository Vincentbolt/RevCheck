import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bot, Send, Sparkles, User, ArrowUpRight } from 'lucide-react';
import { api } from '../../api/client';
import { PageHeader, SectionCard, Button, Badge, useToast } from '../../components/ui';
import { useAuth } from '../../stores/auth';
import { fmtDateTime } from '../../lib/format';

interface Citation { type: string; id: string; label: string; link?: string }
interface Answer { question: string; intent: string; answer: string; records: Array<Record<string, unknown>>; citations: Citation[]; aiAssisted: boolean; note?: string }
interface Message { role: 'user' | 'assistant'; text: string; answer?: Answer; error?: string; at: Date }
interface Suggestion { question: string; intent: string }

const LINK: Record<string, (id: string) => string> = { ORDER: (id) => `/orders/${id}`, PURCHASE_ORDER: (id) => `/orders/${id}`, CUSTOMER: (id) => `/customers/${id}`, DISCREPANCY: (id) => `/discrepancies?open=${id}`, CHANGE_REQUEST: (id) => `/change-requests/${id}`, INVOICE: (id) => `/invoices/${id}`, QUOTATION: (id) => `/quotations/${id}`, BENEFIT: (id) => `/recovery?tab=roi` };

export default function Copilot() {
  const { user } = useAuth();
  const { push } = useToast();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const suggestions = useQuery({ queryKey: ['copilot', 'suggestions'], queryFn: () => api.get<Suggestion[]>('/copilot/suggestions') });
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, busy]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || busy) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', text: q, at: new Date() }]);
    setBusy(true);
    try {
      const { data } = await api.post<Answer>('/copilot/ask', { question: q });
      setMessages((m) => [...m, { role: 'assistant', text: data.answer, answer: data, at: new Date() }]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'The assistant could not answer that question.';
      push('error', msg);
      setMessages((m) => [...m, { role: 'assistant', text: 'I could not answer that. Please rephrase the question or try one of the examples.', error: msg, at: new Date() }]);
    } finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader title="RevCheck Copilot" subtitle="Ask about your orders, exposure, changes and recovery in plain language. Answers are computed from your organization's records and cite the records they came from." actions={<Badge className="bg-white/[0.04] text-slate-400 ring-white/10"><Sparkles className="h-3 w-3 text-brand-300" /> Read-only · never invents records</Badge>} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <div className="card flex min-h-[560px] flex-col lg:col-span-3">
          <div className="flex-1 space-y-4 overflow-y-auto p-6">
            {messages.length === 0 && (
              <div className="py-10 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center bg-white shadow-[inset_-8px_-8px_0_#8a05ff]"><Bot className="h-5 w-5 text-black" /></div>
                <h2 className="mt-5 text-[18px] font-semibold text-slate-100">What would you like to know?</h2>
                <p className="mx-auto mt-2 max-w-md text-[13px] text-slate-500">{user?.organization?.name ?? 'Your organization'} · questions about margins, exposure, changes, unbilled work and approvals are answered from live data.</p>
              </div>
            )}
            {messages.map((m, i) => (
              m.role === 'user' ? (
                <div key={i} className="flex justify-end"><div className="max-w-[75%] bg-white/[0.06] px-4 py-2.5 text-[13.5px] text-slate-100 ring-1 ring-white/[0.08]"><span className="mr-2 font-mono text-[10px] uppercase tracking-wider text-slate-500">You</span>{m.text}</div></div>
              ) : (
                <div key={i} className="flex gap-3">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center bg-white shadow-[inset_-5px_-5px_0_#8a05ff]"><Bot className="h-3.5 w-3.5 text-black" /></div>
                  <div className="min-w-0 max-w-[85%]">
                    <div className="card p-4 text-[13.5px] leading-relaxed text-slate-200">{m.text}</div>
                    {m.answer && (
                      <div className="mt-2 space-y-2">
                        {m.answer.records.length > 0 && (
                          <ul className="divide-y divide-white/[0.04] border border-white/[0.08]">
                            {m.answer.records.slice(0, 8).map((r, j) => {
                              const number = (r.number ?? r.customer ?? r.order ?? r.name ?? Object.values(r)[0]) as string;
                              const id = (r.id ?? r.order_id) as string | undefined;
                              const href = id && m.answer ? LINK[m.answer.citations[j]?.type]?.(id) : undefined;
                              return <li key={j}>{href ? <Link to={href} className="flex items-center gap-3 px-3 py-2 text-[12.5px] text-slate-300 transition hover:bg-white/[0.03] hover:text-white"><span className="font-mono">{String(number)}</span><ArrowUpRight className="ml-auto h-3 w-3 text-slate-600" /></Link> : <div className="flex items-center gap-3 px-3 py-2 text-[12.5px] text-slate-300"><span className="font-mono">{String(number)}</span><span className="tabular text-slate-500">{Object.entries(r).filter(([k]) => k !== 'id' && k !== 'number' && k !== 'name').slice(0, 4).map(([k, v]) => `${k.replace(/_/g, ' ')}: ${String(v)}`).join(' · ')}</span></div>}</li>;
                            })}
                          </ul>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="font-mono uppercase tracking-wider">{m.answer.aiAssisted ? 'AI-assisted' : 'Deterministic query'}</span>
                          <span>· intent {m.answer.intent.replace(/_/g, ' ')}</span>
                          <span>· {fmtDateTime(m.at.toISOString())}</span>
                        </div>
                        {m.answer.note && <p className="text-[11.5px] text-slate-500">{m.answer.note}</p>}
                      </div>
                    )}
                  </div>
                </div>
              )
            ))}
            {busy && <div className="flex gap-3"><div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center bg-white shadow-[inset_-5px_-5px_0_#8a05ff]"><Bot className="h-3.5 w-3.5 text-black" /></div><div className="skeleton h-10 w-64" /></div>}
            <div ref={endRef} />
          </div>
          <form onSubmit={(e) => { e.preventDefault(); void ask(input); }} className="flex items-center gap-2 border-t border-white/[0.06] p-3">
            <User className="ml-1 h-4 w-4 shrink-0 text-slate-600" />
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask: which orders are below our minimum margin?" className="flex-1 bg-transparent text-[13.5px] text-slate-100 placeholder:text-slate-600 focus:outline-none" aria-label="Question" />
            <Button type="submit" size="sm" loading={busy} disabled={!input.trim()}><Send className="h-3.5 w-3.5" /> Ask</Button>
          </form>
        </div>
        <div className="space-y-4">
          <SectionCard title="Example questions" subtitle="Click to ask">
            <ul className="-mx-2 space-y-1">
              {(suggestions.data?.data ?? []).map((s) => <li key={s.intent}><button onClick={() => void ask(s.question)} className="w-full px-2 py-2 text-left text-[12.5px] text-slate-300 transition hover:bg-white/[0.04] hover:text-white">{s.question}</button></li>)}
            </ul>
          </SectionCard>
          <SectionCard title="How it works" subtitle="Grounded answers, no hallucinated records">
            <ul className="space-y-2 text-[12px] leading-relaxed text-slate-400">
              <li>Questions are classified into intents (margin, exposure, changes, unbilled work, recovery, approvals) and answered with approved database queries.</li>
              <li>Every answer lists the records it was computed from; open them to verify.</li>
              <li>Free-form questions outside these intents are answered honestly as unsupported, or with the configured AI provider if enabled — always labelled.</li>
              <li>Copilot is read-only. It never approves, sends, releases or edits anything.</li>
            </ul>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
