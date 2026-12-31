import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { fmtCompact } from '../lib/format';

/** Shared Recharts palette and primitives so every chart in RevCheck looks the same (violet brand on near-black). */
export const COLORS = {
  brand: '#a78bfa',
  violet: '#8b5cf6',
  rose: '#fb7185',
  orange: '#fb923c',
  amber: '#fbbf24',
  emerald: '#34d399',
  sky: '#38bdf8',
  slate: '#94a3b8',
  grid: 'rgba(255,255,255,0.05)',
  axis: 'var(--chart-axis)',
};

export const SEVERITY_COLOR: Record<string, string> = { CRITICAL: COLORS.rose, HIGH: COLORS.orange, MEDIUM: COLORS.amber, LOW: COLORS.slate, INFORMATION: COLORS.sky };

export const CATEGORY_COLOR: Record<string, string> = { COMMERCIAL: COLORS.brand, TECHNICAL: COLORS.sky, OPERATIONAL: COLORS.amber, FINANCIAL: COLORS.emerald };

export const chartTooltip = {
  contentStyle: { borderRadius: 8, backgroundColor: 'var(--surface)', border: '1px solid var(--edge)', fontSize: 14, color: 'var(--ink)' },
  labelStyle: { color: 'var(--ink)' },
  itemStyle: { color: 'var(--violet)' },
  cursor: { stroke: 'rgba(255,255,255,0.12)' },
};

export const axisTick = { fontSize: 13, fill: COLORS.axis };

export const shortMonth = (m: string) => {
  const [y, mm] = m.split('-');
  const d = new Date(Number(y), Number(mm) - 1, 1);
  return d.toLocaleString('en', { month: 'short' });
};

/** Horizontal bar list (label · bar · value) used for rankings: exposure by customer, findings by field, etc. */
export function BarList({ items, color = COLORS.brand, format = (v: number) => fmtCompact(v), to }: {
  items: Array<{ key: string; label: ReactNode; value: number; tone?: string; link?: string; sub?: ReactNode }>;
  color?: string; format?: (v: number) => string; to?: (key: string) => string;
}) {
  const max = Math.max(1, ...items.map((i) => Math.abs(i.value)));
  if (!items.length) return <p className="py-6 text-center text-[12.5px] text-slate-500">No data for this period.</p>;
  return (
    <ul className="divide-y divide-white/[0.04]">
      {items.map((it) => {
        const inner = (
          <>
            <div className="min-w-0 flex-1 pr-3">
              <p className="truncate text-[13px] font-medium text-slate-200">{it.label}</p>
              {it.sub && <p className="truncate text-[11.5px] text-slate-500">{it.sub}</p>}
            </div>
            <div className="hidden w-28 min-w-8 shrink sm:block">
              <div className="h-1.5 bg-white/[0.05]">
                <div className="h-full" style={{ width: `${(Math.abs(it.value) / max) * 100}%`, background: it.tone ?? color }} />
              </div>
            </div>
            <span className="tabular w-20 shrink-0 text-right text-[13px] font-semibold text-slate-100">{format(it.value)}</span>
          </>
        );
        const cls = 'flex w-full items-center gap-3 px-2 py-2.5 text-left transition hover:bg-white/[0.03]';
        const href = it.link ?? (to ? to(it.key) : undefined);
        return (
          <li key={it.key}>
            {href ? <Link to={href} className={cls}>{inner}</Link> : <div className={cls}>{inner}</div>}
          </li>
        );
      })}
    </ul>
  );
}

/** Inline labelled stat used inside cards and drawers. */
export function InlineStat({ label, value, tone = 'text-slate-50' }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="min-w-0">
      <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">{label}</p>
      <p className={`tabular mt-1 truncate text-[17px] font-semibold leading-tight ${tone}`}>{value}</p>
    </div>
  );
}
