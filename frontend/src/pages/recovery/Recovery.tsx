import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Receipt, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../../api/client';
import { PageHeader, SectionCard, StatCard, StatusBadge, Button, Modal, Field, Input, Textarea, Select, ConfirmDialog, ErrorState } from '../../components/ui';
import { useList } from '../../hooks/useList';
import { useAction } from '../../hooks/useAction';
import { useAuth } from '../../stores/auth';
import { fmtDate, fmtMoney, fmtNum, humanize } from '../../lib/format';

interface Recovery { id: string; purchaseOrderId: string; changeRequestId?: string; type: string; description: string; amount: number; currency: string; status: string; createdAt: string }
interface Benefit { evidenceRef?: string; id: string; type: string; amount?: number; hoursSaved?: number; sourceType: string; description: string; status: string; createdAt: string }
interface Roi { currencyReview?: boolean; verifiedRevenueRecovered: number; verifiedProfitProtected: number; avoidedExpenditure: number; hoursSaved: number; subscriptionSpend: number; grossBenefit: number; netBenefit: number; pendingVerification: number; note?: string }

export default function Recovery() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const canWrite = user?.permissions?.includes('*') || user?.permissions?.includes('recovery:write');
  const isFinance = user?.permissions?.includes('*') || user?.role === 'FINANCE_MANAGER' || user?.role === 'OWNER' || user?.role === 'ADMIN';
  const currency = user?.organization?.currency ?? 'INR';
  const [tab, setTab] = useState(params.get('tab') === 'roi' ? 'roi' : 'recovery');
  const [waive, setWaive] = useState<Recovery | null>(null);
  const [references, setReferences] = useState<Record<string,string>>({});
  const [propose, setPropose] = useState(false);
  const [benefit, setBenefit] = useState({ type: 'REVENUE_RECOVERED', amount: '', hoursSaved: '', description: '' });
  const list = useList<Recovery>('/recovery');
  const summary = useQuery({ queryKey: ['recovery', 'summary'], queryFn: () => api.get<{ currencyReview?: boolean; recoveredPaid: number; unbilled: number; pendingCount: number }>('/recovery/summary') });
  const benefits = useQuery({ queryKey: ['benefits'], queryFn: () => api.get<Benefit[]>('/benefits') });
  const roi = useQuery({ queryKey: ['roi'], queryFn: () => api.get<Roi>('/benefits/roi') });
  const orders = useList<{ id: string; number: string }>('/orders', {}, 100);

  const act = useAction(async (a: { path: string; body?: unknown }) => api.post(`/recovery/${a.path}`, a.body), { success: 'Recovery updated', invalidate: ['recovery', 'recovery/summary', 'invoices'] });
  const benefitAct = useAction(async (a: { path: string; body?: unknown }) => api.post(a.path ? `/benefits/${a.path}` : '/benefits', a.body), { success: 'Benefit record saved', invalidate: ['benefits', 'roi', 'dashboard'] });
  const s = summary.data?.data;
  const r = roi.data?.data;

  return (
    <div>
      <PageHeader title="Revenue Recovery" subtitle="Approved additional work that has not reached an invoice, and the benefits your finance team has verified." actions={<Link to="/invoices"><Button variant="secondary">Invoice reconciliation <ArrowRight className="h-3.5 w-3.5" /></Button></Link>} />
      <div className="mb-4 flex gap-2">
        {[['recovery', 'Recovery queue'], ['roi', 'Verified ROI']].map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={`border px-3 py-1.5 text-[12.5px] font-medium transition ${tab === k ? 'border-white bg-white text-black' : 'border-white/[0.1] text-slate-400 hover:text-white'}`}>{l}</button>)}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatCard label="Unbilled approved work" value={s?.currencyReview ? "Review currencies" : s ? fmtMoney(s.unbilled, currency) : '—'} sub={`${s?.pendingCount ?? 0} recovery record(s) pending`} tone="warning" icon={<Receipt className="h-4 w-4" />} />
        <StatCard label="Recovered & paid" value={s?.currencyReview ? "Review currencies" : s ? fmtMoney(s.recoveredPaid, currency) : '—'} sub="From paid recovery records" tone="success" icon={<CheckCircle2 className="h-4 w-4" />} />
        <StatCard label="Net verified benefit" value={r?.currencyReview ? "Review currencies" : r ? fmtMoney(r.netBenefit, currency) : '—'} sub={`${r?.pendingVerification ?? 0} awaiting verification`} tone="success" icon={<ShieldCheck className="h-4 w-4" />} onClick={() => setTab('roi')} />
      </div>

      {tab === 'recovery' && (
        <SectionCard className="mt-4" title="Recovery queue" subtitle="Each record is approved additional work missing from an invoice. Waiving is a finance decision and is recorded in the audit trail." flush>
          {list.error ? <ErrorState message={list.error} onRetry={() => void list.refetch()} /> : !list.rows?.length && !list.loading ? <p className="px-4 py-6 text-[12.5px] text-slate-500">Nothing to recover — every approved change has been invoiced.</p> : (
            <ul className="divide-y divide-white/[0.04]">
              {list.rows?.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <StatusBadge status={x.status} />
                  <div className="min-w-0 flex-1"><p className="truncate text-[13px] text-slate-100">{x.description}</p><p className="truncate text-[11.5px] text-slate-500">{humanize(x.type)} · {orders.rows?.find((o) => o.id === x.purchaseOrderId)?.number ?? 'Order'} · {fmtDate(x.createdAt)}</p></div>
                  <span className="tabular text-[13px] font-semibold text-slate-100">{fmtMoney(x.amount, x.currency)}</span>
                  <div className="flex gap-2">
                    <Link to={`/change-requests/${x.changeRequestId}`} className="text-[12px] text-brand-300 hover:text-brand-200">Change request</Link>
                    {canWrite && x.status === 'PENDING' && <Button variant="ghost" size="sm" onClick={() => setWaive(x)}>Waive</Button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}

      {tab === 'roi' && (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <SectionCard title="Verified return on RevCheck" subtitle="Recovered sales are separate from profit">
            {r && !r.currencyReview && (
              <dl className="space-y-3 text-[13px]">
                {[['Revenue recovered', r.verifiedRevenueRecovered], ['Profit protected', r.verifiedProfitProtected], ['Expenditure avoided', r.avoidedExpenditure]].map(([l, v]) => <div key={String(l)} className="flex justify-between"><dt className="text-slate-400">{l}</dt><dd className="tabular font-semibold text-emerald-300">{fmtMoney(Number(v), currency)}</dd></div>)}
                <div className="flex justify-between border-t border-white/[0.08] pt-3"><dt className="text-slate-400">Hours saved</dt><dd className="tabular font-semibold text-slate-100">{fmtNum(r.hoursSaved)} h</dd></div>
                <div className="flex justify-between"><dt className="text-slate-400">Subscription spend</dt><dd className="tabular font-semibold text-slate-100">{fmtMoney(r.subscriptionSpend, currency)}</dd></div>
                <div className="flex justify-between border-t border-white/[0.08] pt-3"><dt className="font-semibold text-slate-200">Net verified benefit</dt><dd className="tabular text-[16px] font-semibold text-slate-50">{fmtMoney(r.netBenefit, currency)}</dd></div>
              </dl>
            )}
            <p className="mt-3 text-[11.5px] leading-relaxed text-slate-500">{r?.note}</p>
            <div className="mt-3"><Button variant="secondary" size="sm" onClick={() => setPropose(true)}>Propose a benefit</Button></div>
          </SectionCard>
          <SectionCard className="lg:col-span-2" title="Benefit records" subtitle={`${benefits.data?.data.length ?? 0} record(s) · verification requires finance or an administrator`} flush>
            <ul className="divide-y divide-white/[0.04]">
              {benefits.data?.data.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1"><p className="truncate text-[13px] text-slate-100">{b.description}</p><p className="text-[11.5px] text-slate-500">{humanize(b.type)} {b.evidenceRef && <strong> · {b.evidenceRef}</strong>} · {humanize(b.sourceType)} · {fmtDate(b.createdAt)}{b.hoursSaved ? ` · ${fmtNum(b.hoursSaved)} h saved` : ''}</p></div>
                  <span className="tabular text-[13px] font-semibold text-slate-100">{b.amount ? (r?.currencyReview ? fmtNum(b.amount) + ' · confirm currency' : fmtMoney(b.amount, currency)) : '—'}</span>
                  <StatusBadge status={b.status} />
                  {isFinance && b.status === 'PENDING_VERIFICATION' && (
                    <div className="flex flex-wrap gap-1">
                      <Input aria-label="Unique financial event reference" maxLength={120} placeholder="Invoice + line or decision ID" value={references[b.id] ?? ''} onChange={e=>setReferences({...references,[b.id]:e.target.value})}/>
                      <Button disabled={(references[b.id] ?? '').trim().length < 3 || benefitAct.loading} variant="success" size="sm" onClick={async () => { await benefitAct.run({ path: `${b.id}/decision`, body: { verify: true, reason: references[b.id] } }); void roi.refetch(); }}><CheckCircle2 className="h-3.5 w-3.5" /> Verify</Button>
                      <Button variant="ghost" size="sm" onClick={async () => { await benefitAct.run({ path: `${b.id}/decision`, body: { verify: false, reason: 'Rejected by finance' } }); void roi.refetch(); }}><XCircle className="h-3.5 w-3.5" /> Reject</Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </SectionCard>
        </div>
      )}

      <Modal open={propose} onClose={() => setPropose(false)} title="Propose a benefit record" size="sm" footer={<><Button variant="secondary" onClick={() => setPropose(false)}>Cancel</Button><Button loading={benefitAct.loading} onClick={async () => { const ok = await benefitAct.run({ path: '', body: { type: benefit.type, amount: benefit.amount || undefined, hoursSaved: benefit.hoursSaved || undefined, description: benefit.description } }); if (ok) { setBenefit({type:'REVENUE_RECOVERED',amount:'',hoursSaved:'',description:''}); setPropose(false); void benefits.refetch(); void roi.refetch(); } }}>Submit for verification</Button></>}>
        <div className="space-y-3">
          <Field label="Type"><Select value={benefit.type} onChange={(e) => setBenefit({ ...benefit, type: e.target.value, amount: '' })}>{['REVENUE_RECOVERED', 'PROFIT_PROTECTED', 'COST_AVOIDED', 'HOURS_SAVED'].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</Select></Field>
          <Field label={`Amount (${currency})`}><Input type="number" min="0" step="0.01" disabled={benefit.type === 'HOURS_SAVED'} value={benefit.amount} onChange={(e) => setBenefit({ ...benefit, amount: e.target.value })} /></Field>
          <Field label="Hours saved"><Input type="number" min="0" step="0.5" value={benefit.hoursSaved} onChange={(e) => setBenefit({ ...benefit, hoursSaved: e.target.value })} /></Field>
          <Field label="Description / evidence" required><Textarea value={benefit.description} onChange={(e) => setBenefit({ ...benefit, description: e.target.value })} placeholder="What was recovered or avoided, and where it is evidenced" /></Field>
          <p className="text-[11.5px] text-slate-500">Use one reference per financial event. Record protected profit after additional costs. Finance or an administrator must verify it.</p>
        </div>
      </Modal>
      <ConfirmDialog open={waive !== null} title="Waive this recovery?" message={`The ${waive ? fmtMoney(waive.amount, waive.currency) : ''} will be marked as waived and excluded from recovery figures. This cannot be undone.`} confirmLabel="Waive" loading={act.loading} onConfirm={async () => { if (waive) await act.run({ path: `${waive.id}/waive` }); setWaive(null); }} onCancel={() => setWaive(null)} />
    </div>
  );
}
