import { cyclePrice } from '../../lib/plans';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CalendarClock, Check, CreditCard, Gauge, Sparkles } from 'lucide-react';
import { api } from '../../api/client';
import { useAuth, can } from '../../stores/auth';
import { useAction } from '../../hooks/useAction';
import { Badge, Button, Crumb, ErrorState, Field, Input, KeyValue, LoadingBlock, Modal, PageHeader, ProgressBar, SectionCard, Select, StatCard, StatusBadge, Toggle } from '../../components/ui';
import { DataTable, type Column } from '../../components/DataTable';
import { fmtDate, fmtDateTime, fmtMoney, fmtNum, fmtPct } from '../../lib/format';

// ─── Types (verified against SubscriptionController + live responses) ────────

interface Plan { id: string; code: string; name: string; priceInr: number; priceUsd: number; monthlyOrders: number; maxUsers: number; features: string[] }
interface BillingRecord { id: string; type: string; invoiceNumber: string; description?: string; amount: number; currency: string; status: string; periodStart?: string; periodEnd?: string; dueDate?: string; paidAt?: string; createdAt: string }
interface Subscription {
  id: string; status: string; billingCycle: string; currentPeriodStart: string; currentPeriodEnd: string; trialEndsAt?: string; cancelAtPeriodEnd: boolean;
  activeUsers: number; nextPlanId?: string; nextCycle?: string; checkoutEnabled?: boolean; discountCode?: string; plan: Plan | null; plans: Plan[]; billingHistory: BillingRecord[]; currency: string;
}
interface Usage { period: string; ordersUsed: number; ordersIncluded: number; plan: string; utilizationPct: number | null }

/** The simulated payment endpoint only exists in Vite development builds; the backend also refuses it outside dev mode. */
const DEV = Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
const CYCLES: Array<[string, string]> = [['MONTHLY', 'Monthly'], ['ANNUAL', 'Annual — 15% off, billed once a year']];

function SettingsNav() {
  const items: Array<[string, string]> = [['/settings', 'Organisation'], ['/settings/team', 'Team'], ['/settings/rules', 'Rules'], ['/settings/profile', 'Profile'], ['/settings/subscription', 'Subscription']];
  return (
    <div className="mb-5 flex flex-wrap gap-1 border-b border-white/[0.09]">
      {items.map(([to, label]) => (
        <Link key={to} to={to} className={`-mb-px border-b-2 px-3.5 py-2.5 text-[13px] font-medium transition ${to === '/settings/subscription' ? 'border-brand-500 text-slate-50' : 'border-transparent text-slate-500 hover:border-white/25 hover:text-slate-200'}`}>{label}</Link>
      ))}
    </div>
  );
}

