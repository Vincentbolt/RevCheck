import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(relativeTime);

export const fmtDate = (d?: string | Date | null) => (d ? dayjs(d).format('DD MMM YYYY') : '—');
export const fmtDateTime = (d?: string | Date | null) => (d ? dayjs(d).format('DD MMM YYYY, HH:mm') : '—');
export const fmtAgo = (d?: string | Date | null) => (d ? dayjs(d).fromNow() : '—');
/** Indian digit grouping for INR; Western grouping for other currencies. */
const localeFor = (currency?: string | null) => (currency === 'INR' ? 'en-IN' : 'en-US');
export const fmtMoney = (n: number | string | null | undefined, currency = 'INR') =>
  n === null || n === undefined || n === '' || Number.isNaN(Number(n))
    ? '—'
    : new Intl.NumberFormat(localeFor(currency), { style: 'currency', currency: currency || 'INR', maximumFractionDigits: 0 }).format(Number(n));
export const fmtMoneyExact = (n: number | string | null | undefined, currency = 'INR') =>
  n === null || n === undefined || n === '' ? '—' : new Intl.NumberFormat(localeFor(currency), { style: 'currency', currency: currency || 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n));
export const fmtNum = (n: number | string | null | undefined, digits = 0) =>
  n === null || n === undefined ? '—' : new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits }).format(Number(n));
export const fmtPct = (n: number | string | null | undefined, digits = 2) => (n === null || n === undefined ? '—' : `${Number(n).toFixed(digits)}%`);
export const fmtCompact = (n: number | string | null | undefined) =>
  n === null || n === undefined ? '—' : new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n));

