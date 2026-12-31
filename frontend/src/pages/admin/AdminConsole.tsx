import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Activity, ArrowRight, BarChart3, Bot, Building2, CheckSquare, Cpu, CreditCard, Database, Gauge, LifeBuoy, Lock, Server, ShieldCheck, ShieldOff, Users,
} from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../stores/auth';
import { useAction } from '../../hooks/useAction';
import { useList } from '../../hooks/useList';
import { Badge, Button, Drawer, EmptyState, ErrorState, Field, Input, KeyValue, LoadingBlock, Modal, PageHeader, ProgressBar, Select, StatCard, StatusBadge, Tab, Tabs, Textarea } from '../../components/ui';
import { DataTable, FilterBar, SearchInput, type Column } from '../../components/DataTable';
import { BarList, COLORS, chartTooltip, axisTick, shortMonth } from '../../components/ChartKit';
import { fmtAgo, fmtCompact, fmtDate, fmtDateTime, fmtMoney, fmtNum, fmtPct, humanize, titleCaseRole } from '../../lib/format';

// ─── Types (built from PlatformAdminController.java — see note in the page report) ───
// List endpoints return JDBC rows, so their keys are the SQL column labels (snake_case).
// Dashboard, infrastructure and jobs endpoints return Java maps/records (camelCase).

interface PlatformDashboard {
  organizations: number; activeSubscriptions: number; trialing: number; users: number; ordersProcessed: number; documentsProcessed: number;
  mrrInr: number; mrrUsd: number; aiSpendUsd: number; aiTokens: number;
  byPlan: Array<{ plan: string; organizations: number }>;
  signupsByMonth: Array<{ month: string; organizations: number }>;
  topOrganizations: Array<{ name: string; slug: string; orders: number; users: number }>;
}
interface PlatformOrg {
  id: string; name: string; slug: string; industry: string; country?: string | null; currency: string; is_demo: boolean; created_at: string; onboarded: boolean;
  plan?: string | null; subscription_status?: string | null; orders: number; members: number;
}
interface PlatformOrgDetail { id: string; name: string; slug: string; industry: string; country?: string | null; currency: string; created_at: string; members: Array<{ name: string; email: string; role: string; status: string }>; subscription: { status: string; planId: string; billingCycle: string } | null }
interface PlatformSubscription { organization: string; plan: string; status: string; billing_cycle: string; current_period_end: string; cancel_at_period_end: boolean }
interface PlatformPayment { invoice_number: string; organization: string; amount: number; currency: string; status: string; due_date: string; paid_at?: string | null }
interface PlatformUser { id: string; name: string; email: string; status: string; is_platform_admin: boolean; last_login_at?: string | null; created_at: string; organizations: number }
interface AiUsage { organization: string; provider: string; model: string; calls: number; tokens: number; cost_usd: number; success_pct: number }
interface Infrastructure { heapUsedMb: number; heapMaxMb: number; processors: number; activeThreads: number; database: string; uptimeSeconds: number }
interface JobRow { jobType: string; status: string; startedAt: string; finishedAt?: string | null; result?: string | null; error?: string | null }
interface SupportTicket { id: string; organization: string; subject: string; status: string; priority: string; created_at: string }
interface PlatformAudit { created_at: string; organization: string; actor_name?: string | null; action: string; entity_type: string; entity_label?: string | null; ip_address?: string | null }

/** Plan codes seeded by the platform migrations (PlanRepository.findByCode). */
const PLAN_CODES = ['FREE', 'STARTER', 'PROFESSIONAL', 'BUSINESS', 'ENTERPRISE'];
const SUBSCRIPTION_STATUSES = ['TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED'];
/** Account and ticket values are stored upper-cased as sent; these are the values the backend compares against. */
const USER_STATUSES: Array<[string, string]> = [['ACTIVE', 'Active — can sign in'], ['INACTIVE', 'Inactive — sign-in blocked']];
const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
const TICKET_PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

const withKey = <T,>(rows: T[], prefix: string) => rows.map((r, i) => ({ ...r, id: `${prefix}-${i}` }));
const humanDuration = (secs: number) => (secs >= 86400 ? `${Math.floor(secs / 86400)}d ${Math.floor((secs % 86400) / 3600)}h` : secs >= 3600 ? `${Math.floor(secs / 3600)}h ${Math.floor((secs % 3600) / 60)}m` : `${Math.floor(secs / 60)}m`);

