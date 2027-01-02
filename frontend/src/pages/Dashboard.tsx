import { moduleFeature, usePlanUsage } from '../hooks/usePlanUsage';
import { profileFor } from '../lib/industries';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend,
} from 'recharts';
import {
  AlertTriangle, ArrowRight, Bell, Bot, CheckSquare, ClipboardList, FileSearch, GitPullRequestArrow, Receipt, ShieldCheck, Wallet, type LucideIcon,
} from 'lucide-react';
import { api } from '../api/client';
import { can, useAuth } from '../stores/auth';
import { Badge, Button, PageHeader, SectionCard, StatCard, SkeletonCards, ErrorState, StatusBadge, SeverityBadge } from '../components/ui';
import { BarList, COLORS, CATEGORY_COLOR, SEVERITY_COLOR, chartTooltip, axisTick, shortMonth } from '../components/ChartKit';
import { fmtCompact, fmtMoney, fmtNum, fmtPct, humanize, severityDot } from '../lib/format';

interface Roi { currencyReview?: boolean; verifiedRevenueRecovered: number; verifiedProfitProtected: number; avoidedExpenditure: number; hoursSaved: number; subscriptionSpend: number; grossBenefit: number; netBenefit: number; pendingVerification: number; note?: string }
interface Kpis {
  ordersAnalysed: number; totalOrderValue: number; ordersAwaitingVerification: number; ordersApproved: number; ordersWithCritical: number; financialExposure: number;
  byCurrency?: Array<{currency:string;amount:number;exposure:number}>;
  pendingCommercialChanges: number; unbilledAdditionalWork: number | null; unbilledByCurrency: Array<{currency: string; amount: number; cost: number; contribution: number}>; verifiedRevenueRecovered: number; verifiedProfitProtected: number; averageOrderMarginPct: number;
  averageVerificationMinutes: number; pendingApprovals: number; aiSuccessRatePct: number; extractionOutcomes: {succeeded: number; finished: number}; subscriptionRoi: Roi;
}
interface DashboardData {
  kpis: Kpis;
  exposureTrend: Array<{ month: string; exposure: number; findings: number }>;
  marginTrend: Array<{ month: string; expected: number; actual: number }>;
  discrepancyCategories: Array<{ category: string; count: number }>;
  discrepancySeverity: Array<{ severity: string; count: number }>;
  customerExposure: Array<{ customer: string; exposure: number; findings: number }>;
  recoveryTrend: Array<{ month: string; recovered: number }>;
  departmentActions: Array<{ department: string; pending: number }>;
  orderTrend: Array<{ month: string; orders: number; value: number }>;
  highRiskOrders: Array<{ id: string; number: string; risk_level: string; status: string; total: number; currency: string; customer: string; open_findings: number }>;
  recentActivity: Array<{ action: string; entity_type: string; entity_label: string; created_at: string }>;
  upcomingDeliveries: Array<{ id: string; number: string; delivery_date: string; customer: string; total: number; currency: string }>;
  frequentSpecChanges: Array<{ field_name: string; count: number }>;
  orderStatusCounts: Array<{ status: string; count: number }>;
}

