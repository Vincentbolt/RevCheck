import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, AlertTriangle, PlusCircle, RefreshCw } from 'lucide-react';
import { api } from '../../api/client';
import { Button, PageHeader, SectionCard, KeyValue, StatusBadge, Modal, Field, Input, Select, ErrorState, LoadingBlock } from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import { useAuth } from '../../stores/auth';
import { fmtDate, fmtDateTime, fmtMoney, fmtNum, humanize } from '../../lib/format';

interface Invoice { balance: number; creditedAmount: number; importSource?: string; id: string; number: string; status: string; currency: string; subtotal: number; taxAmount: number; total: number; paidAmount: number; issuedAt?: string; dueDate?: string; purchaseOrderId?: string }
interface Item { id: string; description: string; quantity: number; unitPrice: number; lineTotal: number; verificationStatus?: string | null; purchaseOrderLineId?: string; changeRequestId?: string | null }
interface Payment { id: string; amount: number; currency: string; paidAt?: string; method?: string; reference?: string }
interface Recovery { id: string; description: string; amount: number; status: string; type: string }
interface Detail { credits: { reference:string; reason:string; amount:number; created_at:string }[]; invoice: Invoice; customer: { id: string; name: string }; items: Item[]; payments: Payment[]; recoveries: Recovery[]; order: { id: string; number: string } | null }

const MATCH_LABEL: Record<string, string> = { MATCHED: 'Matched', MISSING_FROM_INVOICE: 'Missing from invoice', UNEXPECTED_ON_INVOICE: 'Unexpected on invoice', PENDING: 'Pending reconciliation', UNMATCHED: 'Not matched' };