export const currencySymbol = (c?: string | null) => ({ INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED ', JPY: '¥', SGD: 'S$', CAD: 'C$', AUD: 'A$' }[c ?? ''] ?? `${c ?? ''} `);

/** Dark-theme status chips: tinted translucent fill + colored text + hairline ring. */
const STATUS_STYLES: Record<string, string> = {
  DRAFT: 'bg-slate-400/10 text-slate-300 ring-slate-400/20',
  PENDING_APPROVAL: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
  APPROVED: 'bg-sky-500/10 text-sky-300 ring-sky-400/25',
  SENT: 'bg-brand-500/10 text-brand-300 ring-brand-400/25',
  CUSTOMER_ACCEPTED: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  CUSTOMER_REJECTED: 'bg-rose-500/10 text-rose-300 ring-rose-400/25',
  REVISED: 'bg-violet-500/10 text-violet-300 ring-violet-400/25',
  EXPIRED: 'bg-slate-400/10 text-slate-400 ring-slate-400/20',
  CANCELLED: 'bg-rose-500/10 text-rose-300 ring-rose-400/25',
  RECEIVED: 'bg-sky-500/10 text-sky-300 ring-sky-400/25',
  UNDER_VERIFICATION: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
  VERIFIED: 'bg-violet-500/10 text-violet-300 ring-violet-400/25',
  REJECTED: 'bg-rose-500/10 text-rose-300 ring-rose-400/25',
  IN_PRODUCTION: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
  COMPLETED: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  NOT_STARTED: 'bg-slate-400/10 text-slate-300 ring-slate-400/20',
  IN_PROGRESS: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
  PAUSED: 'bg-orange-500/10 text-orange-300 ring-orange-400/25',
  PENDING: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
  RUNNING: 'bg-sky-500/10 text-sky-300 ring-sky-400/25',
  SUCCEEDED: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  FAILED: 'bg-rose-500/15 text-rose-300 ring-rose-400/30',
  UPLOADED: 'bg-slate-400/10 text-slate-300 ring-slate-400/20',
  PROCESSING: 'bg-sky-500/10 text-sky-300 ring-sky-400/25',
  PROCESSED: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  DUPLICATE: 'bg-orange-500/10 text-orange-300 ring-orange-400/25',
  OPEN: 'bg-rose-500/10 text-rose-300 ring-rose-400/25',
  ASSIGNED: 'bg-sky-500/10 text-sky-300 ring-sky-400/25',
  IN_REVIEW: 'bg-sky-500/10 text-sky-300 ring-sky-400/25',
  CLARIFICATION_REQUESTED: 'bg-orange-500/10 text-orange-300 ring-orange-400/25',
  ACCEPTED: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  RESOLVED: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  ESCALATED: 'bg-rose-500/15 text-rose-300 ring-rose-400/30',
  SUPERSEDED: 'bg-slate-400/10 text-slate-400 ring-slate-400/20',
  DETECTED: 'bg-sky-500/10 text-sky-300 ring-sky-400/25',
  COSTING_REQUIRED: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
  PENDING_INTERNAL_APPROVAL: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
  CUSTOMER_APPROVAL_PENDING: 'bg-orange-500/10 text-orange-300 ring-orange-400/25',
  IMPLEMENTED: 'bg-violet-500/10 text-violet-300 ring-violet-400/25',
  INVOICED: 'bg-brand-500/10 text-brand-300 ring-brand-400/25',
  PARTIALLY_PAID: 'bg-cyan-500/10 text-cyan-300 ring-cyan-400/25',
  PAID: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/30',
  COMMERCIALLY_WAIVED: 'bg-slate-400/10 text-slate-300 ring-slate-400/20',
  CLOSED: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  WAIVED: 'bg-slate-400/10 text-slate-300 ring-slate-400/20',
  WRITTEN_OFF: 'bg-slate-400/10 text-slate-400 ring-slate-400/20',
  PROPOSED: 'bg-sky-500/10 text-sky-300 ring-sky-400/25',
  PENDING_VERIFICATION: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
  VERIFIED_BENEFIT: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  ISSUED: 'bg-brand-500/10 text-brand-300 ring-brand-400/25',
  OVERDUE: 'bg-rose-500/15 text-rose-300 ring-rose-400/30',
  PARTIALLY_RECEIVED: 'bg-cyan-500/10 text-cyan-300 ring-cyan-400/25',
  TRIALING: 'bg-brand-500/10 text-brand-300 ring-brand-400/25',
  ACTIVE: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  INACTIVE: 'bg-slate-400/10 text-slate-400 ring-slate-400/20',
  PAST_DUE: 'bg-rose-500/15 text-rose-300 ring-rose-400/30',
  MATCHED: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  MISMATCH: 'bg-rose-500/10 text-rose-300 ring-rose-400/25',
  UNMATCHED: 'bg-slate-400/10 text-slate-300 ring-slate-400/20',
  EXTRA: 'bg-orange-500/10 text-orange-300 ring-orange-400/25',
  MISSING: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
  MISSING_FROM_INVOICE: 'bg-rose-500/10 text-rose-300 ring-rose-400/25',
  UNEXPECTED_ON_INVOICE: 'bg-orange-500/10 text-orange-300 ring-orange-400/25',
  CAPTURED: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  DELIVERED: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  CONFIGURED: 'bg-slate-400/10 text-slate-300 ring-slate-400/20',
  CONNECTED: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  DISABLED: 'bg-slate-400/10 text-slate-400 ring-slate-400/20',
  ERROR: 'bg-rose-500/15 text-rose-300 ring-rose-400/30',
  SUCCESS: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  PARTIAL: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
  LOW: 'bg-slate-400/10 text-slate-300 ring-slate-400/20',
  MEDIUM: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
  HIGH: 'bg-orange-500/10 text-orange-300 ring-orange-400/25',
  CRITICAL: 'bg-rose-500/15 text-rose-300 ring-rose-400/30',
  INFORMATION: 'bg-sky-500/10 text-sky-300 ring-sky-400/25',
  CALCULATED: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
  ESTIMATED: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
  REQUIRES_CONFIRMATION: 'bg-orange-500/10 text-orange-300 ring-orange-400/25',
  DERIVED: 'bg-violet-500/10 text-violet-300 ring-violet-400/25',
  COMMERCIAL: 'bg-brand-500/10 text-brand-300 ring-brand-400/25',
  TECHNICAL: 'bg-cyan-500/10 text-cyan-300 ring-cyan-400/25',
  OPERATIONAL: 'bg-amber-500/10 text-amber-300 ring-amber-400/25',
  FINANCIAL: 'bg-emerald-500/10 text-emerald-300 ring-emerald-400/25',
};

export function statusClass(status?: string | null): string {
  return STATUS_STYLES[status ?? ''] ?? 'bg-slate-400/10 text-slate-300 ring-slate-400/20';
}

export function humanize(s?: string | null): string {
  if (!s) return '—';
  return s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

export function titleCaseRole(s?: string | null): string {
  if (!s) return '—';
  return s.replace(/_/g, ' ').replace(/\w\S*/g, (c) => c.charAt(0).toUpperCase() + c.slice(1).toLowerCase());
}

export const severityRank: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3, INFORMATION: 4 };
export const severityDot: Record<string, string> = { CRITICAL: 'bg-rose-400', HIGH: 'bg-orange-400', MEDIUM: 'bg-amber-400', LOW: 'bg-slate-400', INFORMATION: 'bg-sky-400' };
export const riskTone: Record<string, string> = { CRITICAL: 'danger', HIGH: 'warning', MEDIUM: 'warning', LOW: 'default', NONE: 'success' };
