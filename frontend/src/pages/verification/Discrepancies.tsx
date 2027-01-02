import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, HelpCircle, Mail, MessageSquare, Send, ShieldAlert, UserPlus } from 'lucide-react';
import { api, errorMessage } from '../../api/client';
import { useList } from '../../hooks/useList';
import { useAction } from '../../hooks/useAction';
import { useAuth } from '../../stores/auth';
import {
  Badge, Button, CopyButton, Drawer, ErrorState, Field, HelpTip, Input, LoadingBlock, PageHeader, Select, StatusBadge, SeverityBadge, Textarea, Toggle,
} from '../../components/ui';
import { DataTable, FilterBar, type Column } from '../../components/DataTable';
import { fmtDate, fmtDateTime, fmtMoney, fmtNum, fmtPct, humanize, statusClass } from '../../lib/format';

export interface Discrepancy {
  id: string; createdAt: string; number: string; purchaseOrderId: string; customerId?: string | null;
  category: string; fieldName: string; title: string; description?: string | null;
  expectedValue?: string | null; receivedValue?: string | null; differenceValue?: number | string | null;
  financialImpact: number | string; impactType: string; severity: string; status: string; confidence?: number | string;
  evidence?: Record<string, unknown> | null; recommendedAction?: string | null; ruleCode?: string | null;
  departmentId?: string | null; assignedTo?: string | null; dueDate?: string | null;
  resolutionNote?: string | null; resolvedAt?: string | null;
}
interface DiscrepancyEvent { id: string; createdAt: string; actorId?: string | null; action: string; comment?: string | null; fromStatus?: string | null; toStatus?: string | null }
interface EmailDraft { subject?: string; body?: string; provider?: string }
interface UserOption { id: string; name: string; role: string; department?: string | null }
interface Department { id: string; code: string; name: string }

const OPEN_STATUSES = new Set(['OPEN', 'ASSIGNED', 'IN_REVIEW', 'CLARIFICATION_REQUESTED', 'ESCALATED']);
const isOpen = (d: { status: string }) => OPEN_STATUSES.has(d.status);

const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFORMATION'];
const STATUSES = ['OPEN', 'ASSIGNED', 'IN_REVIEW', 'CLARIFICATION_REQUESTED', 'ESCALATED', 'ACCEPTED', 'REJECTED', 'RESOLVED', 'SUPERSEDED'];
const CATEGORIES = ['COMMERCIAL', 'TECHNICAL', 'OPERATIONAL', 'FINANCIAL'];

/** How each impact basis is produced — shown next to the figure so nobody mistakes an estimate for a calculation. */
const IMPACT_EXPLANATION: Record<string, string> = {
  CALCULATED: 'Calculated with exact decimal arithmetic from the quoted and received values. This is the only basis that is added to calculated exposure.',
  ESTIMATED: 'Modelled from standard rates rather than the exact quoted and received values. Confirm it with the owning department before relying on it.',
  REQUIRES_CONFIRMATION: 'The difference cannot be priced automatically. A person must confirm the financial impact before it counts as exposure.',
  DERIVED: 'Computed from other findings (for example margin against the organisation target). It is never added to exposure totals to avoid double counting.',
};

/** camelCase / snake_case / JSON-path aware label: materialGrade → "Material grade", lines[0].description → "Lines 0 · Description". */
function fieldLabel(s?: string | null): string {
  if (!s) return '—';
  return s.replace(/\[(\d+)\]/g, ' $1 · ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ')
    .replace(/\s+/g, ' ').trim().replace(/^\w/, (c) => c.toUpperCase());
}

