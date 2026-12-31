import {
  createContext, forwardRef, useCallback, useContext, useEffect, useRef, useState,
} from 'react';
import { Loader2, X, CheckCircle2, AlertTriangle, Info, XCircle, Inbox, ChevronRight, HelpCircle } from 'lucide-react';
import { statusClass, humanize } from '../lib/format';
import { usePageTitle } from '../stores/pageTitle';

// ─── Button (Render-style: white primary on dark) ─────────────────────────

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
type BtnSize = 'sm' | 'md' | 'lg';

const BTN_VARIANTS: Record<BtnVariant, string> = {
  primary: 'rc-primary bg-white text-black hover:bg-brand-600 hover:text-white active:bg-brand-700 focus-visible:ring-white/40 font-semibold',
  secondary:
    'bg-transparent text-slate-200 ring-1 ring-inset ring-white/[0.14] hover:bg-white/[0.06] hover:text-white focus-visible:ring-white/25',
  ghost: 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100',
  danger:
    'bg-red-700 text-white hover:bg-red-600 focus-visible:ring-red-400/50 font-medium',
  success:
    'bg-emerald-700 text-white hover:bg-emerald-600 focus-visible:ring-emerald-400/50 font-medium',
};
const BTN_SIZES: Record<BtnSize, string> = {
  sm: 'px-2.5 py-1.5 text-[12.5px] gap-1.5',
  md: 'px-3.5 py-2 text-[13.5px] gap-2',
  lg: 'px-5 py-2.5 text-[14.5px] gap-2',
};

export function Button({ variant = 'primary', size = 'md', loading, className = '', children, ...rest }: {
  variant?: BtnVariant; size?: BtnSize; loading?: boolean;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={`rc-btn inline-flex items-center justify-center font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-45 ${BTN_VARIANTS[variant]} ${BTN_SIZES[size]} ${className}`}
      disabled={loading || rest.disabled}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

// ─── Badge / StatusBadge / SeverityBadge ──────────────────────────────────

export function Badge({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`rc-pill inline-flex items-center gap-1.5 whitespace-nowrap px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${className}`}>
      {children}
    </span>
  );
}

export function StatusBadge({ status, label }: { status?: string | null; label?: string }) {
  return <Badge className={statusClass(status)}>{label ?? humanize(status)}</Badge>;
}

const SEV_DOT: Record<string, string> = { CRITICAL: 'bg-rose-400', HIGH: 'bg-orange-400', MEDIUM: 'bg-amber-400', LOW: 'bg-slate-400', INFORMATION: 'bg-sky-400' };
export function SeverityBadge({ severity }: { severity?: string | null }) {
  return (
    <Badge className={statusClass(severity)}>
      <span className={`h-1.5 w-1.5 rounded-full ${SEV_DOT[severity ?? ''] ?? 'bg-slate-400'}`} />
      {humanize(severity)}
    </Badge>
  );
}

// ─── Form controls ────────────────────────────────────────────────────────

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className = '', ...rest }, ref) {
    return <input ref={ref} className={`input ${className}`} {...rest} />;
  },
);

export function Select({ className = '', children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`input cursor-pointer ${className}`} {...rest}>
      {children}
    </select>
  );
}

export function Textarea({ className = '', ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`input min-h-[84px] resize-y ${className}`} {...rest} />;
}