export default function InvoiceDetail() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const canWrite = user?.permissions?.includes('*') || user?.permissions?.includes('recovery:write');
  const q = useQuery({ queryKey: ['invoice', id], queryFn: () => api.get<Detail>(`/invoices/${id}`) });
  const [credit, setCredit] = useState({reference:'', reason:'', amount:''});
  const [creditOpen, showCredit] = useState(false);
  const [pay, setPay] = useState(false);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [payment, setPayment] = useState({ amount: '', method: 'BANK_TRANSFER', reference: '' });
  const act = useAction(async (a: { path: string; body?: unknown }) => api.post(`/invoices/${id}/${a.path}`, a.body), { success: 'Invoice updated', invalidate: ['invoice', '/invoices', '/recovery', 'recovery', 'dashboard'] });
  if (q.isLoading) return <LoadingBlock label="Loading invoice" />;
  if (q.error || !q.data) return <ErrorState message={q.error?.message} onRetry={() => void q.refetch()} />;
  const d = q.data.data;
  const inv = d.invoice;
  const balance = Number(inv.balance);
  const canCredit = (user?.permissions?.includes('*') || user?.permissions?.includes('benefits:verify'))
    && balance > 0 && ['ISSUED','PARTIALLY_PAID','OVERDUE'].includes(inv.status) && !d.items.some(i=>i.changeRequestId);
  const reconciled = d.items.some((i) => i.verificationStatus);
  const missing = d.items.filter((i) => i.verificationStatus === 'MISSING_FROM_INVOICE').length;
  const unexpected = d.items.filter((i) => i.verificationStatus === 'UNEXPECTED_ON_INVOICE').length;

  return (
    <div>
      <PageHeader title={inv.number} subtitle={`${d.customer.name} ${inv.importSource === "TALLY_CSV" ? "· Tally CSV " : ""}· issued ${fmtDate(inv.issuedAt)} · due ${fmtDate(inv.dueDate)}`} breadcrumb={<Link to="/invoices" className="inline-flex items-center gap-1 text-slate-400 hover:text-white"><ArrowLeft className="h-3.5 w-3.5" /> Invoice reconciliation</Link>}
        meta={<><StatusBadge status={inv.status} />{reconciled && missing === 0 && unexpected === 0 && <span className="inline-flex items-center gap-1 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 ring-1 ring-emerald-400/25"><CheckCircle2 className="h-3 w-3" /> Reconciled</span>}{(missing > 0 || unexpected > 0) && <span className="inline-flex items-center gap-1 bg-rose-500/15 px-2 py-0.5 text-[11px] font-semibold text-rose-300 ring-1 ring-rose-400/30"><AlertTriangle className="h-3 w-3" /> Differences found</span>}</>}
        actions={<>{canCredit && <Button variant="secondary" onClick={()=>showCredit(true)}>Record credit note</Button>}{canWrite && <Button variant="secondary" loading={act.loading} onClick={() => act.run({ path: 'reconcile' })}><RefreshCw className="h-4 w-4" /> Reconcile now</Button>}{canWrite && inv.status !== 'CANCELLED' && balance > 0 && <Button onClick={() => { setPayment({ ...payment, amount: String(balance) }); setPay(true); }}><PlusCircle className="h-4 w-4" /> Record payment</Button>}</>}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SectionCard title="Invoice total" subtitle={`Tax ${fmtMoney(inv.taxAmount, inv.currency)}`}><p className="tabular text-[20px] font-semibold text-slate-50">{fmtMoney(inv.total, inv.currency)}</p></SectionCard>
        <SectionCard title="Paid" subtitle={`${d.payments.length} payment(s)`}><p className="tabular text-[20px] font-semibold text-emerald-300">{fmtMoney(inv.paidAmount, inv.currency)}</p></SectionCard>
        <SectionCard title="Balance" subtitle={inv.creditedAmount ? fmtMoney(inv.creditedAmount,inv.currency)+' credited' : balance > 0 ? 'Open' : 'Settled'}><p className={`tabular text-[20px] font-semibold ${balance > 0 ? 'text-amber-300' : 'text-slate-50'}`}>{fmtMoney(balance, inv.currency)}</p></SectionCard>
        <SectionCard title="Recovery items" subtitle={`${d.recoveries.filter((r) => r.status === 'PENDING').length} pending`}><p className="tabular text-[20px] font-semibold text-slate-50">{fmtMoney(d.recoveries.reduce((s, r) => s + Number(r.amount), 0), inv.currency)}</p></SectionCard>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <SectionCard className="lg:col-span-2" title="Invoice lines" subtitle={reconciled ? 'Each line is checked against the approved order lines and approved change requests' : 'Not reconciled yet — run reconciliation to compare with the order'} flush>
          <div className="overflow-x-auto"><table className="min-w-full divide-y divide-white/[0.05] text-[12.5px]">
            <thead className="bg-white/[0.02]"><tr>{['Description', 'Qty', 'Unit price', 'Line total', 'Reconciliation'].map((h) => <th key={h} className="th text-right">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-white/[0.04]">
              {d.items.map((i) => <tr key={i.id} className="hover:bg-white/[0.03]"><td className="td text-left text-slate-100">{i.description}</td><td className="td tabular text-right">{fmtNum(i.quantity, 2)}</td><td className="td tabular text-right">{fmtMoney(i.unitPrice, inv.currency)}</td><td className="td tabular text-right font-semibold">{fmtMoney(i.lineTotal, inv.currency)}</td><td className="td text-right">{i.verificationStatus ? <StatusBadge status={i.verificationStatus} label={MATCH_LABEL[i.verificationStatus] ?? humanize(i.verificationStatus)} /> : <span className="text-slate-600">—</span>}</td></tr>)}
            </tbody>
          </table></div>
          <div className="flex justify-end border-t border-white/[0.06] px-6 py-3 text-[14px]"><span className="font-semibold text-slate-200">Total</span><span className="tabular ml-6 font-semibold text-slate-50">{fmtMoney(inv.total, inv.currency)}</span></div>
        </SectionCard>
        <div className="space-y-4">
          <SectionCard title="Invoice details">
            <KeyValue columns={1} items={[{ label: 'Order', value: d.order ? <Link to={`/orders/${d.order.id}`} className="text-brand-300 hover:text-brand-200">{d.order.number}</Link> : '—' }, { label: 'Customer', value: <Link to={`/customers/${d.customer.id}`} className="text-brand-300 hover:text-brand-200">{d.customer.name}</Link> }, { label: 'Issued', value: fmtDate(inv.issuedAt) }, { label: 'Due', value: fmtDate(inv.dueDate) }]} />
          </SectionCard>
          {d.credits?.length > 0 && <SectionCard title="Credit notes" subtitle="Applied separately from payments">
            {d.credits.map(c=><div key={c.reference} className="break-words py-1 text-sm">
              <strong>{fmtMoney(c.amount,inv.currency)} · {c.reference}</strong>
              <p>{c.reason}</p><small>{fmtDateTime(c.created_at)}</small>
            </div>)}
          </SectionCard>}
          <SectionCard title="Payments" flush>
            {d.payments.length ? <ul className="divide-y divide-white/[0.04]">{d.payments.map((p) => <li key={p.id} className="flex items-center justify-between px-4 py-2.5 text-[12.5px]"><div><p className="tabular font-semibold text-slate-100">{fmtMoney(p.amount, p.currency)}</p><p className="text-[11.5px] text-slate-500">{humanize(p.method ?? 'PAYMENT')}{p.reference ? ` · ${p.reference}` : ''} · {fmtDateTime(p.paidAt)}</p></div></li>)}</ul> : <p className="px-4 py-4 text-[12.5px] text-slate-500">No payments recorded.</p>}
          </SectionCard>
          <SectionCard title="Recovery records" subtitle="Approved additional work not present on this invoice" flush>
            {d.recoveries.length ? <ul className="divide-y divide-white/[0.04]">{d.recoveries.map((r) => <li key={r.id} className="flex items-center gap-3 px-4 py-2.5 text-[12.5px]"><div className="min-w-0 flex-1"><p className="truncate text-slate-100">{r.description}</p><p className="text-[11.5px] text-slate-500">{humanize(r.type)}</p></div><span className="tabular font-semibold text-slate-100">{fmtMoney(r.amount, inv.currency)}</span><StatusBadge status={r.status} /></li>)}</ul> : <p className="px-4 py-4 text-[12.5px] text-slate-500">No missing approved work.</p>}
          </SectionCard>
        </div>
      </div>

      <Modal open={creditOpen} onClose={()=>showCredit(false)} title="Record credit note" size="sm" footer={
        <Button loading={act.loading} disabled={act.loading || !credit.reference.trim() || !credit.reason.trim()
          || !(Number(credit.amount)>0) || Number(credit.amount)>balance || !/^\d+(?:\.\d{1,2})?$/.test(credit.amount)}
          onClick={async ()=>{
            if(await act.run({path:'credits',body:credit})) {
              showCredit(false);
              setCredit({amount:'',reference:'',reason:''});
            }
          }}>Apply credit</Button>}>
        <div className="space-y-3">
          <p className="text-sm">Record an already issued credit against {inv.number}. This permanently reduces the balance without recording a payment.</p>
          <Field label="Credit note reference" required><Input maxLength={80} value={credit.reference} onChange={e=>setCredit({...credit,reference:e.target.value})}/></Field>
          <Field label="Amount" required hint={'Open balance '+fmtMoney(balance,inv.currency)}><Input type="number" min="0.01" max={balance} step="0.01" value={credit.amount} onChange={e=>setCredit({...credit,amount:e.target.value})}/></Field>
          <Field label="Reason" required><Input maxLength={300} value={credit.reason} onChange={e=>setCredit({...credit,reason:e.target.value})}/></Field>
        </div>
      </Modal>
      <Modal open={pay} onClose={() => setPay(false)} title="Record a payment" size="sm" footer={<><Button variant="secondary" onClick={() => setPay(false)}>Cancel</Button><Button loading={act.loading} disabled={act.loading || !(Number(payment.amount) > 0) || Number(payment.amount) > Number(balance.toFixed(2))} onClick={async () => { const ok = await act.run({ path: 'payments', body: { requestId, amount: payment.amount, method: payment.method, reference: payment.reference } }); if (ok) { setPay(false); setRequestId(crypto.randomUUID()); setPayment({ amount:'', method:'BANK_TRANSFER', reference:'' }); } }}>Record payment</Button></>}>
        <div className="space-y-3">
          <Field label={`Amount (${inv.currency})`} required hint={`Outstanding balance ${fmtMoney(balance, inv.currency)}`}><Input type="number" min="0.01" step="0.01" value={payment.amount} onChange={(e) => setPayment({ ...payment, amount: e.target.value })} /></Field>
          <Field label="Method"><Select value={payment.method} onChange={(e) => setPayment({ ...payment, method: e.target.value })}>{['BANK_TRANSFER', 'CHEQUE', 'CASH', 'CARD', 'UPI', 'OTHER'].map((m) => <option key={m} value={m}>{humanize(m)}</option>)}</Select></Field>
          <Field label="Reference"><Input value={payment.reference} onChange={(e) => setPayment({ ...payment, reference: e.target.value })} placeholder="Bank reference / cheque number" /></Field>
        </div>
      </Modal>
    </div>
  );
}