function evidenceValue(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'number') return Number.isInteger(v) ? fmtNum(v) : fmtNum(v, 2);
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/** Small id → label lookups shared by the list and the drawer (all cached by TanStack Query). */
function useLookups() {
  const users = useQuery({ queryKey: ['/users'], queryFn: () => api.get<UserOption[]>('/users') });
  const departments = useQuery({ queryKey: ['/organization/departments'], queryFn: () => api.get<Department[]>('/organization/departments') });
  const customers = useQuery({ queryKey: ['/customers', 'lookup'], queryFn: () => api.get<Array<{ id: string; name: string }>>('/customers', { pageSize: 100 }) });
  const orders = useQuery({ queryKey: ['/orders', 'lookup'], queryFn: () => api.get<Array<{ id: string; number: string }>>('/orders', { pageSize: 100 }) });
  const userById = useMemo(() => new Map((users.data?.data ?? []).map((u) => [u.id, u] as const)), [users.data]);
  const deptById = useMemo(() => new Map((departments.data?.data ?? []).map((x) => [x.id, x] as const)), [departments.data]);
  const customerById = useMemo(() => new Map((customers.data?.data ?? []).map((c) => [c.id, c.name] as const)), [customers.data]);
  const orderById = useMemo(() => new Map((orders.data?.data ?? []).map((o) => [o.id, o.number] as const)), [orders.data]);
  return {
    users: users.data?.data ?? [],
    usersError: users.error && !users.data ? errorMessage(users.error) : null,
    departments: departments.data?.data ?? [],
    userName: (id?: string | null) => (id ? userById.get(id)?.name : undefined),
    department: (id?: string | null) => (id ? deptById.get(id) : undefined),
    customerName: (id?: string | null) => (id ? customerById.get(id) : undefined),
    orderNumber: (id?: string | null) => (id ? orderById.get(id) : undefined),
  };
}

// ─── Page ───────────────────────────────────────────────────────────────────