export function Field({ label, error, children, hint, required }: {
  label: string; error?: string; hint?: string; children: React.ReactNode; required?: boolean;
}) {
  return (
    <div>
      <label className="label">
        {label}
        {required && <span className="ml-0.5 text-rose-400">*</span>}
        {hint && (
          <span title={hint} className="ml-1 inline-flex align-middle text-slate-600 hover:text-slate-300" aria-label={hint}>
            <HelpCircle className="h-3.5 w-3.5" />
          </span>
        )}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-[11.5px] text-slate-500">{hint}</p>}
      {error && <p className="mt-1 text-[11.5px] font-medium text-rose-400" role="alert">{error}</p>}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center border transition-colors ${checked ? 'border-brand-500 bg-brand-700' : 'border-white/15 bg-white/[0.06]'} ${disabled ? 'opacity-40' : ''}`}
    >
      <span className={`inline-block h-3.5 w-3.5 bg-white transition-transform ${checked ? 'translate-x-[18px]' : 'translate-x-[2px]'}`} />
      {label && <span className="sr-only">{label}</span>}
    </button>
  );
}

// ─── Modal / Drawer ───────────────────────────────────────────────────────

export function Modal({ open, onClose, title, children, size = 'md', footer, description }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl'; footer?: React.ReactNode; description?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  const width = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-[2px] sm:items-center"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog" aria-modal="true" aria-label={title}
    >
      <div className={`card pop my-8 w-full ${width}`}>
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div>
            <h3 className="text-[14px] font-semibold text-slate-100">{title}</h3>
            {description && <p className="mt-0.5 text-[12px] text-slate-500">{description}</p>}
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-200">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-white/[0.08] px-5 py-3.5">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ open, onClose, title, children, wide, subtitle }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean; subtitle?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-label={title}>
      <div className={`page-in flex h-full w-full flex-col ${wide ? 'max-w-4xl' : 'max-w-lg'} border-l border-white/[0.09] bg-af-panel shadow-pop`}>
        <div className="flex items-start justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div>
            <h3 className="text-[14px] font-semibold text-slate-100">{title}</h3>
            {subtitle && <div className="mt-0.5 text-[12px] text-slate-500">{subtitle}</div>}
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-200">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

// ─── States ───────────────────────────────────────────────────────────────

export function Spinner({ className = '' }: { className?: string }) {
  return <Loader2 className={`h-5 w-5 animate-spin text-brand-400 ${className}`} />;
}

export function LoadingBlock({ label }: { label?: string }) {
  return (
    <div className="flex h-44 flex-col items-center justify-center gap-3" role="status" aria-live="polite">
      <Spinner className="h-6 w-6" />
      {label && <p className="text-[12px] text-slate-500">{label}</p>}
    </div>
  );
}

/** Skeleton grid that mirrors the dashboard layout while data loads. */
export function SkeletonCards({ count = 4, className = '' }: { count?: number; className?: string }) {
  return (
    <div className={`grid grid-cols-2 gap-4 lg:grid-cols-4 ${className}`} aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="card p-4">
          <div className="skeleton h-3 w-24" />
          <div className="skeleton mt-3 h-6 w-32" />
          <div className="skeleton mt-2 h-3 w-20" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, description, action, icon }: {
  title: string; description?: string; action?: React.ReactNode; icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-4 bg-white/[0.03] p-3.5 text-slate-500 ring-1 ring-white/[0.08]">
        {icon ?? <Inbox className="h-6 w-6" />}
      </div>
      <p className="text-[14px] font-semibold text-slate-200">{title}</p>
      {description && <p className="mt-1.5 max-w-sm text-[12.5px] leading-relaxed text-slate-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 bg-red-700/[0.15] px-4 py-3 text-[13px] text-rose-300 ring-1 ring-rose-400/25" role="alert">
      <span className="flex items-center gap-2.5"><AlertTriangle className="h-4 w-4 shrink-0" />{message ?? 'Something went wrong loading this data.'}</span>
      {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Retry</Button>}
    </div>
  );
}

// ─── Page header ──────────────────────────────────────────────────────────
// Render-style: the page title lives in the topbar; the content header is a
// slim row carrying the description (left) and contextual actions (right).

export function PageHeader({ title, subtitle, actions, breadcrumb, meta }: {
  title: string; subtitle?: React.ReactNode; actions?: React.ReactNode; breadcrumb?: React.ReactNode; meta?: React.ReactNode;
}) {
  useEffect(() => { usePageTitle.getState().set(title); }, [title]);
  return (
    <div className="mb-5">
      {breadcrumb && <div className="mb-3 text-[12.5px] text-slate-500">{breadcrumb}</div>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold tracking-[-0.01em] text-slate-50 sm:hidden">{title}</h1>
          {subtitle ? <p className="max-w-2xl text-[13px] leading-relaxed text-slate-400">{subtitle}</p> : <span />}
          {meta && <div className="mt-2 flex flex-wrap gap-2">{meta}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** Breadcrumb chevron separator for page headers. */
export function Crumb({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1">
      {children}
      <ChevronRight className="h-3 w-3 text-slate-600" />
    </span>
  );
}

export function StatCard({ label, value, sub, tone = 'default', icon, onClick, loading }: {
  label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: 'default' | 'warning' | 'danger' | 'success' | 'info'; icon?: React.ReactNode; onClick?: () => void; loading?: boolean;
}) {
  const tones: Record<string, string> = { default: 'text-slate-50', warning: 'text-amber-300', danger: 'text-rose-300', success: 'text-emerald-300', info: 'text-sky-300' };
  const body = (
    <>
      {icon && <div className="mt-0.5 shrink-0 text-slate-500">{icon}</div>}
      <div className="min-w-0">
        <p className="section-label">{label}</p>
        {loading ? <div className="skeleton mt-2 h-6 w-24" /> : <p className={`tabular mt-1.5 break-words text-[20px] font-semibold leading-tight tracking-[-0.01em] ${tones[tone]}`}>{value}</p>}
        {sub && !loading && <div className="mt-0.5 text-[12px] text-slate-500">{sub}</div>}
      </div>
    </>
  );
  const cls = `card flex w-full items-start gap-3.5 p-4 ${onClick ? 'row-link cursor-pointer text-left' : ''}`;
  return onClick ? <button onClick={onClick} className={cls}>{body}</button> : <div className={cls}>{body}</div>;
}

// ─── Tabs ─────────────────────────────────────────────────────────────────

const TabsCtx = createContext<{ active: string; setActive: (v: string) => void }>({ active: '', setActive: () => undefined });

export function Tabs({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <TabsCtx.Provider value={{ active: value, setActive: onChange }}>
      <div role="tablist" className="flex max-w-full overflow-x-auto whitespace-nowrap border-b border-white/[0.09]">{children}</div>
    </TabsCtx.Provider>
  );
}

export function Tab({ id, label, count }: { id: string; label: string; count?: number }) {
  const { active, setActive } = useContext(TabsCtx);
  const activeCls = active === id ? 'border-brand-500 text-slate-50' : 'border-transparent text-slate-500 hover:border-white/25 hover:text-slate-200';
  return (
    <button role="tab" aria-selected={active === id} onClick={() => setActive(id)} className={`-mb-px inline-flex items-center gap-2 border-b-2 px-3.5 py-2.5 text-[13px] font-medium transition ${activeCls}`}>
      {label}
      {count !== undefined && <span className={`px-1.5 py-0.5 font-mono text-[10px] ${active === id ? 'bg-brand-600/25 text-brand-300' : 'bg-white/[0.06] text-slate-500'}`}>{count}</span>}
    </button>
  );
}

// ─── Toasts ───────────────────────────────────────────────────────────────

interface Toast { id: number; kind: 'success' | 'error' | 'info' | 'warning'; message: string }
const ToastCtx = createContext<{ push: (kind: Toast['kind'], message: string) => void }>({ push: () => undefined });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast['kind'], message: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, kind, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  const icons = {
    success: <CheckCircle2 className="h-[18px] w-[18px] text-emerald-400" />,
    error: <XCircle className="h-[18px] w-[18px] text-rose-400" />,
    info: <Info className="h-[18px] w-[18px] text-sky-400" />,
    warning: <AlertTriangle className="h-[18px] w-[18px] text-amber-400" />,
  };
  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex w-[340px] max-w-[calc(100vw-40px)] flex-col gap-2.5" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="pop pointer-events-auto flex items-start gap-3 border border-white/[0.1] bg-af-raised px-4 py-3 shadow-pop">
            {icons[t.kind]}
            <p className="text-[13px] font-medium leading-snug text-slate-200">{t.message}</p>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() { return useContext(ToastCtx); }

// ─── Confirm dialog ───────────────────────────────────────────────────────

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', tone = 'danger', loading, onConfirm, onCancel, requireText }: {
  open: boolean; title: string; message: string; confirmLabel?: string; tone?: 'danger' | 'primary'; loading?: boolean; onConfirm: () => void; onCancel: () => void; requireText?: string;
}) {
  const [typed, setTyped] = useState('');
  const blocked = Boolean(requireText) && typed.trim().toLowerCase() !== (requireText ?? '').toLowerCase();
  return (
    <Modal open={open} onClose={onCancel} title={title} size="sm" footer={(
      <>
        <Button variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button variant={tone === 'danger' ? 'danger' : 'primary'} loading={loading} disabled={blocked} onClick={onConfirm}>{confirmLabel}</Button>
      </>
    )}>
      <p className="text-[13.5px] leading-relaxed text-slate-400">{message}</p>
      {requireText && (
        <div className="mt-4">
          <Field label={`Type ${requireText} to confirm`}><Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></Field>
        </div>
      )}
    </Modal>
  );
}

// ─── Key/value detail grid ────────────────────────────────────────────────

export function KeyValue({ items, columns = 2 }: { items: Array<{ label: string; value: React.ReactNode }>; columns?: 1 | 2 | 3 }) {
  const cls = columns === 1 ? 'grid-cols-1' : columns === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2';
  return (
    <dl className={`grid grid-cols-1 gap-x-6 gap-y-3.5 ${cls}`}>
      {items.map((it) => (
        <div key={it.label} className="min-w-0">
          <dt className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">{it.label}</dt>
          <dd className="mt-1 break-words text-[13.5px] font-medium text-slate-100">{it.value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

// ─── Section card (Render-style: heading inside the card) ────────────────

export function SectionCard({ title, actions, children, className = '', subtitle, flush }: {
  title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; subtitle?: React.ReactNode; flush?: boolean;
}) {
  return (
    <div className={`card ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 sm:px-6 pt-5">
          <div>
            <h3 className="text-[16.5px] font-semibold tracking-[-0.01em] text-slate-100">{title}</h3>
            {subtitle && <p className="mt-0.5 text-[12px] text-slate-500">{subtitle}</p>}
          </div>
          {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={flush ? 'pt-4' : 'px-4 sm:px-6 pb-6 pt-4'}>{children}</div>
    </div>
  );
}

// ─── Misc ─────────────────────────────────────────────────────────────────

export function ProgressBar({ value, tone = 'brand', label }: { value: number; tone?: 'brand' | 'success' | 'danger' | 'warning'; label?: string }) {
  const tones = { brand: 'bg-brand-500', success: 'bg-emerald-500', danger: 'bg-rose-500', warning: 'bg-amber-500' };
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="flex items-center gap-3">
      <div className="h-1.5 flex-1 overflow-hidden bg-white/[0.05]" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full ${tones[tone]}`} style={{ width: `${v}%` }} />
      </div>
      {label && <span className="text-[12px] font-semibold text-slate-300">{label}</span>}
    </div>
  );
}

export function Tooltip({ content, children }: { content: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} tabIndex={0}>
      {children}
      {open && (
        <span role="tooltip" className="pop pointer-events-none absolute bottom-full left-1/2 z-40 mb-2 w-56 -translate-x-1/2 border border-white/[0.1] bg-af-raised px-3 py-2 text-[11.5px] leading-snug text-slate-300 shadow-pop">
          {content}
        </span>
      )}
    </span>
  );
}

export function LiveDot({ label = 'Live' }: { label?: string }) {
  return (
    <Badge className="bg-white/[0.04] text-slate-400 ring-white/10">
      <span className="pulse-dot h-2 w-2 rounded-full bg-emerald-400" /> {label}
    </Badge>
  );
}

export function CopyButton({ text }: { text: string }) {
  const { push } = useToast();
  return (
    <Button size="sm" variant="ghost" onClick={() => { void navigator.clipboard?.writeText(text); push('info', 'Copied to clipboard'); }} aria-label="Copy">
      Copy
    </Button>
  );
}

/** Simple disclosure used for contextual help. */
export function HelpTip({ summary, children }: { summary: string; children: React.ReactNode }) {
  return (
    <details className="border border-white/[0.08] bg-white/[0.02] px-3.5 py-2.5 text-[12.5px] text-slate-400">
      <summary className="cursor-pointer list-none font-medium text-slate-300 hover:text-white">{summary}</summary>
      <div className="pop mt-2 leading-relaxed">{children}</div>
    </details>
  );
}

export function useRefetchOnFocus(fn: () => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const h = () => ref.current();
    window.addEventListener('focus', h);
    return () => window.removeEventListener('focus', h);
  }, []);
}
