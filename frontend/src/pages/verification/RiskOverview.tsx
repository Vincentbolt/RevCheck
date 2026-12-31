import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, ArrowRight, Scale, Workflow } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../stores/auth';
import { Button, ErrorState, PageHeader, SectionCard, SeverityBadge, SkeletonCards, StatCard, StatusBadge } from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { BarList, COLORS, SEVERITY_COLOR, chartTooltip, axisTick } from '../../components/ChartKit';
import { fmtCompact, fmtMoney, fmtNum, humanize, severityDot } from '../../lib/format';
import type { Discrepancy } from './Discrepancies';

interface DashboardData {
  kpis: { financialExposure: number; ordersWithCritical: number };
  discrepancySeverity: Array<{ severity: string; count: number }>;
  customerExposure: Array<{ customer: string; exposure: number; findings: number }>;
  departmentActions: Array<{ department: string; pending: number }>;
  highRiskOrders: Array<{ id: string; number: string; risk_level: string; status: string; total: number; currency: string; customer: string; open_findings: number }>;
}
interface Department { id: string; code: string; name: string }

const OPEN = new Set(['OPEN', 'ASSIGNED', 'IN_REVIEW', 'CLARIFICATION_REQUESTED', 'ESCALATED']);
const isOpen = (d: Discrepancy) => OPEN.has(d.status);
const fieldLabel = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

/** Exposure by basis — DERIVED values are shown for completeness but are never added to totals. */
const BASIS = [
  { key: 'CALCULATED', label: 'Calculated', color: COLORS.emerald, note: 'Exact decimal arithmetic from quoted vs received values' },
  { key: 'ESTIMATED', label: 'Estimated', color: COLORS.amber, note: 'Modelled from standard rates — confirm before relying on it' },
  { key: 'REQUIRES_CONFIRMATION', label: 'Unconfirmed', color: COLORS.orange, note: 'Cannot be priced automatically — needs a person to confirm' },
  { key: 'DERIVED', label: 'Derived', color: COLORS.violet, note: 'Computed from other findings — never added to totals' },
];