export default function Discrepancies() {
  const { user } = useAuth();
  const currency = user?.organization?.currency ?? 'INR';
  const [params, setParams] = useSearchParams();
  const lookups = useLookups();
  const [selected, setSelected] = useState<string | null>(null);

  const status = params.get('status') ?? '';
  const severity = params.get('severity') ?? '';
  const category = params.get('category') ?? '';
  const purchaseOrderId = params.get('purchaseOrderId') ?? '';
  const field = params.get('field') ?? '';
  const department = params.get('department') ?? '';
  const mine = params.get('mine') === '1';
  const hasDetailFilter = Boolean(field || department);

  const list = useList<Discrepancy>('/discrepancies', {
    status: status || undefined, severity: severity || undefined, category: category || undefined, purchaseOrderId: purchaseOrderId || undefined,
    field: field || undefined, department: department || undefined, mine: mine ? 'true' : undefined,
  });

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
    list.setPage(1);
  };
  const clearFilters = () => { setParams(new URLSearchParams(), { replace: true }); list.setPage(1); };
  const toggleMine = () => {
    const next = new URLSearchParams();
    if (!mine) next.set('mine', '1');
    setParams(next, { replace: true });
    list.setPage(1);
  };

  const rows = list.rows;
  const facets = useQuery({
    queryKey: ['/discrepancies', 'fields'],
    queryFn: () => api.get<string[]>('/discrepancies/fields'),
  });
  const fieldOptions = Array.from(new Set([...(facets.data?.data ?? []), ...(rows ?? []).map(row => row.fieldName), ...(field ? [field] : [])])).sort();


  const inView = rows ?? [];
  const criticalInView = inView.filter((d) => isOpen(d) && d.severity === 'CRITICAL').length;
  const calculatedInView = inView.filter((d) => isOpen(d) && d.impactType === 'CALCULATED').reduce((s, d) => s + Number(d.financialImpact || 0), 0);

  const columns: Array<Column<Discrepancy>> = [
    { key: 'number', header: 'Number', render: (d) => <span className="font-mono text-[12.5px] font-medium text-slate-200">{d.number}</span> },
    { key: 'order', header: 'Order', render: (d) => (
      <Link to={`/orders/${d.purchaseOrderId}/compare`} onClick={(e) => e.stopPropagation()} className="font-mono text-[12.5px] text-brand-300 hover:text-brand-200">
        {lookups.orderNumber(d.purchaseOrderId) ?? 'Open order'}
      </Link>
    ) },
    { key: 'fieldName', header: 'Field', render: (d) => <span className="text-slate-200">{fieldLabel(d.fieldName)}</span> },
    { key: 'title', header: 'Finding', render: (d) => <span className="block max-w-[320px] truncate text-slate-300" title={d.title}>{d.title}</span> },
    { key: 'category', header: 'Category', render: (d) => <Badge className={statusClass(d.category)}>{humanize(d.category)}</Badge> },
    { key: 'severity', header: 'Severity', render: (d) => <SeverityBadge severity={d.severity} /> },
    { key: 'status', header: 'Status', render: (d) => <StatusBadge status={d.status} /> },
    { key: 'financialImpact', header: 'Financial impact', align: 'right', render: (d) => (
      <span className={`tabular font-semibold ${Number(d.financialImpact) > 0 ? 'text-slate-100' : 'text-slate-500'}`}>{fmtMoney(d.financialImpact, currency)}</span>
    ) },
    { key: 'impactType', header: 'Impact basis', render: (d) => <Badge className={statusClass(d.impactType)}>{humanize(d.impactType)}</Badge> },
  ];

  return (
    <div>
      <PageHeader
        title="Discrepancies"
        subtitle="Every difference between a customer's purchase order and the approved quotation, with its financial impact and the department that owns it."
        actions={<Link to="/risk"><Button variant="secondary"><ShieldAlert className="h-4 w-4" /> Risk overview</Button></Link>}
      />

      <FilterBar>
        <Select value={status} onChange={(e) => setFilter('status', e.target.value)} className="w-auto min-w-[150px]" aria-label="Status">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
        </Select>
        <Select value={severity} onChange={(e) => setFilter('severity', e.target.value)} className="w-auto min-w-[140px]" aria-label="Severity">
          <option value="">All severities</option>
          {SEVERITIES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
        </Select>
        <Select value={category} onChange={(e) => setFilter('category', e.target.value)} className="w-auto min-w-[150px]" aria-label="Category">
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{humanize(c)}</option>)}
        </Select>
        <Select value={field} onChange={(e) => setFilter('field', e.target.value)} className="w-auto min-w-[170px]" aria-label="Field">
          <option value="">All fields</option>
          {fieldOptions.map((f) => <option key={f} value={f}>{fieldLabel(f)}</option>)}
        </Select>
        <Select value={department} onChange={(e) => setFilter('department', e.target.value)} className="w-auto min-w-[160px]" aria-label="Department">
          <option value="">All departments</option>
          {lookups.departments.map((d) => <option key={d.id} value={d.code}>{d.name}</option>)}
          <option value="UNASSIGNED">Unassigned</option>
        </Select>
        <label className="flex items-center gap-2 text-[12.5px] text-slate-300"><Toggle checked={mine} onChange={toggleMine} label="Only my items" /> My items</label>
        {(status || severity || category || field || department || purchaseOrderId || mine) && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>
        )}
      </FilterBar>

      {facets.isError && <p role="status" className="alert-warning">Could not load all fields. Showing options from this page.</p>}
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-slate-500">
        <span><span className="font-semibold text-slate-200">{list.meta?.total ?? 0}</span> findings</span>
        <span><span className="font-semibold text-rose-300">{criticalInView}</span> critical in view</span>
        <span><span className="font-semibold text-slate-200">{fmtMoney(calculatedInView, currency)}</span> calculated exposure in view <span className="text-slate-600">(estimates and unconfirmed values excluded)</span></span>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        meta={list.meta}
        loading={list.loading}
        error={list.error}
        onPage={list.setPage}
        onRowClick={(d) => setSelected(d.id)}
        rowClassName={(d) => (isOpen(d) && d.dueDate && new Date(String(d.dueDate)).getTime() < Date.now() ? 'bg-rose-500/[0.04]' : '')}
        emptyTitle="No discrepancies match these filters"
        emptyDescription={hasDetailFilter ? 'Try clearing the field or department filter.' : 'Run a verification on an order to compare it against its quotation.'}
        emptyAction={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
      />

      <DiscrepancyDrawer id={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

// ─── Drawer (also reused by the comparison workspace) ───────────────────────

type Panel = 'assign' | 'decide' | 'resolve' | 'escalate' | 'comment' | 'email' | null;

function Section({ title, children, actions }: { title: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className="border border-white/[0.08] bg-white/[0.02] p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h4 className="section-label">{title}</h4>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function DiscrepancyDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { user } = useAuth();
  const currency = user?.organization?.currency ?? 'INR';
  const lookups = useLookups();
  const q = useQuery({
    queryKey: ['/discrepancies', id],
    queryFn: () => api.get<{ discrepancy: Discrepancy; events: DiscrepancyEvent[] }>(`/discrepancies/${id}`),
    enabled: Boolean(id),
  });
  const d = id ? q.data?.data.discrepancy : undefined;
  const events = (id ? q.data?.data.events : undefined) ?? [];

  const [panel, setPanel] = useState<Panel>(null);
  useEffect(() => { setPanel(null); }, [id]);

  const after = { invalidate: ['/discrepancies', '/orders', '/dashboard'] };
  const assign = useAction((v: { userId?: string; comment?: string }) => api.post<Discrepancy>(`/discrepancies/${id}/assign`, v), { success: 'Discrepancy assigned', ...after });
  const decide = useAction((v: { decision: string; comment?: string }) => api.post<Discrepancy>(`/discrepancies/${id}/decision`, v), { success: (r) => `Decision recorded — ${humanize(r.status)}`, ...after });
  const resolve = useAction((v: { resolution: string; amount?: number; note?: string }) => api.post<Discrepancy>(`/discrepancies/${id}/resolve`, v), { success: 'Discrepancy resolved', ...after });
  const escalate = useAction(() => api.post<Discrepancy>(`/discrepancies/${id}/escalate`), { success: 'Escalated to organisation owners', ...after });
  const comment = useAction((v: { comment: string }) => api.post<null>(`/discrepancies/${id}/comments`, v), { success: 'Comment added', invalidate: ['/discrepancies'] });
  const email = useAction(() => api.post<EmailDraft>(`/discrepancies/${id}/clarification-email`), { success: 'Draft generated — nothing has been sent' });

  // form state
  const [assignee, setAssignee] = useState('');
  const [assignComment, setAssignComment] = useState('');
  const [decisionComment, setDecisionComment] = useState('');
  const [resolution, setResolution] = useState('');
  const [resolveAmount, setResolveAmount] = useState('');
  const [resolveNote, setResolveNote] = useState('');
  const [commentText, setCommentText] = useState('');
  const [draft, setDraft] = useState<EmailDraft | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const busy = assign.loading || decide.loading || resolve.loading || escalate.loading || comment.loading || email.loading;

  const submitAssign = async (userId?: string) => {
    setFormError(null);
    const r = await assign.run({ userId, comment: assignComment.trim() || undefined });
    if (r) { setAssignee(''); setAssignComment(''); setPanel(null); }
  };
  const submitDecision = async (decision: 'ACCEPT' | 'REJECT' | 'REQUEST_CLARIFICATION') => {
    const r = await decide.run({ decision, comment: decisionComment.trim() || undefined });
    if (r) { setDecisionComment(''); setPanel(null); }
  };
  const submitResolve = async () => {
    setFormError(null);
    if (!resolution.trim()) { setFormError('Describe what was agreed or done.'); return; }
    const amount = resolveAmount.trim() ? Number(resolveAmount) : undefined;
    if (amount !== undefined && !Number.isFinite(amount)) { setFormError('Confirmed impact must be a number.'); return; }
    const r = await resolve.run({ resolution: resolution.trim(), amount, note: resolveNote.trim() || undefined });
    if (r) { setResolution(''); setResolveAmount(''); setResolveNote(''); setPanel(null); }
  };
  const submitComment = async () => {
    setFormError(null);
    if (!commentText.trim()) { setFormError('Write a comment first.'); return; }
    const result = await comment.run({ comment: commentText.trim() });
    if (result !== undefined) { setCommentText(''); setPanel(null); }
  };
  const generateEmail = async () => {
    setDraft(null);
    const r = await email.run(undefined as never);
    if (r) setDraft(r);
  };

  const open = Boolean(id);
  const overdue = d ? isOpen(d) && Boolean(d.dueDate) && new Date(String(d.dueDate)).getTime() < Date.now() : false;
  const department = lookups.department(d?.departmentId);
  const assigneeName = lookups.userName(d?.assignedTo);
  const orderNumber = lookups.orderNumber(d?.purchaseOrderId);
  const customerName = lookups.customerName(d?.customerId);
  const evidence = d?.evidence && typeof d.evidence === 'object' ? Object.entries(d.evidence) : [];

  return (
    <Drawer open={open} onClose={onClose} title={d?.number ?? 'Discrepancy'} subtitle={d?.title} wide>
      {q.error ? <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />
        : !d ? <LoadingBlock label="Loading discrepancy" />
        : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={d.severity} />
              <StatusBadge status={d.status} />
              <Badge className={statusClass(d.category)}>{humanize(d.category)}</Badge>
              <Badge className={statusClass(d.impactType)}>Impact: {humanize(d.impactType)}</Badge>
              {d.ruleCode && <Badge className="bg-white/[0.04] text-slate-400 ring-white/10"><span className="font-mono">{d.ruleCode}</span></Badge>}
            </div>
            {d.description && <p className="text-[13px] leading-relaxed text-slate-300">{d.description}</p>}

            <details className="rounded-lg border border-white/10 p-3 text-sm">
              <summary className="cursor-pointer font-medium">Draft a buyer clarification</summary>
              <p className="my-2 text-xs">Review and copy the draft. Nothing is sent automatically.</p>
              <textarea key={d.id} aria-label="Buyer clarification draft" className="w-full rounded border border-white/10 bg-transparent p-3" rows={7}
                defaultValue={['Hello,', '', 'Please confirm the '+fieldLabel(d.fieldName)+' on '+(orderNumber || 'your purchase order')+'.',
                  'Agreed quotation — '+(d.expectedValue || 'not specified'), 'Customer order — '+(d.receivedValue || 'not specified'),
                  '', 'Please send a corrected order or confirm the requested change in writing so we can review any effect on price and delivery.'].join('\n')} />
            </details>
            <Section title="Quoted vs received">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <p className="section-label">Quoted / expected</p>
                  <p className="mt-1 break-words text-[15px] font-semibold text-slate-50">{d.expectedValue || '—'}</p>
                </div>
                <div>
                  <p className="section-label">Received on order</p>
                  <p className="mt-1 break-words text-[15px] font-semibold text-rose-200">{d.receivedValue || '—'}</p>
                </div>
                <div>
                  <p className="section-label">Difference</p>
                  <p className="mt-1 text-[15px] font-semibold text-slate-100">{d.differenceValue !== null && d.differenceValue !== undefined ? fmtNum(d.differenceValue, 2) : '—'}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 border-t border-white/[0.06] pt-4 sm:grid-cols-3">
                <div>
                  <p className="section-label">Financial impact</p>
                  <p className="mt-1 text-[15px] font-semibold tabular text-slate-50">{fmtMoney(d.financialImpact, currency)}</p>
                </div>
                <div className="sm:col-span-2">
                  <HelpTip summary={`${humanize(d.impactType)} — how this figure was produced`}>
                    <p className="text-[12px] leading-relaxed text-slate-400">{IMPACT_EXPLANATION[d.impactType] ?? 'The basis of this figure is not recorded.'}</p>
                  </HelpTip>
                </div>
              </div>
            </Section>

            <Section title="Details">
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3.5 sm:grid-cols-2">
                {([
                  ['Recommended action', d.recommendedAction],
                  ['Department', department ? `${department.name} (${department.code})` : 'Unassigned'],
                  ['Assignee', assigneeName ?? 'Unassigned'],
                  ['Due date', d.dueDate ? <span className={overdue ? 'text-rose-300' : ''}>{fmtDate(d.dueDate)}{overdue && <span className="ml-2 font-medium">Overdue</span>}</span> : null],
                  ['Confidence', d.confidence !== null && d.confidence !== undefined ? fmtPct(Number(d.confidence) * 100, 0) : null],
                  ['Raised', fmtDateTime(d.createdAt)],
                  ['Purchase order', <Link to={`/orders/${d.purchaseOrderId}/compare`} className="font-mono text-brand-300 hover:text-brand-200">{orderNumber ?? 'Open comparison'}</Link>],
                  ['Customer', customerName],
                  ['Resolved', d.resolvedAt ? fmtDateTime(d.resolvedAt) : null],
                ] as Array<[string, React.ReactNode]>).map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="section-label">{label}</dt>
                    <dd className="mt-1 break-words text-[13px] font-medium text-slate-100">{value ?? '—'}</dd>
                  </div>
                ))}
              </dl>
              {d.resolutionNote && (
                <p className="mt-3 border-t border-white/[0.06] pt-3 text-[12.5px] leading-relaxed text-slate-400"><span className="section-label mr-2">Resolution note</span>{d.resolutionNote}</p>
              )}
            </Section>

            {evidence.length > 0 && (
              <Section title="Evidence" actions={<span className="text-[11.5px] text-slate-500">Source values the rule compared</span>}>
                <dl className="grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
                  {evidence.map(([k, v]) => (
                    <div key={k} className="flex min-w-0 items-baseline justify-between gap-3 border-b border-white/[0.04] py-1.5">
                      <dt className="shrink-0 text-[12px] text-slate-500">{fieldLabel(k)}</dt>
                      <dd className="min-w-0 break-words text-right font-mono text-[12px] text-slate-200">{evidenceValue(v)}</dd>
                    </div>
                  ))}
                </dl>
              </Section>
            )}

            {isOpen(d) && (
              <Section title="Actions">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant={panel === 'assign' ? 'primary' : 'secondary'} onClick={() => setPanel(panel === 'assign' ? null : 'assign')} disabled={busy}><UserPlus className="h-3.5 w-3.5" /> Assign</Button>
                  <Button size="sm" variant={panel === 'decide' ? 'primary' : 'secondary'} onClick={() => setPanel(panel === 'decide' ? null : 'decide')} disabled={busy}><CheckCircle2 className="h-3.5 w-3.5" /> Decide</Button>
                  <Button size="sm" variant={panel === 'resolve' ? 'success' : 'secondary'} onClick={() => setPanel(panel === 'resolve' ? null : 'resolve')} disabled={busy}><CheckCircle2 className="h-3.5 w-3.5" /> Resolve</Button>
                  <Button size="sm" variant={panel === 'escalate' ? 'danger' : 'secondary'} onClick={() => setPanel(panel === 'escalate' ? null : 'escalate')} disabled={busy}><ShieldAlert className="h-3.5 w-3.5" /> Escalate</Button>
                  <Button size="sm" variant={panel === 'comment' ? 'primary' : 'secondary'} onClick={() => setPanel(panel === 'comment' ? null : 'comment')} disabled={busy}><MessageSquare className="h-3.5 w-3.5" /> Comment</Button>
                  <Button size="sm" variant={panel === 'email' ? 'primary' : 'secondary'} onClick={() => { setPanel(panel === 'email' ? null : 'email'); }} disabled={busy}><Mail className="h-3.5 w-3.5" /> Draft clarification email</Button>
                </div>
                {formError && <p className="mt-3 text-[12.5px] font-medium text-rose-400" role="alert">{formError}</p>}

                {panel === 'assign' && (
                  <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
                    <p className="text-[12.5px] text-slate-400">Currently assigned to <span className="font-medium text-slate-200">{assigneeName ?? 'no one'}</span>.</p>
                    {lookups.usersError ? (
                      <p className="text-[12.5px] text-amber-300">Team members cannot be listed with your permissions ({lookups.usersError}). Ask an owner or administrator to assign this finding.</p>
                    ) : (
                      <Field label="Assign to">
                        <Select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                          <option value="">Choose a team member…</option>
                          {lookups.users.map((u) => <option key={u.id} value={u.id}>{u.name} · {humanize(u.role)}{u.department ? ` · ${u.department}` : ''}</option>)}
                        </Select>
                      </Field>
                    )}
                    <Field label="Note for the assignee" hint="Optional — recorded in the history and sent in the assignment notification.">
                      <Textarea value={assignComment} onChange={(e) => setAssignComment(e.target.value)} placeholder="What should they check?" className="min-h-[64px]" />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" loading={assign.loading} disabled={!assignee || busy} onClick={() => void submitAssign(assignee)}>Assign</Button>
                      {d.assignedTo && <Button size="sm" variant="ghost" loading={assign.loading} disabled={busy} onClick={() => void submitAssign(undefined)}>Unassign</Button>}
                    </div>
                  </div>
                )}

                {panel === 'decide' && (
                  <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
                    <HelpTip summary="What each decision does">
                      <ul className="list-disc space-y-1 pl-4 text-[12px] leading-relaxed text-slate-400">
                        <li><span className="text-slate-200">Accept</span> — the customer's value stands. Recorded as a commercial concession and proposed for finance verification.</li>
                        <li><span className="text-slate-200">Reject</span> — the quoted terms stand. A calculated impact is proposed as a protected benefit for finance verification.</li>
                        <li><span className="text-slate-200">Request clarification</span> — the finding stays open while the customer confirms in writing.</li>
                      </ul>
                    </HelpTip>
                    <Field label="Comment" hint="Optional — stored as the resolution note.">
                      <Textarea value={decisionComment} onChange={(e) => setDecisionComment(e.target.value)} placeholder="Why was this decided?" className="min-h-[64px]" />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="success" loading={decide.loading} disabled={busy} onClick={() => void submitDecision('ACCEPT')}>Accept customer's value</Button>
                      <Button size="sm" variant="danger" loading={decide.loading} disabled={busy} onClick={() => void submitDecision('REJECT')}>Reject — hold quoted terms</Button>
                      <Button size="sm" variant="secondary" loading={decide.loading} disabled={busy} onClick={() => void submitDecision('REQUEST_CLARIFICATION')}><Mail className="h-3.5 w-3.5" /> Request clarification</Button>
                    </div>
                  </div>
                )}

                {panel === 'resolve' && (
                  <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
                    <Field label="Resolution" required error={formError ?? undefined} hint="What was agreed or done — for example: customer issued a revised order at the quoted price.">
                      <Textarea value={resolution} onChange={(e) => { setResolution(e.target.value); setFormError(null); }} placeholder="Describe the resolution" />
                    </Field>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label="Confirmed financial impact" hint="Optional — replaces the current figure if the final impact differs.">
                        <Input value={resolveAmount} onChange={(e) => setResolveAmount(e.target.value)} inputMode="decimal" placeholder={String(d.financialImpact)} />
                      </Field>
                      <Field label="Internal note" hint="Optional.">
                        <Input value={resolveNote} onChange={(e) => setResolveNote(e.target.value)} placeholder="Anything the team should know" />
                      </Field>
                    </div>
                    <Button size="sm" variant="success" loading={resolve.loading} disabled={busy} onClick={() => void submitResolve()}>Mark as resolved</Button>
                  </div>
                )}

                {panel === 'escalate' && (
                  <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-white/[0.06] pt-4">
                    <p className="text-[12.5px] text-slate-400"><AlertTriangle className="mr-1.5 inline h-4 w-4 text-amber-400" />Notifies the organisation owners and marks this finding as escalated.</p>
                    <Button size="sm" variant="danger" loading={escalate.loading} disabled={busy} onClick={() => void escalate.run(undefined as never).then((r) => { if (r) setPanel(null); })}>Escalate now</Button>
                  </div>
                )}

                {panel === 'comment' && (
                  <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
                    <Field label="Comment" required error={formError ?? undefined}>
                      <Textarea value={commentText} onChange={(e) => { setCommentText(e.target.value); setFormError(null); }} placeholder="Add context for the team…" />
                    </Field>
                    <Button size="sm" loading={comment.loading} disabled={busy} onClick={() => void submitComment()}><MessageSquare className="h-3.5 w-3.5" /> Add comment</Button>
                  </div>
                )}

                {panel === 'email' && (
                  <div className="mt-4 space-y-3 border-t border-white/[0.06] pt-4">
                    <p className="text-[12.5px] leading-relaxed text-slate-400">RevCheck drafts the email for you to review. <span className="text-slate-200">It is never sent automatically</span> — copy it into your email client once you have checked it.</p>
                    {!draft ? (
                      <Button size="sm" loading={email.loading} disabled={busy} onClick={() => void generateEmail()}><Mail className="h-3.5 w-3.5" /> Generate draft</Button>
                    ) : (
                      <div className="space-y-3">
                        <Field label="Subject" hint={draft.provider ? `Drafted from ${draft.provider === 'TEMPLATE' ? 'the standard RevCheck template' : draft.provider}` : undefined}>
                          <div className="flex gap-2"><Input value={draft.subject ?? ''} readOnly className="font-mono text-[12.5px]" /><CopyButton text={draft.subject ?? ''} /></div>
                        </Field>
                        <Field label="Body">
                          <Textarea value={draft.body ?? ''} readOnly className="min-h-[220px] font-mono text-[12.5px] leading-relaxed" />
                        </Field>
                        <div className="flex flex-wrap items-center gap-2">
                          <CopyButton text={draft.body ?? ''} />
                          <Button size="sm" variant="secondary" onClick={() => void generateEmail()} loading={email.loading} disabled={busy}>Regenerate</Button>
                          <span className="inline-flex items-center gap-1 text-[11.5px] text-slate-500"><Send className="h-3 w-3" /> Not sent — copy and send from your own mailbox</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </Section>
            )}

            <Section title="History" actions={<span className="text-[11.5px] text-slate-500">{events.length} event{events.length === 1 ? '' : 's'}</span>}>
              {events.length === 0 ? (
                <p className="flex items-center gap-2 text-[12.5px] text-slate-500"><HelpCircle className="h-3.5 w-3.5" /> Raised by verification — no manual action recorded yet.</p>
              ) : (
                <ol className="space-y-3">
                  {events.map((e) => (
                    <li key={e.id} className="flex gap-3">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-brand-400" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13px] font-medium text-slate-200">{fieldLabel(e.action)}</span>
                          {e.toStatus && <StatusBadge status={e.toStatus} />}
                          <span className="text-[11.5px] text-slate-600">{fmtDateTime(e.createdAt)}</span>
                          <span className="text-[11.5px] text-slate-500">by {lookups.userName(e.actorId) ?? (e.actorId ? 'a team member' : 'RevCheck')}</span>
                        </div>
                        {e.comment && <p className="mt-1 break-words text-[12.5px] leading-relaxed text-slate-400">{e.comment}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Section>
          </div>
        )}
    </Drawer>
  );
}