export default function SubscriptionSettings() {
  const { user } = useAuth();
  const writable = can(user?.permissions, 'subscription:write');
  const sub = useQuery({ queryKey: ['subscription'], queryFn: () => api.get<Subscription>('/subscription') });
  const usage = useQuery({ queryKey: ['subscription', 'usage'], queryFn: () => api.get<Usage>('/subscription/usage') });
  const s = sub.data?.data;
  const u = usage.data?.data;
  const currency = s?.currency || user?.organization?.currency || 'INR';
  const [switching, setSwitching] = useState<Plan | null>(null);
  const [cancelling, setCancelling] = useState<{ atPeriodEnd: boolean } | null>(null);

  const cancel = useAction((atPeriodEnd: boolean) => api.post<Subscription>('/subscription/cancel', { atPeriodEnd }), {
    success: (r) => (r.cancelAtPeriodEnd ? `Your subscription will not renew after ${fmtDate(r.currentPeriodEnd)}. You can keep using RevCheck until then.` : 'Subscription cancelled. New order analysis is paused.'), invalidate: ['subscription'],
  });

  const price = (p: Plan) => (currency === 'USD' ? p.priceUsd : p.priceInr);
  const live = s && !['CANCELLED', 'EXPIRED'].includes(s.status);

  return (
    <div>
      <PageHeader
        title="Subscription & Billing"
        subtitle="Plan, usage for the current period and invoice history. Changes take effect immediately and are recorded in your activity history."
        breadcrumb={<Crumb><Link to="/settings" className="hover:text-slate-200">Settings</Link></Crumb>}
        actions={writable && s && s.plan?.code !== 'FREE' && live && !s.cancelAtPeriodEnd ? <Button variant="secondary" onClick={() => setCancelling({ atPeriodEnd: true })}>Cancel subscription</Button> : undefined}
      />
      <SettingsNav />

      {sub.error ? <ErrorState message={sub.error.message} onRetry={() => void sub.refetch()} /> : !s ? <LoadingBlock label="Loading subscription…" /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Current plan" value={<span className="text-[17px]">{s.plan?.name ?? 'No plan'}</span>} sub={<StatusBadge status={s.status} />} icon={<Sparkles className="h-4 w-4" />} />
            <StatCard label="Billing cycle" value={<span className="text-[17px] capitalize">{s.billingCycle.toLowerCase()}</span>} sub={s.discountCode ? `Discount code ${s.discountCode}` : 'Renews automatically'} icon={<CreditCard className="h-4 w-4" />} />
            <StatCard label="Current period" value={<span className="text-[17px]">to {fmtDate(s.currentPeriodEnd)}</span>} sub={`Started ${fmtDate(s.currentPeriodStart)}`} icon={<CalendarClock className="h-4 w-4" />} />
            <StatCard label="Orders this period" value={u ? fmtNum(u.ordersUsed) : '—'} loading={usage.isFetching && !u} sub={u && u.ordersIncluded > 0 ? `${fmtPct(u.utilizationPct, 1)} of ${fmtNum(u.ordersIncluded)} included` : u ? 'Unlimited plan' : undefined} tone={u?.utilizationPct != null && u.utilizationPct >= 90 ? 'warning' : 'default'} icon={<Gauge className="h-4 w-4" />} />
          </div>

          {(s.cancelAtPeriodEnd || (s.trialEndsAt && s.status === "TRIALING")) && (
            <div className={`mt-4 flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-[13px] ${s.cancelAtPeriodEnd ? 'border-rose-400/25 bg-rose-500/[0.08] text-rose-200' : 'border-brand-500/30 bg-brand-950/40 text-brand-200'}`}>
              <span>{s.cancelAtPeriodEnd ? `Cancellation scheduled — access continues until ${fmtDate(s.currentPeriodEnd)}, then the subscription ends.` : `Trial access until ${fmtDate(s.trialEndsAt)}. Choose a paid plan below to keep going after the trial.`}</span>
              {s.cancelAtPeriodEnd && writable && <Button size="sm" variant="secondary" onClick={() => setSwitching(s.plan)}>Resume subscription</Button>}
            </div>
          )}

          <SectionCard className="mt-4" title="Plan usage" subtitle={u ? (u.period === 'TOTAL' ? 'Evaluation orders used since you started' : `Orders analysed in ${u.period}`) : 'Loading usage…'}>
            {usage.error ? <ErrorState message={usage.error.message} onRetry={() => void usage.refetch()} /> : !u ? <LoadingBlock /> : (
              <div className="space-y-3">
                <KeyValue columns={3} items={[
                  { label: 'Plan', value: <span className="capitalize">{u.plan ? u.plan.toLowerCase() : '—'}</span> },
                  { label: 'Orders used', value: <span className="tabular">{fmtNum(u.ordersUsed)}</span> },
                  { label: 'Orders included', value: <span className="tabular">{u.ordersIncluded > 0 ? fmtNum(u.ordersIncluded) : 'Unlimited'}</span> },
                ]} />
                {u.utilizationPct !== null && u.ordersIncluded > 0 && (
                  <ProgressBar value={u.utilizationPct} tone={u.utilizationPct >= 100 ? 'danger' : u.utilizationPct >= 80 ? 'warning' : 'brand'} label={fmtPct(u.utilizationPct, 1)} />
                )}
              </div>
            )}
          </SectionCard>

          <p className="my-3 text-sm">{s.activeUsers} active users{s.plan?.maxUsers ? ' of ' + s.plan.maxUsers : ''}</p>
          <p className="mb-3 text-xs leading-5">The owner uses one seat. Each active colleague signs in separately with their own email and password. A pending invitation uses a seat only when accepted. Customer records do not count.</p>
          {s.nextPlanId && <p role="status">Scheduled for {fmtDate(s.currentPeriodEnd)} · {s.plans.find(p => p.id === s.nextPlanId)?.name} · {s.nextCycle?.toLowerCase()}</p>}
          <h2 className="mb-3 mt-6 text-[16.5px] font-semibold tracking-[-0.01em] text-slate-100">Available plans</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {s.plans.filter(p => p.code !== 'FREE' || s.plan?.code === 'FREE').map((p) => {
              const current = live && p.code === s.plan?.code;
              const enterprise = p.code === 'ENTERPRISE';
              const custom = enterprise || (p.priceInr === 0 && p.priceUsd === 0 && p.code !== 'FREE');
              return (
                <div key={p.id} className={`card relative flex flex-col p-5 ${current ? 'border-brand-500/70 bg-brand-950/20' : ''}`}>
                  {current && <Badge className="absolute right-4 top-4 bg-brand-600/30 text-brand-200 ring-brand-400/40">Current plan</Badge>}
                  <p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">{p.name}</p>
                  <p className="mt-2 flex items-baseline gap-1.5">
                    <span className="text-[24px] font-semibold tracking-[-0.02em] text-slate-50">{custom ? 'Custom' : fmtMoney(price(p), currency)}</span>
                    {!custom && <span className="text-[12px] text-slate-500">/ month</span>}
                  </p>
                  <p className="mt-1 text-[12.5px] text-slate-400">{p.code === "FREE" ? "20 orders total · 15 days" : p.monthlyOrders > 0 ? `${fmtNum(p.monthlyOrders)} orders per month` : enterprise ? 'Unlimited orders' : `${fmtNum(p.monthlyOrders)} evaluation orders in total`}</p>
                  <p className="mt-1 text-xs">{p.maxUsers || 'Custom'} users{!custom && p.code !== 'FREE' && ' · ' + fmtMoney(cyclePrice(price(p), true), currency) + ' annually'}</p>
                  <ul className="mt-4 flex-1 space-y-2 border-t border-white/[0.06] pt-4">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-start gap-2 text-[12.5px] leading-snug text-slate-300"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-300" />{f}</li>
                    ))}
                  </ul>
                  <div className="mt-5">
                    {current && (!writable || enterprise || p.code === "FREE") ? (
                      <Button variant="secondary" className="w-full" disabled>Current plan</Button>
                    ) : enterprise ? (
                      <Link to="/contact" className="inline-flex w-full items-center justify-center bg-white px-3.5 py-2 text-[13.5px] font-semibold text-black transition hover:bg-brand-600 hover:text-white">Contact sales <ArrowRight className="h-3.5 w-3.5" /></Link>
                    ) : writable && p.code !== "FREE" && s.plan?.code !== "ENTERPRISE" ? (
                      <Button variant={current ? 'secondary' : 'primary'} className="w-full" onClick={() => setSwitching(p)}>{current ? 'Manage renewal' : (s.plan && price(p) < price(s.plan) && s.plan.code !== 'FREE' ? 'Downgrade to ' : 'Switch to ') + p.name}</Button>
                    ) : (
                      <Button variant="secondary" className="w-full" disabled>Unavailable</Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <SectionCard className="mt-6" title="Billing history" subtitle="Invoices raised for this organisation. Paid invoices are receipted by the payment provider." flush>
            <div className="px-6">
              <BillingTable rows={s.billingHistory} currency={currency} checkoutEnabled={s.checkoutEnabled} />
            </div>
          </SectionCard>

          <p className="mt-4 text-[11.5px] text-slate-600">Prices are shown in {currency}. Annual billing is priced at twelve months less 15%. Enterprise plans are provisioned by the RevCheck team.</p>
        </>
      )}

      {switching && s && (
        <SwitchPlanModal plan={switching} current={s} currency={currency} onCancel={() => setSwitching(null)} />
      )}

      <Modal open={Boolean(cancelling)} onClose={() => setCancelling(null)} title="Cancel subscription" description="You can resume any time before the period ends."
        footer={<><Button variant="secondary" onClick={() => setCancelling(null)}>Keep subscription</Button><Button variant="danger" loading={cancel.loading} onClick={async () => { if (await cancel.run(cancelling?.atPeriodEnd ?? true) !== undefined) setCancelling(null); }}>{cancelling?.atPeriodEnd ? 'Schedule cancellation' : 'Cancel immediately'}</Button></>}>
        {s && cancelling && (
          <div className="space-y-4 text-[13px] leading-relaxed text-slate-400">
            <div className="flex items-start justify-between gap-4 border border-white/[0.08] bg-white/[0.02] px-4 py-3">
              <div>
                <p className="text-[13.5px] font-medium text-slate-200">Keep access until the period ends</p>
                <p className="mt-0.5 text-[12px] text-slate-500">Recommended. Nothing changes until {fmtDate(s.currentPeriodEnd)}.</p>
              </div>
              <Toggle checked={cancelling.atPeriodEnd} onChange={(v) => setCancelling({ atPeriodEnd: v })} label="Keep access until the period ends" />
            </div>
            {cancelling.atPeriodEnd ? (
              <p>Your subscription stays active until <strong className="text-slate-200">{fmtDate(s.currentPeriodEnd)}</strong> and will not renew. New order analysis stops at that point.</p>
            ) : (
              <p className="text-rose-200"><strong className="font-semibold">Immediate cancellation:</strong> new order analysis stops <strong className="font-semibold">now</strong>. Change requests, approvals and report exports are no longer available, and paid features stop immediately.</p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

// ─── Switch plan ────────────────────────────────────────────────────────────

function SwitchPlanModal({ plan, current, currency, onCancel }: { plan: Plan; current: Subscription; currency: string; onCancel: () => void }) {
  const [form, setForm] = useState({ billingCycle: current.billingCycle, discountCode: '' });
  const renewing = current.status === "ACTIVE" && current.plan?.code !== "FREE";
  const change = useAction((b: { planCode: string; billingCycle: string; discountCode?: string }) => api.post<Subscription>('/subscription/change', b), {
    success: (r) => r.nextPlanId ? "Plan change scheduled for renewal." : "Subscription updated.", invalidate: ["subscription"],
  });

  const base = currency === 'USD' ? plan.priceUsd : plan.priceInr;
  const total = cyclePrice(base, form.billingCycle === 'ANNUAL');

  const submit = async () => {
    if (await change.run({ planCode: plan.code, billingCycle: form.billingCycle, discountCode: form.discountCode.trim() || undefined }) !== undefined) onCancel();
  };

  return (
    <Modal open onClose={onCancel} title={plan.code === current.plan?.code ? 'Manage renewal' : `Switch to ${plan.name}`} description={plan.features[0]}
      footer={<><Button variant="secondary" onClick={onCancel}>Cancel</Button><Button loading={change.loading} onClick={() => void submit()}>Confirm change</Button></>}>
      <div className="space-y-4">
        <KeyValue columns={2} items={[
          { label: 'Plan', value: plan.name },
          { label: 'Orders', value: plan.monthlyOrders > 0 ? `${fmtNum(plan.monthlyOrders)} / month` : 'Unlimited' },
          { label: renewing ? 'Renewal list price' : 'List price', value: fmtMoney(total, currency) },
          { label: 'Renews', value: form.billingCycle === 'ANNUAL' ? 'annually' : 'monthly' },
        ]} />
        <Field label="Billing cycle"><Select value={form.billingCycle} onChange={(e) => setForm({ ...form, billingCycle: e.target.value })}>{CYCLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        {!renewing && <Field label="Discount code" hint="Optional. Applied to the first invoice and future renewals."><Input value={form.discountCode} onChange={(e) => setForm({ ...form, discountCode: e.target.value })} autoComplete="off" placeholder="LAUNCH25" /></Field>}
        <p className="text-xs text-slate-400">{renewing
          ? `Changes start on ${fmtDate(current.currentPeriodEnd)}. No charge today. Confirm the current plan and cycle to clear a scheduled change or cancellation.`
          : 'Confirm to issue an invoice now. Any valid discount will appear on the invoice.'}</p>
      </div>
    </Modal>
  );
}

// ─── Billing table ──────────────────────────────────────────────────────────

function BillingTable({ rows, currency, checkoutEnabled }: { checkoutEnabled?: boolean; rows: BillingRecord[]; currency: string }) {
  const checkout = useAction(async (id: string) => {
    const response = await api.post<string>(`/subscription/billing/${id}/checkout`, {});
    window.location.assign(response.data);
    return response;
  }, {});
  const devPay = useAction((b: BillingRecord) => api.post<BillingRecord>(`/subscription/billing/${b.id}/dev-pay`, {}), {
    success: (r) => `Payment recorded for ${r.invoiceNumber} (simulated, development only).`, invalidate: ['subscription'],
  });
  const writable = can(useAuth().user?.permissions, 'subscription:write');
  const columns: Array<Column<BillingRecord>> = [
    { key: 'invoiceNumber', header: 'Invoice', render: (b) => (<div><p className="font-mono text-[12.5px] font-medium text-slate-100">{b.invoiceNumber}</p><p className="text-[12px] text-slate-500">{b.description ?? b.type.toLowerCase()}</p></div>) },
    { key: 'period', header: 'Period', render: (b) => (b.periodStart && b.periodEnd ? `${fmtDate(b.periodStart)} → ${fmtDate(b.periodEnd)}` : '—') },
    { key: 'dueDate', header: 'Due', render: (b) => fmtDate(b.dueDate) },
    { key: 'amount', header: 'Amount', align: 'right', render: (b) => <span className="font-semibold text-slate-100">{fmtMoney(b.amount, b.currency || currency)}</span> },
    { key: 'status', header: 'Status', render: (b) => <StatusBadge status={b.status} /> },
    { key: 'paidAt', header: 'Paid', render: (b) => (b.paidAt ? fmtDateTime(b.paidAt) : <span className="text-slate-600">—</span>) },
    ...(checkoutEnabled && writable ? [{
      key: 'checkout', header: 'Checkout', render: (b: BillingRecord) =>
        b.status === 'PENDING' && b.currency === 'INR' ? <Button size="sm" loading={checkout.loading} onClick={() => void checkout.run(b.id)}>Pay with Razorpay</Button> : null,
    }] : []),
    ...(DEV ? [{
      key: 'devPay', header: '', align: 'right' as const, render: (b: BillingRecord) => (
        <Button size="sm" variant="secondary" loading={devPay.loading} disabled={!writable || b.status !== 'PENDING'} onClick={() => void devPay.run(b)}
          title={b.status !== 'PENDING' ? 'Only pending invoices can be paid' : 'Records a payment without a real payment provider (development builds only)'}>
          Simulate payment (development only)
        </Button>
      ),
    }] : []),
  ];
  return <DataTable dense rows={rows} columns={columns} loading={false} emptyTitle="No invoices yet." emptyDescription="Invoices appear here when a paid plan starts or renews." />;
}