export default function RiskOverview() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const currency = user?.organization?.currency ?? 'INR';

  // /dashboard is requested without a date range: the server-side `from` filter currently fails (DATA_INTEGRITY) and the risk view is all-time anyway.
  const dash = useQuery({ queryKey: ['/dashboard', 'risk'], queryFn: () => api.get<DashboardData>('/dashboard') });
  const disc = useQuery({ queryKey: ['/discrepancies', 'risk'], queryFn: () => api.get<Discrepancy[]>('/discrepancies', { pageSize: 100 }) });
  const customers = useQuery({ queryKey: ['/customers', 'lookup'], queryFn: () => api.get<Array<{ id: string; name: string }>>('/customers', { pageSize: 100 }) });
  const departments = useQuery({ queryKey: ['/organization/departments'], queryFn: () => api.get<Department[]>('/organization/departments') });

  const d = dash.data?.data;
  const all = disc.data?.data;
  const customerName = (id?: string | null) => customers.data?.data.find((c) => c.id === id)?.name;

  const stats = useMemo(() => {
    const rows = all ?? [];
    const open = rows.filter(isOpen);
    const openCritical = open.filter((x) => x.severity === 'CRITICAL').length;
    const calculated = open.filter((x) => x.impactType === 'CALCULATED').reduce((s, x) => s + Number(x.financialImpact || 0), 0);
    const unconfirmed = open.filter((x) => x.impactType === 'ESTIMATED' || x.impactType === 'REQUIRES_CONFIRMATION').reduce((s, x) => s + Number(x.financialImpact || 0), 0);

    const fields = new Map<string, { key: string; open: number; closed: number; critical: number; calculated: number }>();
    const byCustomer = new Map<string, { key: string; customerId?: string | null; name: string; open: number; critical: number; calculated: number; unconfirmed: number }>();
    const basis = new Map<string, number>();
    for (const x of rows) {
      const f = fields.get(x.fieldName) ?? { key: x.fieldName, open: 0, closed: 0, critical: 0, calculated: 0 };
      if (isOpen(x)) {
        f.open += 1;
        if (x.severity === 'CRITICAL') f.critical += 1;
        if (x.impactType === 'CALCULATED') f.calculated += Number(x.financialImpact || 0);
        const k = x.customerId ?? 'unknown';
        const c = byCustomer.get(k) ?? { key: k, customerId: x.customerId, name: customerName(x.customerId) ?? 'Unknown customer', open: 0, critical: 0, calculated: 0, unconfirmed: 0 };
        c.open += 1;
        if (x.severity === 'CRITICAL') c.critical += 1;
        if (x.impactType === 'CALCULATED') c.calculated += Number(x.financialImpact || 0);
        else if (x.impactType !== 'DERIVED') c.unconfirmed += Number(x.financialImpact || 0);
        byCustomer.set(k, c);
        basis.set(x.impactType, (basis.get(x.impactType) ?? 0) + Number(x.financialImpact || 0));
      } else f.closed += 1;
      fields.set(x.fieldName, f);
    }
    return {
      total: rows.length, open: open.length, openCritical, calculated, unconfirmed,
      fields: Array.from(fields.values()).sort((a, b) => b.open - a.open || b.closed - a.closed),
      customers: Array.from(byCustomer.values()).sort((a, b) => b.calculated - a.calculated || b.open - a.open),
      basis: BASIS.map((b) => ({ ...b, value: basis.get(b.key) ?? 0 })),
    };
  }, [all, customers.data]);

  const departmentName = (code: string) => departments.data?.data.find((x) => x.code.toUpperCase() === code.toUpperCase())?.name ?? humanize(code);

  const orderColumns: Array<Column<DashboardData['highRiskOrders'][number]>> = [
    { key: 'number', header: 'Order', render: (o) => (
      <Link to={`/orders/${o.id}/compare`} className="inline-flex items-center gap-1.5 font-mono text-[12.5px] font-medium text-slate-100 hover:text-brand-200">
        <span className={`h-2 w-2 shrink-0 ${severityDot[o.risk_level] ?? 'bg-slate-400'}`} />{o.number}
      </Link>
    ) },
    { key: 'customer', header: 'Customer', render: (o) => <span className="text-slate-300">{o.customer}</span> },
    { key: 'risk_level', header: 'Risk', render: (o) => <SeverityBadge severity={o.risk_level} /> },
    { key: 'status', header: 'Status', render: (o) => <StatusBadge status={o.status} /> },
    { key: 'open_findings', header: 'Open findings', align: 'right', render: (o) => <span className="tabular text-slate-200">{o.open_findings}</span> },
    { key: 'total', header: 'Order value', align: 'right', render: (o) => <span className="tabular font-semibold text-slate-100">{fmtMoney(o.total, o.currency)}</span> },
    { key: 'go', header: '', render: () => <span className="inline-flex items-center gap-1 text-[12px] font-medium text-brand-300">Compare <ArrowRight className="h-3 w-3" /></span> },
  ];

  const error = dash.error?.message ?? disc.error?.message;

  return (
    <div>
      <PageHeader
        title="Risk Overview"
        subtitle="Where commercial, technical and operational risk is concentrated — by customer, by the field customers change most, and by the team that owns the findings."
        actions={(
          <>
            <Link to="/settings/rules"><Button variant="secondary"><Workflow className="h-4 w-4" /> Business rules</Button></Link>
            <Link to="/discrepancies?status=OPEN"><Button><AlertTriangle className="h-4 w-4" /> Open findings</Button></Link>
          </>
        )}
      />

      {error ? <ErrorState message={error} onRetry={() => { void dash.refetch(); void disc.refetch(); }} />
        : !d || !all ? <SkeletonCards count={4} />
        : (
          <>
            {/* ── Headline figures ───────────────────────────────────────── */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Open findings" value={fmtNum(stats.open)} sub={`${fmtNum(stats.total)} most recent findings reviewed${all.length >= 100 ? ' (API page limit)' : ''}`} tone={stats.open > 0 ? 'warning' : 'success'} icon={<AlertTriangle className="h-4 w-4" />} onClick={() => navigate('/discrepancies?status=OPEN')} />
              <StatCard label="Financial exposure" value={fmtMoney(d.kpis.financialExposure, currency)} sub="Open findings · all bases, including estimates" tone={d.kpis.financialExposure > 0 ? 'danger' : 'success'} icon={<Scale className="h-4 w-4" />} onClick={() => navigate('/discrepancies?status=OPEN')} />
              <StatCard label="Calculated exposure" value={fmtMoney(stats.calculated, currency)} sub="Exact quoted-vs-received differences only" tone="default" icon={<Scale className="h-4 w-4" />} onClick={() => navigate('/discrepancies?status=OPEN')} />
              <StatCard label="Orders with critical findings" value={fmtNum(d.kpis.ordersWithCritical)} sub={`${d.highRiskOrders.length} critical or high-risk orders listed below`} tone={d.kpis.ordersWithCritical > 0 ? 'danger' : 'success'} icon={<AlertTriangle className="h-4 w-4" />} />
            </div>

            {/* ── Concentration ──────────────────────────────────────────── */}
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <SectionCard title="Exposure by customer" subtitle="Calculated exposure on open findings · unconfirmed amounts shown underneath" flush>
                <BarList
                  items={stats.customers.slice(0, 8).map((c) => ({
                    key: c.key, label: c.name, value: c.calculated,
                    sub: `${c.open} open · ${c.critical} critical${c.unconfirmed > 0 ? ` · ${fmtCompact(c.unconfirmed)} unconfirmed` : ''}`,
                    tone: COLORS.rose, link: c.customerId ? `/customers/${c.customerId}` : undefined,
                  }))}
                  format={(v) => fmtCompact(v)}
                />
                <p className="px-2 pb-2 pt-1 text-[11.5px] text-slate-600">Click a customer to open their intelligence profile.</p>
              </SectionCard>

              <SectionCard
                title="Findings by field"
                subtitle="Which order terms customers change most · open vs closed"
                flush
                actions={<Link to="/settings/rules" className="inline-flex items-center gap-1 text-[12px] font-medium text-brand-300 hover:text-brand-200">Rules <ArrowRight className="h-3 w-3" /></Link>}
              >
                <div className="px-2">
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.fields.slice(0, 10).map((f) => ({ label: fieldLabel(f.key), open: f.open, closed: f.closed, key: f.key }))} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} horizontal={false} />
                        <XAxis type="number" tick={axisTick} axisLine={false} tickLine={false} allowDecimals={false} />
                        <YAxis type="category" dataKey="label" width={150} tick={{ ...axisTick, fill: 'var(--chart-axis)', fontSize: 13 }} axisLine={false} tickLine={false} />
                        <Tooltip {...chartTooltip} formatter={(v, n) => [fmtNum(Number(v)), n === 'open' ? 'Open findings' : 'Closed findings']} />
                        <Bar dataKey="open" stackId="a" fill={COLORS.brand} className="cursor-pointer" onClick={(p: { key?: string }) => { if (p.key) navigate(`/discrepancies?field=${p.key}`); }} />
                        <Bar dataKey="closed" stackId="a" fill={COLORS.slate} fillOpacity={0.5} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="space-y-1 px-2 pb-2 text-[12px] text-slate-400">
                    {stats.fields.slice(0, 10).map((f) => (
                      <li key={f.key} className="flex items-center justify-between gap-3">
                        <Link to={`/discrepancies?field=${f.key}`} className="truncate hover:text-slate-100">{fieldLabel(f.key)}</Link>
                        <span className="tabular shrink-0">
                          <span className="font-semibold text-slate-100">{f.open}</span> open
                          {f.critical ? <> · <span className="font-semibold text-rose-300">{f.critical}</span> critical</> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </SectionCard>

              <SectionCard title="Severity mix" subtitle="All findings recorded in the organisation" flush>
                <div className="flex min-h-[260px] flex-wrap justify-center items-center gap-4 p-4">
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
                  <ul className="min-w-[112px] flex-1 space-y-1.5">
                    {d.discrepancySeverity.map((s) => (
                      <li key={s.severity} className="flex items-center gap-2 text-[12.5px]">
                        <span className={`h-2 w-2 shrink-0 ${severityDot[s.severity] ?? 'bg-slate-400'}`} />
                        <Link to={`/discrepancies?severity=${s.severity}`} className="flex-1 text-slate-300 hover:text-white">{humanize(s.severity)}</Link>
                        <span className="tabular font-semibold text-slate-100">{s.count}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="px-4 pb-3 text-[11.5px] text-slate-600">Severity drives routing and due dates. Click a severity to open its findings.</p>
              </SectionCard>
            </div>

            {/* ── Ownership and basis ────────────────────────────────────── */}
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <SectionCard title="Department workload" subtitle="Open findings routed to each department" flush>
                <BarList
                  items={d.departmentActions.map((x) => ({
                    key: x.department, label: x.department === 'Unassigned' ? 'Unassigned' : departmentName(x.department), value: x.pending, tone: COLORS.amber,
                    link: `/discrepancies?department=${encodeURIComponent(x.department === 'Unassigned' ? 'UNASSIGNED' : x.department)}`,
                  }))}
                  format={(v) => `${fmtNum(v)} open`}
                />
              </SectionCard>

              <SectionCard title="Exposure by impact basis" subtitle="Open findings only — how much of the figure is actually calculated" className="lg:col-span-2">
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.basis} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={COLORS.grid} vertical={false} />
                      <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} dy={6} />
                      <YAxis tick={axisTick} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => fmtCompact(Number(v))} />
                      <Tooltip {...chartTooltip} formatter={(v) => [fmtMoney(Number(v), currency), 'Open impact']} />
                      <Bar dataKey="value">
                        {stats.basis.map((b) => <Cell key={b.key} fill={b.color} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <ul className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 text-[12px] text-slate-400 sm:grid-cols-2">
                  {stats.basis.map((b) => (
                    <li key={b.key} className="flex items-start gap-2">
                      <span className="mt-1.5 h-2 w-2 shrink-0" style={{ background: b.color }} />
                      <span><span className="font-medium text-slate-200">{b.label}</span> · {fmtMoney(b.value, currency)} — {b.note}</span>
                    </li>
                  ))}
                </ul>
              </SectionCard>
            </div>

            {/* ── Orders at risk ─────────────────────────────────────────── */}
            <div className="mt-4">
              <SectionCard title="Orders at risk" subtitle="Critical and high-risk orders with open findings · click to open the side-by-side comparison" flush>
                <DataTable
                  columns={orderColumns}
                  rows={d.highRiskOrders}
                  dense
                  onRowClick={(o) => navigate(`/orders/${o.id}/compare`)}
                  emptyTitle="No critical or high-risk orders"
                  emptyDescription="Orders become risky when a verification finds critical or high-severity differences."
                />
              </SectionCard>
            </div>

            <p className="mt-6 text-[11.5px] leading-relaxed text-slate-600">
              Customer, field and basis breakdowns are aggregated in the browser from the 100 most recent findings; headline figures and the orders list come from the dashboard aggregate.
              Financial exposure is computed with exact decimal arithmetic; estimated and unconfirmed values are labelled and excluded from the calculated figure.
            </p>
          </>
        )}
    </div>
  );
}
