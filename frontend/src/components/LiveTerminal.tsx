import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { useInView } from '../hooks/useScrollFx';

const LINES = [
  'Quotation QT-2026-000042 linked to PO-ASH-2026107',
  'Extracted 1 line · unit price 135.00 vs quoted 150.00',
  'CRITICAL · price exposure ₹1,50,000 (calculated)',
  'HIGH · delivery reduced 45 → 30 days (needs production review)',
  'Change request CR-2026-000031 → costing → approved',
  'Invoice reconciled · ₹1,25,000 recovered',
];
const FINAL = 'Margin protected: ₹2,50,000 on this order';

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function LogLine({ text, tone = 'default' }: { text: string; tone?: 'default' | 'final' }) {
  const parts = text.split(/([A-Z]{2,}-\d{4}-\d{4,6}|₹[\d,]+)/g);
  if (tone === 'final') {
    return <p className="border-l-2 border-emerald-500 bg-emerald-600/15 py-0.5 pl-2 text-emerald-300">{'=>'} <span className="font-semibold">{text}</span></p>;
  }
  return (
    <p>
      <span className="text-slate-500">{'=>'} </span>
      {parts.map((p, i) => /^[A-Z]{2,}-|^₹/.test(p) && i % 2 === 1 ? <span key={i} className="text-violet-300">{p}</span> : <span key={i}>{p}</span>)}
    </p>
  );
}

/** Landing-page terminal that types the verification story line by line. */
export function LiveTerminal({ className = '' }: { className?: string }) {
  const { ref, inView } = useInView<HTMLDivElement>(false);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState({ line: 0, ch: 0, live: false });

  useEffect(() => {
    if (!inView) return;
    if (reduced()) { setState({ line: LINES.length, ch: 0, live: true }); return; }
    const timer = setInterval(() => {
      setState((s) => {
        if (s.line < LINES.length) {
          const len = LINES[s.line].length;
          if (s.ch < len) return { ...s, ch: Math.min(len, s.ch + 2) };
          if (s.ch < len + 12) return { ...s, ch: s.ch + 2 };
          return { line: s.line + 1, ch: 0, live: false };
        }
        if (!s.live) return { ...s, live: true };
        if (s.ch < 170) return { ...s, ch: s.ch + 2 };
        return { line: 0, ch: 0, live: false };
      });
    }, 20);
    return () => clearInterval(timer);
  }, [inView]);

  useEffect(() => { const b = bodyRef.current; if (b) b.scrollTop = b.scrollHeight; }, [state.line, state.ch, state.live]);

  const finished = state.line >= LINES.length;
  const streaming = !finished && inView && !reduced();
  return (
    <div ref={ref} className={`overflow-hidden bg-[#161618] font-mono text-[11.5px] leading-relaxed text-slate-400 shadow-pop ${className}`}>
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 text-[11px] text-slate-500">
        <span><span className="text-slate-300">RevCheck</span> · order verification</span>
        {finished && state.live ? (
          <span className="inline-flex items-center gap-1.5 text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> Protected</span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-violet-300"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Verifying</span>
        )}
      </div>
      <div ref={bodyRef} className="h-[188px] space-y-1 overflow-hidden px-4 py-3">
        {LINES.slice(0, finished ? LINES.length : state.line).map((text) => <LogLine key={text} text={text} />)}
        {streaming && state.line < LINES.length && (
          <p><span className="text-slate-500">{'=>'} </span>{LINES[state.line].slice(0, state.ch)}<span className="animate-pulse text-violet-300">▍</span></p>
        )}
        {finished && state.live && <><LogLine text={FINAL} tone="final" /></>}
        {!inView && <>{LINES.map((text) => <LogLine key={text} text={text} />)}<LogLine text={FINAL} tone="final" /></>}
      </div>
    </div>
  );
}