export default function AdminConsole() {
  const { user } = useAuth();
  const [tab, setTab] = useState('overview');

  if (!user?.isPlatformAdmin) {
    return (
      <div>
        <PageHeader title="Platform Console" />
        <div className="card">
          <EmptyState icon={<ShieldOff className="h-6 w-6" />} title="Forbidden" description="The platform console is restricted to RevCheck platform administrators. If you believe you should have access, contact the platform team." action={<Link to="/dashboard" className="inline-flex items-center gap-2 bg-white px-3.5 py-2 text-[13.5px] font-semibold text-black transition hover:bg-brand-600 hover:text-white">Back to dashboard <ArrowRight className="h-4 w-4" /></Link>} />
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Platform Console" subtitle="Operations across every tenant organisation: subscriptions, payments, accounts, infrastructure and platform settings. Every change here is written to the platform audit log." />
      <Tabs value={tab} onChange={setTab}>
        <Tab id="overview" label="Overview" />
        <Tab id="organizations" label="Organizations" />
        <Tab id="subscriptions" label="Subscriptions" />
        <Tab id="payments" label="Payments" />
        <Tab id="users" label="Users" />
        <Tab id="ai" label="AI usage" />
        <Tab id="infrastructure" label="Infrastructure" />
        <Tab id="jobs" label="Jobs" />
        <Tab id="support" label="Support" />
        <Tab id="audit" label="Audit logs" />
        <Tab id="settings" label="Settings" />
      </Tabs>
      <div className="mt-4">
        {tab === 'overview' && <OverviewTab />}
        {tab === 'organizations' && <OrganizationsTab />}
        {tab === 'subscriptions' && <SubscriptionsTab />}
        {tab === 'payments' && <PaymentsTab />}
        {tab === 'users' && <UsersTab />}
        {tab === 'ai' && <AiTab />}
        {tab === 'infrastructure' && <InfrastructureTab />}
        {tab === 'jobs' && <JobsTab />}
        {tab === 'support' && <SupportTab />}
        {tab === 'audit' && <AuditTab />}
        {tab === 'settings' && <SettingsTab />}
      </div>
    </div>
  );
}

/** Standard wrapper for a single platform endpoint. */
function usePlatform<T>(path: string) {
  return useQuery({ queryKey: ['platform', path], queryFn: () => api.get<T>(path) });
}
function TabState<T>({ q, children }: { q: { data?: { data: T }; error: Error | null; isFetching: boolean; refetch: () => unknown }; children: (data: T) => React.ReactNode }) {
  if (q.error) return <ErrorState message={q.error.message} onRetry={() => void q.refetch()} />;
  if (!q.data) return <LoadingBlock />;
  return <>{children(q.data.data)}</>;
}

// ─── Overview ───────────────────────────────────────────────────────────────

function OverviewTab() {
  const q = usePlatform<PlatformDashboard>('/platform/dashboard');
  const d = q.data?.data;
  return (
    <TabState q={q}>
      {() => d && (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
            <StatCard label="Organizations" value={fmtNum(d.organizations)} sub={`${fmtNum(d.activeSubscriptions)} active · ${fmtNum(d.trialing)} trialing`} icon={<Building2 className="h-4 w-4" />} />
            <StatCard label="Users" value={fmtNum(d.users)} sub="Across all organizations" icon={<Users className="h-4 w-4" />} />
            <StatCard label="Orders processed" value={fmtNum(d.ordersProcessed)} sub={`${fmtNum(d.documentsProcessed)} documents`} icon={<CheckSquare className="h-4 w-4" />} />
            <StatCard label="Paid revenue (INR)" value={fmtMoney(d.mrrInr, 'INR')} sub={`${fmtMoney(d.mrrUsd, 'USD')} in USD`} tone="success" icon={<CreditCard className="h-4 w-4" />} />
            <StatCard label="AI spend (USD)" value={fmtMoney(d.aiSpendUsd, 'USD')} sub={`${fmtCompact(d.aiTokens)} tokens`} tone="info" icon={<Bot className="h-4 w-4" />} />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="card lg:col-span-2">
              <div className="px-6 pt-5">
                <h3 className="text-[16.5px] font-semibold tracking-[-0.01em] text-slate-100">Organization sign-ups by month</h3>
                <p className="mt-0.5 text-[12px] text-slate-500">New organizations, all time</p>
              </div>
              <div className="h-[240px] px-2 pb-4 pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d.signupsByMonth} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} dy={6} tickFormatter={(v) => shortMonth(String(v))} />
                    <YAxis tick={axisTick} axisLine={false} tickLine={false} width={34} allowDecimals={false} />
                    <Tooltip {...chartTooltip} formatter={(v) => [fmtNum(Number(v)), 'Organizations']} labelFormatter={(l) => shortMonth(String(l))} />
                    <Bar dataKey="organizations" fill={COLORS.violet} radius={[0, 0, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="card px-6 pb-6 pt-5">
              <h3 className="text-[16.5px] font-semibold tracking-[-0.01em] text-slate-100">Organizations by plan</h3>
              <p className="mt-0.5 text-[12px] text-slate-500">Current subscription plan</p>
              <div className="pt-4"><BarList items={d.byPlan.map((p) => ({ key: p.plan, label: titleCaseRole(p.plan), value: p.organizations, tone: COLORS.brand }))} format={(v) => `${fmtNum(v)}`} /></div>
            </div>
          </div>

          <div className="card mt-4 px-6 pb-6 pt-5">
            <h3 className="text-[16.5px] font-semibold tracking-[-0.01em] text-slate-100">Most active organizations</h3>
            <p className="mt-0.5 text-[12px] text-slate-500">By purchase orders created</p>
            <div className="pt-4"><BarList items={d.topOrganizations.map((o) => ({ key: o.slug, label: o.name, sub: `${fmtNum(o.users)} users · ${o.slug}`, value: o.orders, tone: COLORS.sky }))} format={(v) => `${fmtNum(v)} orders`} /></div>
          </div>
        </>
      )}
    </TabState>
  );
}

// ─── Organizations ──────────────────────────────────────────────────────────

function OrganizationsTab() {
  const list = useList<PlatformOrg>('/platform/organizations', {}, 50);
  const [selected, setSelected] = useState<PlatformOrg | null>(null);
  const detail = useQuery({ queryKey: ['platform', 'organizations', selected?.id], queryFn: () => api.get<PlatformOrgDetail>(`/platform/organizations/${selected!.id}`), enabled: Boolean(selected) });
  const [planModal, setPlanModal] = useState(false);

  const setPlan = useAction((b: { plan: string; status?: string }) => api.post<null>(`/platform/organizations/${selected!.id}/plan`, b), {
    success: 'Plan updated for the organization.', invalidate: ['platform', '/platform'],
    onError: () => setPlanModal(false),
  });

  const columns: Array<Column<PlatformOrg>> = [
    { key: 'name', header: 'Organization', render: (o) => (<div className="min-w-0"><p className="flex items-center gap-2 font-medium text-slate-100">{o.name}{o.is_demo && <Badge className="bg-brand-500/10 text-brand-300 ring-brand-400/25">Demo</Badge>}</p><p className="font-mono text-[11.5px] text-slate-500">{o.slug}</p></div>) },
    { key: 'industry', header: 'Industry', render: (o) => <span className="text-slate-300">{titleCaseRole(o.industry)}</span> },
    { key: 'plan', header: 'Plan', render: (o) => (o.plan ? <span className="text-slate-200">{titleCaseRole(o.plan)}</span> : <span className="text-slate-600">No subscription</span>) },
    { key: 'subscription_status', header: 'Subscription', render: (o) => (o.subscription_status ? <StatusBadge status={o.subscription_status} /> : '—') },
    { key: 'orders', header: 'Orders', align: 'right', render: (o) => <span className="tabular">{fmtNum(o.orders)}</span> },
    { key: 'members', header: 'Members', align: 'right', render: (o) => <span className="tabular">{fmtNum(o.members)}</span> },
    { key: 'onboarded', header: 'Onboarded', render: (o) => (o.onboarded ? <Badge className="bg-emerald-500/10 text-emerald-300 ring-emerald-400/25">Complete</Badge> : <Badge className="bg-amber-500/10 text-amber-300 ring-amber-400/25">Pending</Badge>) },
    { key: 'created_at', header: 'Created', render: (o) => <span className="text-slate-400">{fmtDate(o.created_at)}</span> },
  ];

  return (
    <>
      <FilterBar>
        <SearchInput value={list.q} onChange={(v) => { list.setQ(v); list.setPage(1); }} placeholder="Search by name or slug…" className="w-full sm:w-80" />
      </FilterBar>
      {list.error ? <ErrorState message={list.error} onRetry={() => void list.refetch()} /> : !list.rows ? <LoadingBlock label="Loading organizations…" /> : (
        <DataTable columns={columns} rows={list.rows} meta={list.meta} loading={list.loading} onPage={(p) => list.setPage(p)} onRowClick={setSelected} dense emptyTitle="No organizations match." />
      )}

      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.name ?? ''} subtitle={selected ? <span className="font-mono text-[12px]">{selected.slug}</span> : undefined} wide>
        {selected && (detail.error ? <ErrorState message={detail.error.message} onRetry={() => void detail.refetch()} /> : !detail.data ? <LoadingBlock label="Loading organization…" /> : (
          <div className="space-y-5">
            <KeyValue items={[
              { label: 'Industry', value: titleCaseRole(detail.data.data.industry) },
              { label: 'Country', value: detail.data.data.country ?? '—' },
              { label: 'Currency', value: detail.data.data.currency },
              { label: 'Created', value: fmtDateTime(detail.data.data.created_at) },
              { label: 'Plan', value: selected.plan ? titleCaseRole(selected.plan) : 'No subscription' },
              { label: 'Subscription', value: selected.subscription_status ? <StatusBadge status={selected.subscription_status} /> : '—' },
              { label: 'Purchase orders', value: fmtNum(selected.orders) },
              { label: 'Onboarding', value: selected.onboarded ? 'Complete' : 'Pending' },
            ]} />
            <div className="flex items-center justify-between gap-3 border border-white/[0.08] bg-white/[0.02] px-4 py-3">
              <div><p className="text-[13px] font-medium text-slate-200">Subscription plan</p><p className="text-[12px] text-slate-500">Changing the plan here bypasses self-serve billing and is audit-logged.</p></div>
              <Button size="sm" onClick={() => setPlanModal(true)}>Change plan</Button>
            </div>
            <div>
              <p className="section-label mb-2">Members ({detail.data.data.members.length})</p>
              <ul className="divide-y divide-white/[0.04] border border-white/[0.08]">
                {detail.data.data.members.map((m, i) => (
                  <li key={`${m.email}-${i}`} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                    <span className="min-w-0 flex-1 truncate text-slate-200">{m.name} <span className="text-slate-500">· {m.email}</span></span>
                    <span className="text-[12px] text-slate-400">{titleCaseRole(m.role)}</span>
                    <StatusBadge status={m.status} />
                  </li>
                ))}
                {!detail.data.data.members.length && <li className="px-3 py-4 text-center text-[12.5px] text-slate-500">No members.</li>}
              </ul>
            </div>
          </div>
        ))}
      </Drawer>

      <PlanModal open={planModal} org={selected} loading={setPlan.loading} onClose={() => setPlanModal(false)} onSave={(b) => setPlan.run(b)} />
    </>
  );
}

function PlanModal({ open, org, loading, onClose, onSave }: { open: boolean; org: PlatformOrg | null; loading: boolean; onClose: () => void; onSave: (b: { plan: string; status?: string }) => Promise<unknown> }) {
  const [form, setForm] = useState<{ plan: string; status: string }>({ plan: '', status: '' });
  const effective = { plan: form.plan || org?.plan || 'FREE', status: form.status };
  const reset = () => setForm({ plan: '', status: '' });
  return (
    <Modal open={open} onClose={() => { onClose(); reset(); }} title="Set subscription plan" description={org?.name}
      footer={<><Button variant="secondary" onClick={() => { onClose(); reset(); }}>Cancel</Button><Button loading={loading} onClick={async () => { if ((await onSave(effective)) !== undefined) { onClose(); reset(); } }}>Apply plan</Button></>}>
      <div className="space-y-4">
        <Field label="Plan"><Select value={effective.plan} onChange={(e) => setForm({ ...form, plan: e.target.value })}>{PLAN_CODES.map((p) => <option key={p} value={p}>{p === 'FREE' ? 'Free evaluation' : titleCaseRole(p)}</option>)}</Select></Field>
        <Field label="Subscription status" hint="Leave unchanged to keep the current status."><Select value={effective.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="">Keep current</option>{SUBSCRIPTION_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select></Field>
        <p className="text-[12px] leading-relaxed text-slate-500">The plan is applied immediately; no invoice is raised and the organization is not notified by this action.</p>
      </div>
    </Modal>
  );
}

// ─── Subscriptions / Payments ───────────────────────────────────────────────

function SubscriptionsTab() {
  const q = usePlatform<PlatformSubscription[]>('/platform/subscriptions');
  const columns: Array<Column<PlatformSubscription & { id: string }>> = [
    { key: 'organization', header: 'Organization', render: (s) => <span className="font-medium text-slate-100">{s.organization}</span> },
    { key: 'plan', header: 'Plan', render: (s) => titleCaseRole(s.plan) },
    { key: 'status', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
    { key: 'billing_cycle', header: 'Cycle', render: (s) => <span className="capitalize">{s.billing_cycle.toLowerCase()}</span> },
    { key: 'current_period_end', header: 'Period ends', render: (s) => fmtDate(s.current_period_end) },
    { key: 'cancel_at_period_end', header: 'Cancels at period end', render: (s) => (s.cancel_at_period_end ? <Badge className="bg-rose-500/10 text-rose-300 ring-rose-400/25">Yes</Badge> : <span className="text-slate-600">No</span>) },
  ];
  return <TabState q={q}>{(rows) => <DataTable dense columns={columns} rows={withKey(rows, 'sub')} emptyTitle="No subscriptions." />}</TabState>;
}

function PaymentsTab() {
  const q = usePlatform<PlatformPayment[]>('/platform/payments');
  const totals = useMemo(() => {
    const byCurrency = new Map<string, number>();
    (q.data?.data ?? []).filter((p) => p.status === 'PAID').forEach((p) => byCurrency.set(p.currency, (byCurrency.get(p.currency) ?? 0) + Number(p.amount)));
    return [...byCurrency.entries()];
  }, [q.data]);
  const columns: Array<Column<PlatformPayment & { id: string }>> = [
    { key: 'invoice_number', header: 'Invoice', render: (p) => <span className="font-mono text-[12.5px] text-slate-100">{p.invoice_number}</span> },
    { key: 'organization', header: 'Organization', render: (p) => <span className="text-slate-200">{p.organization}</span> },
    { key: 'amount', header: 'Amount', align: 'right', render: (p) => <span className="font-semibold text-slate-100">{fmtMoney(p.amount, p.currency)}</span> },
    { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
    { key: 'due_date', header: 'Due', render: (p) => fmtDate(p.due_date) },
    { key: 'paid_at', header: 'Paid', render: (p) => (p.paid_at ? fmtDateTime(p.paid_at) : <span className="text-slate-600">—</span>) },
  ];
  return (
    <TabState q={q}>
      {(rows) => (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {totals.map(([cur, sum]) => <StatCard key={cur} label={`Paid (${cur})`} value={fmtMoney(sum, cur)} tone="success" icon={<CreditCard className="h-4 w-4" />} />)}
            {totals.length === 0 && <div className="alert-info col-span-2 lg:col-span-4">No paid invoices yet.</div>}
          </div>
          <DataTable dense columns={columns} rows={withKey(rows, 'pay')} emptyTitle="No billing records." emptyDescription="The 500 most recent invoices across all organizations appear here." />
        </>
      )}
    </TabState>
  );
}

// ─── Users ──────────────────────────────────────────────────────────────────

function UsersTab() {
  const list = useList<PlatformUser>('/platform/users', {}, 50);
  const [editing, setEditing] = useState<PlatformUser | null>(null);
  const setStatus = useAction((b: { id: string; status: string }) => api.post<null>(`/platform/users/${b.id}/status`, { status: b.status }), {
    success: 'Account status updated.', invalidate: ['platform', '/platform'],
  });

  const columns: Array<Column<PlatformUser>> = [
    { key: 'name', header: 'User', render: (u) => (<div className="min-w-0"><p className="flex items-center gap-2 font-medium text-slate-100">{u.name}{u.is_platform_admin && <Badge className="bg-brand-500/10 text-brand-300 ring-brand-400/25">Platform admin</Badge>}</p><p className="text-[12px] text-slate-500">{u.email}</p></div>) },
    { key: 'status', header: 'Status', render: (u) => <StatusBadge status={u.status} /> },
    { key: 'organizations', header: 'Organizations', align: 'right', render: (u) => <span className="tabular">{fmtNum(u.organizations)}</span> },
    { key: 'last_login_at', header: 'Last sign-in', render: (u) => (u.last_login_at ? fmtAgo(u.last_login_at) : <span className="text-slate-600">Never</span>) },
    { key: 'created_at', header: 'Joined', render: (u) => fmtDate(u.created_at) },
    { key: 'actions', header: '', align: 'right', render: (u) => <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setEditing(u); }} disabled={u.is_platform_admin} title={u.is_platform_admin ? 'Platform administrator accounts are managed by the platform team' : 'Change account status'}><Lock className="h-3.5 w-3.5" />Status</Button> },
  ];

  return (
    <>
      <FilterBar><SearchInput value={list.q} onChange={(v) => { list.setQ(v); list.setPage(1); }} placeholder="Search by name or email…" className="w-full sm:w-80" /></FilterBar>
      {list.error ? <ErrorState message={list.error} onRetry={() => void list.refetch()} /> : !list.rows ? <LoadingBlock label="Loading users…" /> : (
        <DataTable columns={columns} rows={list.rows} meta={list.meta} loading={list.loading} onPage={(p) => list.setPage(p)} dense emptyTitle="No users match." />
      )}
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Set account status" description={editing?.email}
        footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button variant="danger" loading={setStatus.loading} onClick={async () => { if ((await setStatus.run({ id: editing!.id, status: editing!.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE' })) !== undefined) setEditing(null); }}>{editing?.status === 'ACTIVE' ? 'Deactivate account' : 'Reactivate account'}</Button></>}>
        {editing && (
          <div className="space-y-3 text-[13px] leading-relaxed text-slate-400">
            <p>{editing.status === 'ACTIVE' ? <><strong className="text-slate-200">Deactivate {editing.name}?</strong> They will be blocked from signing in to all {fmtNum(editing.organizations)} organization(s) they belong to. Their records are kept.</> : <><strong className="text-slate-200">Reactivate {editing.name}?</strong> They will be able to sign in again with their existing credentials.</>}</p>
            <p className="text-[12px] text-slate-500">Status values recognised by the backend: {USER_STATUSES.map(([v]) => v).join(', ')}.</p>
          </div>
        )}
      </Modal>
    </>
  );
}

// ─── AI usage ───────────────────────────────────────────────────────────────

function AiTab() {
  const q = usePlatform<AiUsage[]>('/platform/ai-usage');
  const totals = useMemo(() => (q.data?.data ?? []).reduce((acc, r) => ({ calls: acc.calls + Number(r.calls), tokens: acc.tokens + Number(r.tokens), cost: acc.cost + Number(r.cost_usd) }), { calls: 0, tokens: 0, cost: 0 }), [q.data]);
  const columns: Array<Column<AiUsage & { id: string }>> = [
    { key: 'organization', header: 'Organization', render: (r) => <span className="text-slate-200">{r.organization}</span> },
    { key: 'model', header: 'Model', render: (r) => <span className="font-mono text-[12px] text-slate-300">{r.provider} / {r.model}</span> },
    { key: 'calls', header: 'Calls', align: 'right', render: (r) => <span className="tabular">{fmtNum(Number(r.calls))}</span> },
    { key: 'tokens', header: 'Tokens', align: 'right', render: (r) => <span className="tabular">{fmtNum(Number(r.tokens))}</span> },
    { key: 'success_pct', header: 'Success', align: 'right', render: (r) => <span className={`tabular ${Number(r.success_pct) < 95 ? 'text-amber-300' : 'text-slate-200'}`}>{fmtPct(Number(r.success_pct), 1)}</span> },
    { key: 'cost_usd', header: 'Cost (USD)', align: 'right', render: (r) => <span className="tabular font-semibold text-slate-100">{fmtMoney(Number(r.cost_usd), 'USD')}</span> },
  ];
  return (
    <TabState q={q}>
      {(rows) => (
        <>
          <div className="grid grid-cols-3 gap-3">
            <StatCard label="Calls" value={fmtNum(totals.calls)} icon={<Bot className="h-4 w-4" />} />
            <StatCard label="Tokens" value={fmtCompact(totals.tokens)} icon={<BarChart3 className="h-4 w-4" />} />
            <StatCard label="Total cost (USD)" value={fmtMoney(totals.cost, 'USD')} tone="info" icon={<Gauge className="h-4 w-4" />} />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="card px-6 pb-6 pt-5 lg:col-span-2">
              <h3 className="text-[16.5px] font-semibold tracking-[-0.01em] text-slate-100">Spend by model and organization</h3>
              <p className="mt-0.5 text-[12px] text-slate-500">Accumulated provider cost in USD</p>
              <div className="pt-4"><BarList items={rows.slice(0, 10).map((r, i) => ({ key: `${r.organization}-${r.model}-${i}`, label: `${r.organization}`, sub: `${r.provider} / ${r.model}`, value: Number(r.cost_usd), tone: COLORS.brand }))} format={(v) => `$${fmtCompact(v)}`} /></div>
            </div>
            <DataTable dense columns={columns} rows={withKey(rows, 'ai')} />
          </div>
        </>
      )}
    </TabState>
  );
}

// ─── Infrastructure / Jobs ──────────────────────────────────────────────────

function InfrastructureTab() {
  const q = usePlatform<Infrastructure>('/platform/infrastructure');
  return (
    <TabState q={q}>
      {(i) => (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Processors" value={fmtNum(i.processors)} sub={`${fmtNum(i.activeThreads)} active threads`} icon={<Server className="h-4 w-4" />} />
            <StatCard label="Heap used" value={`${fmtNum(i.heapUsedMb)} MB`} sub={`of ${fmtNum(i.heapMaxMb)} MB max`} tone={i.heapMaxMb > 0 && i.heapUsedMb / i.heapMaxMb > 0.8 ? 'warning' : 'default'} icon={<Cpu className="h-4 w-4" />} />
            <StatCard label="Uptime" value={humanDuration(i.uptimeSeconds)} sub="Application process" icon={<Activity className="h-4 w-4" />} />
            <StatCard label="Database" value={<span className="text-[13px]">{i.database}</span>} sub="Reported server version" icon={<Database className="h-4 w-4" />} />
          </div>
          <div className="card mt-4 p-6">
            <p className="section-label mb-2">JVM heap</p>
            <ProgressBar value={i.heapMaxMb > 0 ? (i.heapUsedMb / i.heapMaxMb) * 100 : 0} tone={i.heapMaxMb > 0 && i.heapUsedMb / i.heapMaxMb > 0.8 ? 'warning' : 'brand'} label={i.heapMaxMb > 0 ? fmtPct((i.heapUsedMb / i.heapMaxMb) * 100, 1) : undefined} />
            <p className="mt-3 text-[12px] text-slate-500">Snapshot taken when this tab loaded. <button className="font-medium text-brand-300 hover:text-brand-200" onClick={() => void q.refetch()}>Refresh</button></p>
          </div>
        </>
      )}
    </TabState>
  );
}

function JobsTab() {
  const q = usePlatform<JobRow[]>('/platform/jobs');
  const columns: Array<Column<JobRow & { id: string }>> = [
    { key: 'jobType', header: 'Job', render: (j) => <span className="text-slate-200">{titleCaseRole(j.jobType)}</span> },
    { key: 'status', header: 'Status', render: (j) => <StatusBadge status={j.status} /> },
    { key: 'startedAt', header: 'Started', render: (j) => <span className="tabular text-slate-400">{fmtDateTime(j.startedAt)}</span> },
    { key: 'finishedAt', header: 'Duration', render: (j) => (j.finishedAt ? <span className="tabular">{Math.max(0, new Date(j.finishedAt).getTime() - new Date(j.startedAt).getTime())} ms</span> : <span className="text-slate-500">Running</span>) },
    { key: 'result', header: 'Result', render: (j) => <span className="block max-w-sm truncate text-[12px] text-slate-400" title={j.result ?? undefined}>{j.result ?? '—'}</span> },
    { key: 'error', header: 'Error', render: (j) => (j.error ? <span className="block max-w-sm truncate text-[12px] text-rose-300" title={j.error}>{j.error}</span> : <span className="text-slate-600">—</span>) },
  ];
  return <TabState q={q}>{(rows) => <DataTable dense columns={columns} rows={withKey(rows, 'job')} emptyTitle="No job runs recorded." emptyDescription="The 50 most recent background jobs appear here." />}</TabState>;
}

// ─── Support ────────────────────────────────────────────────────────────────

function SupportTab() {
  const q = usePlatform<SupportTicket[]>('/platform/support');
  const [editing, setEditing] = useState<SupportTicket | null>(null);
  const update = useAction((b: { id: string; status: string; priority?: string }) => api.post<null>(`/platform/support/${b.id}/status`, { status: b.status, priority: b.priority }), {
    success: 'Ticket updated.', invalidate: ['platform', '/platform'],
  });
  const columns: Array<Column<SupportTicket>> = [
    { key: 'subject', header: 'Subject', render: (t) => <span className="font-medium text-slate-100">{t.subject}</span> },
    { key: 'organization', header: 'Organization', render: (t) => <span className="text-slate-300">{t.organization}</span> },
    { key: 'status', header: 'Status', render: (t) => <StatusBadge status={t.status} /> },
    { key: 'priority', header: 'Priority', render: (t) => <Badge className={t.priority === 'URGENT' || t.priority === 'HIGH' ? 'bg-rose-500/10 text-rose-300 ring-rose-400/25' : 'bg-white/[0.04] text-slate-300 ring-white/10'}>{titleCaseRole(t.priority)}</Badge> },
    { key: 'created_at', header: 'Opened', render: (t) => fmtDateTime(t.created_at) },
    { key: 'actions', header: '', align: 'right', render: (t) => <Button size="sm" variant="ghost" onClick={() => setEditing(t)}><LifeBuoy className="h-3.5 w-3.5" />Update</Button> },
  ];
  return (
    <TabState q={q}>
      {(rows) => (
        <>
          <DataTable dense columns={columns} rows={rows} emptyTitle="No support tickets." />
          <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Update ticket" description={editing?.subject}
            footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button loading={update.loading} onClick={async () => { if (editing && (await update.run({ id: editing.id, status: editing.status, priority: editing.priority })) !== undefined) setEditing(null); }}>Save</Button></>}>
            {editing && (
              <div className="space-y-4">
                <Field label="Status"><Select value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>{!TICKET_STATUSES.includes(editing.status) && <option value={editing.status}>{editing.status}</option>}{TICKET_STATUSES.map((s) => <option key={s} value={s}>{titleCaseRole(s)}</option>)}</Select></Field>
                <Field label="Priority"><Select value={editing.priority} onChange={(e) => setEditing({ ...editing, priority: e.target.value })}>{!TICKET_PRIORITIES.includes(editing.priority) && <option value={editing.priority}>{editing.priority}</option>}{TICKET_PRIORITIES.map((p) => <option key={p} value={p}>{titleCaseRole(p)}</option>)}</Select></Field>
                <p className="text-[12px] text-slate-500">Opened {fmtDateTime(editing.created_at)} by {editing.organization}.</p>
              </div>
            )}
          </Modal>
        </>
      )}
    </TabState>
  );
}

// ─── Audit logs ─────────────────────────────────────────────────────────────

function AuditTab() {
  const q = usePlatform<PlatformAudit[]>('/platform/audit-logs');
  const [search, setSearch] = useState('');
  const rows = useMemo(() => {
    const all = q.data?.data ?? [];
    const s = search.trim().toLowerCase();
    return s ? all.filter((r) => `${r.organization} ${r.actor_name ?? ''} ${r.action} ${r.entity_type} ${r.entity_label ?? ''}`.toLowerCase().includes(s)) : all;
  }, [q.data, search]);
  const columns: Array<Column<PlatformAudit & { id: string }>> = [
    { key: 'created_at', header: 'Time', render: (r) => <span className="tabular text-slate-400">{fmtDateTime(r.created_at)}</span> },
    { key: 'organization', header: 'Organization', render: (r) => <span className="text-slate-200">{r.organization}</span> },
    { key: 'actor_name', header: 'Actor', render: (r) => <span className="text-slate-300">{r.actor_name ?? '—'}</span> },
    { key: 'action', header: 'Action', render: (r) => (<div><p className="font-medium text-slate-100">{humanize(r.action)}</p><p className="font-mono text-[11px] text-slate-500">{r.action}</p></div>) },
    { key: 'entity_type', header: 'Record', render: (r) => (<div><p className="max-w-sm truncate text-slate-200">{r.entity_label ?? '—'}</p><p className="text-[11.5px] text-slate-500">{titleCaseRole(r.entity_type)}</p></div>) },
    { key: 'ip_address', header: 'IP address', render: (r) => <span className="font-mono text-[12px] text-slate-500">{r.ip_address ?? '—'}</span> },
  ];
  return (
    <>
      <FilterBar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search organization, actor, action…" className="w-full sm:w-96" />
        <span className="text-[12px] text-slate-500">Latest 1,000 platform events · search filters this list locally</span>
      </FilterBar>
      <TabState q={q}>{() => <DataTable dense columns={columns} rows={withKey(rows, 'audit')} loading={q.isFetching} emptyTitle="No audit events match." />}</TabState>
    </>
  );
}

// ─── Settings ───────────────────────────────────────────────────────────────

function SettingsTab() {
  const q = usePlatform<Record<string, unknown>>('/platform/settings');
  const [editor, setEditor] = useState<{ isNew: boolean } | null>(null);
  const [draft, setDraft] = useState({ key: '', value: '' });
  const put = useAction((b: { key: string; value: unknown }) => api.put<Record<string, unknown>>('/platform/settings', b), {
    success: 'Platform setting saved.', invalidate: ['platform'],
  });

  const open = (key: string, isNew: boolean) => {
    const current = key ? q.data?.data?.[key] : undefined;
    setDraft({ key, value: key ? JSON.stringify(current, null, 2) : '' });
    setEditor({ isNew });
  };
  const save = async () => {
    const key = draft.key.trim();
    if (!key) return;
    let value: unknown = draft.value;
    try { value = JSON.parse(draft.value); } catch { /* plain text is stored as a JSON string */ }
    if ((await put.run({ key, value })) !== undefined) setEditor(null);
  };

  return (
    <TabState q={q}>
      {(settings) => {
        const entries = Object.entries(settings ?? {}).sort(([a], [b]) => a.localeCompare(b));
        return (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-2xl text-[12.5px] text-slate-500">Key/value settings shared by the platform runtime. Values are stored as JSON: type a number, true/false or an object and it is saved in that type — anything that is not valid JSON is saved as text.</p>
              <Button onClick={() => open('', true)}>Add setting</Button>
            </div>
            {entries.length === 0 ? (
              <div className="card"><EmptyState icon={<Lock className="h-6 w-6" />} title="No platform settings" description="No settings have been defined yet." action={<Button size="sm" onClick={() => open('', true)}>Add setting</Button>} /></div>
            ) : (
              <div className="card overflow-hidden">
                <table className="min-w-full divide-y divide-white/[0.06]">
                  <thead className="bg-white/[0.02]"><tr><th className="th">Key</th><th className="th">Value</th><th className="th text-right"></th></tr></thead>
                  <tbody className="divide-y divide-white/[0.04]">
                    {entries.map(([key, value]) => (
                      <tr key={key} className="transition hover:bg-white/[0.035]">
                        <td className="td font-mono text-[12.5px] text-slate-100">{key}</td>
                        <td className="td max-w-xl"><span className="block max-w-xl truncate font-mono text-[12px] text-slate-300" title={JSON.stringify(value)}>{JSON.stringify(value)}</span></td>
                        <td className="td text-right"><Button size="sm" variant="ghost" onClick={() => open(key, false)}>Edit</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-3 flex items-center gap-2 text-[12px] text-slate-500"><ShieldCheck className="h-3.5 w-3.5" />Changes are recorded in the platform audit log as PLATFORM_SETTING_CHANGED.</p>

            <Modal open={Boolean(editor)} onClose={() => setEditor(null)} title={editor?.isNew ? 'Add platform setting' : 'Edit platform setting'} description={editor?.isNew ? 'Keys are unique — saving an existing key overwrites its value.' : draft.key}
              footer={<><Button variant="secondary" onClick={() => setEditor(null)}>Cancel</Button><Button loading={put.loading} disabled={!draft.key.trim()} onClick={() => void save()}>Save setting</Button></>}>
              <div className="space-y-4">
                <Field label="Key" required error={draft.key.trim() ? undefined : 'A key is required.'}><Input value={draft.key} disabled={Boolean(editor && !editor.isNew)} onChange={(e) => setDraft({ ...draft, key: e.target.value })} className="font-mono text-[12.5px]" placeholder="maintenance.notice" autoFocus /></Field>
                <Field label="Value" hint='JSON where possible: 30, true, "text", {"a":1} — anything else is saved as text.'><Textarea value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} className="font-mono text-[12.5px]" placeholder='"Scheduled maintenance on Sunday"' /></Field>
              </div>
            </Modal>
          </>
        );
      }}
    </TabState>
  );
}