export default function Dashboard() {
  const [expanded, setExpanded] = useState(false);
  const navigate = useNavigate();
  const { user } = useAuth();
  const usage = usePlanUsage();
  const sector = profileFor(user?.organization?.industry);
  const currency = user?.organization?.currency ?? 'INR';
  const q = useQuery({ queryKey: ['dashboard', user?.organizationId], staleTime: 0, queryFn: () => api.get<DashboardData>('/dashboard') });
  const d = q.data?.data;
  const k = d?.kpis;

  const access = (path: string, permission: string) => {
    const feature = moduleFeature[path.split('?')[0]];
    return can(user?.permissions, permission) && (!feature || !!usage?.features.includes(feature));
  };
  const destination = (path: string, permission: string) =>
    access(path, permission) ? () => navigate(path) : undefined;
  const steps = [
    ['Customer', '/customers', 'customers:read'],
    ['Quotation', '/quotations', 'quotations:read'],
    ['Purchase order', '/orders', 'orders:read'],
    ['Findings', '/discrepancies', 'discrepancies:read'],
    ['Changes', '/change-requests', 'changes:read'],
    ['Invoices', '/invoices', 'recovery:read'],
  ].filter(([, path, permission]) => access(path, permission));
  const firstOrder = k?.ordersAnalysed === 0;
  const attention = k ? [
    { label: 'Orders with critical findings', detail: 'Review before production', count: k.ordersWithCritical, permission: 'orders:read', to: '/orders?risk=CRITICAL', tone: 'bg-rose-400', chip: 'bg-rose-500/15 text-rose-300 ring-rose-400/30' },
    { label: 'Orders awaiting verification', detail: 'Compare with the approved quote', count: k.ordersAwaitingVerification, permission: 'orders:read', to: '/orders?verification=PENDING', tone: 'bg-amber-400', chip: 'bg-amber-500/10 text-amber-300 ring-amber-400/25' },
    { label: 'Commercial changes pending', detail: 'Check costs and customer decisions', count: k.pendingCommercialChanges, permission: 'changes:read', to: '/change-requests', tone: 'bg-orange-400', chip: 'bg-orange-500/10 text-orange-300 ring-orange-400/25' },
    { label: 'Approvals pending', detail: 'Review approval requests', count: k.pendingApprovals, permission: 'approvals:read', to: '/approvals', tone: 'bg-sky-400', chip: 'bg-sky-500/10 text-sky-300 ring-sky-400/25' },
  ].filter((a) => a.count > 0 && access(a.to, a.permission)) : [];

  return (
    <div className="desk">
      <PageHeader
        title={sector.name + " dashboard"}
        subtitle={user?.organization ? `${user.organization.name} · ${currency} · No currency conversion` : undefined}
        actions={(
          <>
            <a href="/assets/RevCheck-Start-Here.html" target="_blank" rel="noopener noreferrer" className="self-center text-sm font-medium text-brand-400 underline underline-offset-4">First order guide</a>
            {can(user?.permissions, 'documents:write') && <Button variant="secondary" onClick={()=>navigate('/documents?upload=1')}><FileSearch size={16}/> Upload documents</Button>}
            {can(user?.permissions, 'orders:write') && <Button onClick={()=>navigate('/orders/new')}>New purchase order</Button>}
          </>
        )}
      />

      {k?.byCurrency?.some(row => row.currency !== currency) && <section className="card mb-4 p-4" aria-label="Currency breakdown">
        <h2 className="font-semibold">Order totals by currency</h2>
        <p className="text-sm">Money charts and headline order amounts use {currency} only. Counts include all currencies.</p>
        {k.byCurrency.map(row => <p key={row.currency} className="mt-2 text-sm">{row.currency} · Orders {fmtMoney(row.amount, row.currency)} · Exposure {fmtMoney(row.exposure, row.currency)}</p>)}
      </section>}
      <section className="card mb-5 p-4 sm:p-5" aria-label="Order workflow">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <div>
          <h2 className="mb-1 text-base font-semibold">{firstOrder ? 'Your first order' : 'Order workflow'}</h2>
          <p className="text-slate-400">{sector.check}</p>
          {usage?.plan && can(user?.permissions, 'subscription:read') && (
            <Link className="mt-1 inline-block text-xs text-slate-400 hover:underline" to="/settings/subscription">
              {humanize(usage.plan)} · {usage.ordersUsed}{usage.ordersIncluded ? ' / ' + usage.ordersIncluded : ''} orders {usage.period === 'TOTAL' ? 'in evaluation' : 'this month'}{usage.trialDaysLeft != null && (usage.trialDaysLeft ? ' · Trial ends ' + new Date(usage.trialEndsAt!).toLocaleDateString() + ' · ' + usage.trialDaysLeft + (usage.trialDaysLeft === 1 ? ' day left' : ' days left') : ' · Trial ended')} · Manage plan
            </Link>
          )}
        </div>
        {can(user?.permissions, 'reports:read') && <button className="font-medium underline" onClick={() => navigate('/reports?view=' + sector.report)}>{sector.insight} →</button>}
        </div>
        {steps.length > 0 && <ol className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3 xl:flex">
          {steps.map(([label, path], i) => <li key={path} className="flex-1">
            <Link to={path} className="flex h-full items-center gap-2 rounded-lg border border-slate-500/25 px-3 py-2 text-[13px] font-medium transition hover:border-brand-400 hover:bg-brand-500/10">
              <span className="text-xs tabular-nums text-brand-300">{String(i+1).padStart(2,'0')}</span>{label}
            </Link>
          </li>)}
        </ol>}
        {firstOrder && <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-500/20 pt-4 text-sm">
          <p className="flex-1 basis-64">Start with a customer and an accepted quotation. Link the purchase order to compare prices, quantities and revisions.</p>
          {can(user?.permissions,'customers:write') && <Link className="font-semibold text-brand-300" to="/customers?new=1">Add customer →</Link>}
          {can(user?.permissions,'quotations:write') && <Link className="font-semibold text-brand-300" to="/quotations/new">Create quotation →</Link>}
        </div>}
      </section>
      {q.error ? <ErrorState message={q.error.message} onRetry={() => void q.refetch()} /> : !d ? <SkeletonCards count={4} /> : (
        <>
          {/* ── Review queue ─────────────────────────────────────────── */}
          <div className="card mb-5 desk-queue overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">Review queue</h2>
              <span className="bg-white/[0.04] px-2 py-0.5 text-[11px] font-semibold text-slate-400 ring-1 ring-white/10">{attention.length} categories</span>
            </div>
            {attention.length ? (
              <div className="grid grid-cols-1 divide-y divide-white/[0.04] md:grid-cols-2 md:divide-y-0">
                {attention.map((a) => (
                  <button key={a.label} onClick={() => navigate(a.to)} className="group flex items-center gap-3.5 px-4 py-3 text-left transition hover:bg-white/[0.03]">
                    <span className={`h-2 w-2 rounded-full shrink-0 ${a.tone}`} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-semibold text-slate-100">{a.label}</p>
                      <p className="text-[12px] text-slate-500">{a.detail}</p>
                    </div>
                    <Badge className={`${a.chip} shrink-0`}>{a.count}</Badge>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-600 transition group-hover:translate-x-0.5 group-hover:text-brand-300" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-3 px-4 py-3.5">
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
                <p className="text-[13.5px] font-medium text-slate-200">{firstOrder ? 'Orders will appear here when they need review.' : 'No pending items in your review queue.'}</p>
              </div>
            )}
          </div>

          {/* ── KPI grid ────────────────────────────────────────────────── */}
          <div className="desk-metrics mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Orders received" value={fmtNum(k!.ordersAnalysed)} sub={`${fmtMoney(k!.totalOrderValue, currency)} total order value`} icon={<ClipboardList className="h-4 w-4" />} onClick={destination('/orders', 'orders:read')} />
            <StatCard label="Financial exposure" value={fmtMoney(k!.financialExposure, currency)} sub="Open findings across orders" tone={k!.financialExposure > 0 ? 'danger' : 'success'} icon={<AlertTriangle className="h-4 w-4" />} onClick={destination('/discrepancies?status=OPEN', 'discrepancies:read')} />
            <StatCard label="Approved awaiting billing"
              value={k!.unbilledByCurrency.length > 1 ? 'Multiple currencies' : fmtMoney(k!.unbilledAdditionalWork ?? 0, k!.unbilledByCurrency[0]?.currency ?? currency)}
              sub={k!.unbilledByCurrency.length === 1 ? k!.unbilledByCurrency.map(r => 'Cost ' + fmtMoney(r.cost, r.currency) + ' · Contribution ' + fmtMoney(r.contribution, r.currency)).join('') : k!.unbilledByCurrency.length ? 'See More analysis by currency' : 'No unbilled approved charges'} tone="warning" icon={<Receipt className="h-4 w-4" />} onClick={destination('/recovery', 'recovery:read')} />
            <StatCard label="Verified revenue recovered" value={k!.subscriptionRoi.currencyReview ? "Review currencies" : fmtMoney(k!.verifiedRevenueRecovered, currency)} sub={`${fmtNum(k!.subscriptionRoi.hoursSaved)} hours saved`} tone="success" icon={<Wallet className="h-4 w-4" />} onClick={destination('/recovery?tab=roi', 'recovery:read')} />
          </div>

          {!firstOrder && <>
          {/* ── Trends ──────────────────────────────────────────────────── */}
          <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
            <SectionCard title="Financial exposure by order month" subtitle="Open findings by order date" className="xl:col-span-2">
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={d.exposureTrend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <defs>
                      <linearGradient id="exposure" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={COLORS.rose} stopOpacity={0.35} />
                        <stop offset="100%" stopColor={COLORS.rose} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="month" tick={{ ...axisTick, fill: COLORS.axis }} axisLine={false} tickLine={false} dy={6} tickFormatter={shortMonth} />
                    <YAxis tick={axisTick} axisLine={false} tickLine={false} width={52} tickFormatter={(v) => fmtCompact(Number(v))} />
                    <Tooltip {...chartTooltip} formatter={(v, n) => [n === 'exposure' ? fmtMoney(Number(v), currency) : fmtNum(Number(v)), n === 'exposure' ? 'Exposure' : 'Findings']} labelFormatter={(l) => shortMonth(String(l))} />
                    <Area type="monotone" dataKey="exposure" stroke={COLORS.rose} strokeWidth={2} fill="url(#exposure)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
            <SectionCard title="Findings by severity" subtitle="All recorded findings, including closed cases">
              <div className="flex min-h-[240px] flex-wrap justify-center items-center gap-4">
                <div className="h-[180px] w-[180px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={d.discrepancySeverity} dataKey="count" nameKey="severity" innerRadius={52} outerRadius={84} paddingAngle={2} stroke="none">
                        {d.discrepancySeverity.map((s) => <Cell key={s.severity} fill={SEVERITY_COLOR[s.severity] ?? COLORS.slate} />)}
                      </Pie>
                      <Tooltip {...chartTooltip} formatter={(v) => [fmtNum(Number(v)), 'Findings']} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="min-w-[110px] flex-1 space-y-1.5">
                  {d.discrepancySeverity.map((s) => (
                    <li key={s.severity} className="flex items-center gap-2 text-[12.5px]">
                      <span className={`h-2 w-2 shrink-0 ${severityDot[s.severity] ?? 'bg-slate-400'}`} />
                      <span className="flex-1 text-slate-300">{humanize(s.severity)}</span>
                      <span className="tabular font-semibold text-slate-100">{s.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </SectionCard>
          </div>

          </>}
          <details className="desk-more mt-5" onToggle={e=>setExpanded(e.currentTarget.open)}>
            <summary className="cursor-pointer border border-white/15 p-4 text-sm font-semibold hover:bg-white/5">More analysis · Margins, workload, deliveries and activity</summary>
            {k!.unbilledByCurrency.map(r => <div key={r.currency} className="border border-white/15 p-4 text-sm">
              <strong>Unbilled changes · {r.currency}</strong>
              <p>Approved selling price {fmtMoney(r.amount, r.currency)} · Additional cost {fmtMoney(r.cost, r.currency)} · Incremental contribution {fmtMoney(r.contribution, r.currency)} · Awaiting billing {fmtMoney(r.amount, r.currency)}</p>
            </div>)}
            {expanded && <>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Average order margin" value={fmtPct(k!.averageOrderMarginPct)} sub={`${k!.ordersWithCritical} orders with critical findings`} tone={k!.ordersWithCritical > 0 ? 'warning' : 'default'} icon={<Wallet className="h-4 w-4" />} onClick={destination('/risk', 'orders:read')} />
            <StatCard label="Verified profit protected" value={k!.subscriptionRoi.currencyReview ? "Review currencies" : fmtMoney(k!.verifiedProfitProtected, currency)} sub="Finance-verified · never auto-counted" tone="success" icon={<ShieldCheck className="h-4 w-4" />} onClick={destination('/recovery?tab=roi', 'recovery:read')} />
            <StatCard label="Approvals pending" value={fmtNum(k!.pendingApprovals)} sub={`${k!.pendingCommercialChanges} commercial changes open`} icon={<CheckSquare className="h-4 w-4" />} onClick={destination('/approvals', 'approvals:read')} />
            <StatCard label="Extraction jobs succeeded" value={k!.extractionOutcomes.succeeded + ' / ' + k!.extractionOutcomes.finished} sub="Finished jobs only · Accuracy requires field review" tone="info" icon={<Bot className="h-4 w-4" />} onClick={destination('/documents', 'documents:read')} />
            </div>
          <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
            <SectionCard title="Expected vs current margin" subtitle="Quoted margin against the margin after accepted changes">
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={d.marginTrend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} dy={6} tickFormatter={shortMonth} />
                    <YAxis tick={axisTick} axisLine={false} tickLine={false} width={40} tickFormatter={(v) => `${Math.round(Number(v))}%`} />
                    <Tooltip {...chartTooltip} formatter={(v) => [fmtPct(Number(v), 2), undefined]} />
                    <Legend wrapperStyle={{ fontSize: 14 }} iconType="plainline" />
                    <Line type="monotone" dataKey="expected" name="Quoted margin" stroke={COLORS.slate} strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="actual" name="Current margin" stroke={COLORS.brand} strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
            <SectionCard title="Order intake" subtitle="Orders received and their value by month">
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d.orderTrend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} dy={6} tickFormatter={shortMonth} />
                    <YAxis yAxisId="left" tick={axisTick} axisLine={false} tickLine={false} width={34} allowDecimals={false} />
                    <YAxis yAxisId="right" orientation="right" tick={axisTick} axisLine={false} tickLine={false} width={48} tickFormatter={(v) => fmtCompact(Number(v))} />
                    <Tooltip {...chartTooltip} formatter={(v, n) => [n === 'value' ? fmtMoney(Number(v), currency) : fmtNum(Number(v)), n === 'value' ? 'Order value' : 'Orders']} labelFormatter={(l) => shortMonth(String(l))} />
                    <Bar yAxisId="left" dataKey="orders" fill={COLORS.violet} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
            <SectionCard title="Findings by category" subtitle="Commercial, technical and operational changes">
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={d.discrepancyCategories} layout="vertical" margin={{ top: 4, right: 24, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} horizontal={false} />
                    <XAxis type="number" tick={axisTick} axisLine={false} tickLine={false} allowDecimals={false} />
                    <YAxis type="category" dataKey="category" tick={{ ...axisTick, fill: 'var(--chart-axis)', fontSize: 13 }} axisLine={false} tickLine={false} width={108} tickFormatter={(v) => humanize(String(v))} />
                    <Tooltip {...chartTooltip} formatter={(v) => [fmtNum(Number(v)), 'Findings']} />
                    <Bar dataKey="count" radius={[0, 0, 0, 0]}>
                      {d.discrepancyCategories.map((c) => <Cell key={c.category} fill={CATEGORY_COLOR[c.category] ?? COLORS.slate} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
          </div>

          {/* ── Rankings ────────────────────────────────────────────────── */}
          <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
            <SectionCard title="Exposure by customer" subtitle="Click a customer to open their intelligence profile" flush>
              <BarList items={d.customerExposure.slice(0, 7).map((c) => ({ key: c.customer, label: c.customer, sub: `${c.findings} findings`, value: c.exposure, tone: COLORS.rose }))} format={(v) => fmtCompact(v)} />
              <div className="px-2 pb-2 pt-1"><Link to="/customers" className="inline-flex items-center gap-1 text-[12px] font-medium text-brand-300 hover:text-brand-200">All customers <ArrowRight className="h-3 w-3" /></Link></div>
            </SectionCard>
            <SectionCard title="Orders at risk" subtitle="Critical and high-risk orders with open findings" flush>
              <ul className="divide-y divide-white/[0.04]">
                {d.highRiskOrders.slice(0, 7).map((o) => (
                  <li key={o.id}>
                    <Link to={`/orders/${o.id}`} className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-white/[0.03]">
                      <span className={`h-2 w-2 shrink-0 ${severityDot[o.risk_level] ?? 'bg-slate-400'}`} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-mono text-[12.5px] font-medium text-slate-100">{o.number}</p>
                        <p className="truncate text-[11.5px] text-slate-500">{o.customer}</p>
                      </div>
                      <span className="tabular text-[12.5px] font-semibold text-slate-200">{fmtCompact(o.total)}</span>
                    </Link>
                  </li>
                ))}
                {!d.highRiskOrders.length && <li className="px-4 py-6 text-center text-[12.5px] text-slate-500">No critical or high-risk orders.</li>}
              </ul>
            </SectionCard>
            <SectionCard title="Department workload" subtitle="Open findings routed to each department" flush>
              <BarList items={d.departmentActions.map((x) => ({ key: x.department, label: humanize(x.department), value: x.pending, tone: COLORS.amber }))} format={(v) => `${fmtNum(v)}`} to={(k) => `/discrepancies?department=${encodeURIComponent(k)}`} />
            </SectionCard>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
            <SectionCard title="Order status" subtitle="Click a status to open the filtered order list" className="lg:col-span-1">
              <ul className="space-y-1">
                {d.orderStatusCounts.map((s) => (
                  <li key={s.status}>
                    <button onClick={() => navigate(`/orders?status=${s.status}`)} className="group flex w-full items-center gap-3 px-2 py-2 text-left transition hover:bg-white/[0.03]">
                      <div className="w-32 shrink-0 truncate"><StatusBadge status={s.status} label={humanize(s.status)} /></div>
                      <div className="h-1.5 flex-1 bg-white/[0.05]"><div className="h-full bg-brand-500" style={{ width: `${(s.count / Math.max(1, ...d.orderStatusCounts.map((x) => x.count))) * 100}%` }} /></div>
                      <span className="w-8 text-right text-[13px] font-bold text-slate-200">{s.count}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </SectionCard>
            <SectionCard title="Most frequently changed specifications" subtitle="Fields customers change most often on their orders" flush>
              <BarList items={d.frequentSpecChanges.slice(0, 6).map((f) => ({ key: f.field_name, label: f.field_name.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()), value: f.count, tone: COLORS.sky }))} format={(v) => `${fmtNum(v)}×`} to={(k) => `/discrepancies?field=${encodeURIComponent(k)}`} />
            </SectionCard>
            <SectionCard title="Verified return on RevCheck" subtitle="Net benefit excludes recovered sales and hours">
              {k!.subscriptionRoi.currencyReview ? <p>{k!.subscriptionRoi.note}</p> : <div className="flex min-h-[180px] flex-wrap justify-center items-center gap-5">
                <div className="relative h-[150px] w-[150px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={[{ name: 'Profit protected', value: k!.subscriptionRoi.verifiedProfitProtected }, { name: 'Expenditure avoided', value: k!.subscriptionRoi.avoidedExpenditure }]} dataKey="value" innerRadius={52} outerRadius={70} paddingAngle={3} stroke="none">
                        <Cell fill={COLORS.brand} /><Cell fill={COLORS.sky} />
                      </Pie>
                      <Tooltip {...chartTooltip} formatter={(v) => [fmtMoney(Number(v), currency), undefined]} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="tabular text-[15px] font-semibold text-slate-50">{fmtCompact(k!.subscriptionRoi.netBenefit)}</span>
                    <span className="text-[10px] uppercase tracking-[0.12em] text-slate-500">Net benefit</span>
                  </div>
                </div>
                <div className="min-w-[165px] flex-1 space-y-2 text-[12.5px]">
                  <div className="flex items-center gap-2"><span className="h-2 w-2 bg-emerald-400" /><span className="flex-1 text-slate-400">Revenue recovered</span><span className="tabular font-semibold text-slate-100">{fmtCompact(k!.subscriptionRoi.verifiedRevenueRecovered)}</span></div>
                  <div className="flex items-center gap-2"><span className="h-2 w-2 bg-brand-400" /><span className="flex-1 text-slate-400">Profit protected</span><span className="tabular font-semibold text-slate-100">{fmtCompact(k!.subscriptionRoi.verifiedProfitProtected)}</span></div>
                  <div className="flex items-center gap-2"><span className="h-2 w-2 bg-sky-400" /><span className="flex-1 text-slate-400">Expenditure avoided</span><span className="tabular font-semibold text-slate-100">{fmtCompact(k!.subscriptionRoi.avoidedExpenditure)}</span></div>
                  <p className="pt-1 text-[11.5px] leading-relaxed text-slate-500">{k!.subscriptionRoi.pendingVerification > 0 ? `${k!.subscriptionRoi.pendingVerification} benefit record(s) awaiting finance verification.` : k!.subscriptionRoi.note}</p>
                  {access('/recovery', 'recovery:read') && <Link to="/recovery?tab=roi"  className="inline-flex items-center gap-1 text-[12px] font-medium text-brand-300 hover:text-brand-200">Verify benefits <ArrowRight className="h-3 w-3" /></Link>}
                </div>
              </div>}
            </SectionCard>
          </div>

          {/* ── Activity & deliveries ───────────────────────────────────── */}
          <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-3">
            <SectionCard title="Upcoming deliveries" subtitle="Open orders by delivery date" flush>
              <ul className="divide-y divide-white/[0.04]">
                {d.upcomingDeliveries.slice(0, 6).map((o) => (
                  <li key={o.id}>
                    <Link to={`/orders/${o.id}`} className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-white/[0.03]">
                      <div className="min-w-0 flex-1"><p className="truncate font-mono text-[12.5px] font-medium text-slate-100">{o.number}</p><p className="truncate text-[11.5px] text-slate-500">{o.customer}</p></div>
                      <span className="text-[12px] text-slate-400">{new Date(o.delivery_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
                      <span className="tabular text-[12.5px] font-semibold text-slate-200">{fmtCompact(o.total)}</span>
                    </Link>
                  </li>
                ))}
                {!d.upcomingDeliveries.length && <li className="px-4 py-6 text-center text-[12.5px] text-slate-500">No open deliveries in the selected period.</li>}
              </ul>
            </SectionCard>
            <SectionCard title="Revenue recovered" subtitle="Paid recovery records by month" className="lg:col-span-1">
              <div className="h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={d.recoveryTrend.length ? d.recoveryTrend : [{ month: new Date().toISOString().slice(0, 7), recovered: 0 }]} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <defs><linearGradient id="recovered" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={COLORS.emerald} stopOpacity={0.3} /><stop offset="100%" stopColor={COLORS.emerald} stopOpacity={0} /></linearGradient></defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
                    <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} dy={6} tickFormatter={shortMonth} />
                    <YAxis tick={axisTick} axisLine={false} tickLine={false} width={48} tickFormatter={(v) => fmtCompact(Number(v))} />
                    <Tooltip {...chartTooltip} formatter={(v) => [fmtMoney(Number(v), currency), 'Recovered']} labelFormatter={(l) => shortMonth(String(l))} />
                    <Area type="monotone" dataKey="recovered" stroke={COLORS.emerald} strokeWidth={2} fill="url(#recovered)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </SectionCard>
            <SectionCard title="Recent activity" subtitle="Latest decisions, exports and verifications" actions={can(user?.permissions, 'audit:read') && <Link to="/activity" className="text-[12px] font-medium text-brand-300 hover:text-brand-200">View all</Link>} flush>
              <ul className="divide-y divide-white/[0.04]">
                {d.recentActivity.slice(0, 8).map((a, i) => (
                  <li key={`${a.action}-${i}`} className="flex items-start gap-3 px-4 py-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 bg-brand-400" />
                    <div className="min-w-0 flex-1"><p className="truncate text-[12.5px] text-slate-200">{humanize(a.action)}</p><p className="truncate text-[11.5px] text-slate-500">{a.entity_label} · {humanize(a.entity_type)}</p></div>
                    <span className="shrink-0 text-[11px] text-slate-600">{new Date(a.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                  </li>
                ))}
              </ul>
            </SectionCard>
          </div>


          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {([
              [FileSearch, 'Upload customer documents', 'PDF, Excel, CSV, Word, images or email — extracted with source evidence.', '/documents?upload=1'],
              [GitPullRequestArrow, 'Log a customer change', 'Cost the additional work and route it for approval.', '/change-requests?new=1'],
              [Bell, 'Ask RevCheck Copilot', 'Natural-language answers from your own records.', '/copilot'],
            ] as Array<[LucideIcon, string, string, string]>).filter(([, , , to]) => access(to, to.startsWith('/documents') ? 'documents:write' : to.startsWith('/change') ? 'changes:write' : 'copilot:use')).map(([Icon, t, s, to]) => (
              <Link key={to} to={to} className="card group flex items-start gap-3 p-4 transition hover:bg-white/[0.03]">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 transition group-hover:text-brand-300" />
                <div><p className="text-[13.5px] font-semibold text-slate-100">{t}</p><p className="mt-0.5 text-[12px] text-slate-500">{s}</p></div>
              </Link>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-2 text-[11.5px] text-slate-600">
            <SeverityBadge severity="CRITICAL" /><SeverityBadge severity="HIGH" /><SeverityBadge severity="MEDIUM" /><span>Severity drives routing and SLA. Financial exposure is computed with exact decimal arithmetic; estimated values are labelled as estimates.</span>
          </div>
          </>}
          </details>
        </>
      )}
    </div>
  );
}
