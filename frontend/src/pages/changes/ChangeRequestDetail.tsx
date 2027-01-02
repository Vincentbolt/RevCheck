import ReviewLink from './ReviewLink';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Check, X } from 'lucide-react';
import { api } from '../../api/client';
import { Button, PageHeader, SectionCard, StatusBadge, KeyValue, ErrorState, LoadingBlock, Modal, Field, Textarea, Input, Select, Tabs, Tab, Badge } from '../../components/ui';
import { useAction } from '../../hooks/useAction';
import { can, useAuth } from '../../stores/auth';
import { fmtDateTime, fmtMoney, fmtNum, humanize } from '../../lib/format';
import { TRANSITIONS, FLOW } from './ChangeRequests';

interface Item { id: string; category: string; description: string; quantity: number; unitCost: number; totalCost: number; chargePrice: number }
interface History { id: string; toStatus: string; fromStatus?: string; note?: string; actorId?: string; createdAt: string }
interface Request { id: string; number: string; purchaseOrderId: string; customerId: string; title: string; description?: string; source: string; status: string; additionalCost: number; proposedPrice?: number; currency: string; productionStatusAtRequest?: string; productionProgressAtRequest?: number; requiresRevisedQuotation?: boolean; affectedItems?: string; customerMessage?: string; createdAt: string }
interface Detail { request: Request; items: Item[]; history: History[]; approvals: Array<{ id: string; status: string; currentStep?: number; createdAt?: string }> }

export default function ChangeRequestDetail() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const canWrite = user?.permissions?.includes('*') || user?.permissions?.includes('changes:write');
  const q = useQuery({ queryKey: ['change-request', id], queryFn: () => api.get<Detail>(`/change-requests/${id}`) });
  const order = useQuery({ queryKey: ['order', q.data?.data.request.purchaseOrderId], queryFn: () => api.get<{ order: { number: string }; customer: { name: string } }>(`/orders/${q.data!.data.request.purchaseOrderId}`), enabled: Boolean(q.data?.data.request.purchaseOrderId) });
  const [tab, setTab] = useState('details');
  const [transition, setTransition] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [costing, setCosting] = useState<{ open: boolean; items: Item[]; proposedPrice: string; customerMessage: string }>({ open: false, items: [], proposedPrice: '', customerMessage: '' });
  const [decision, setDecision] = useState<'APPROVED' | 'REJECTED' | 'COMMERCIALLY_WAIVED' | null>(null);
  const [decisionNote, setDecisionNote] = useState('');

  const refresh = () => void q.refetch();
  const act = useAction(async (a: { path: string; body?: unknown }) => api.post(`/change-requests/${id}/${a.path}`, a.body), { success: 'Change request updated', invalidate: ['change-request', 'change-requests', 'order', 'orders', 'dashboard', 'recovery'] });

  if (q.isLoading) return <LoadingBlock label="Loading change request" />;
  if (q.error || !q.data) return <ErrorState message={q.error?.message} onRetry={refresh} />;
  const r = q.data.data.request;
  const next = TRANSITIONS[r.status] ?? [];
  const cost = q.data.data.items.reduce((s, i) => s + Number(i.totalCost ?? 0), 0);

  return (
    <div>
      <PageHeader title={r.title} subtitle={`${r.number} · ${humanize(r.source)} · raised ${fmtDateTime(r.createdAt)}`} breadcrumb={<Link to="/change-requests" className="inline-flex items-center gap-1 text-slate-400 hover:text-white"><ArrowLeft className="h-3.5 w-3.5" /> Change requests</Link>}
        meta={<><StatusBadge status={r.status} />{order.data && <Link to={`/orders/${r.purchaseOrderId}`} className="text-[12.5px] text-brand-300 hover:text-brand-200">{order.data.data.order.number} · {order.data.data.customer.name}</Link>}</>}
        actions={canWrite && (r.status === 'COSTING_REQUIRED' || r.status === 'DETECTED' || r.status === 'UNDER_REVIEW') ? <Button onClick={() => setCosting({ open: true, items: q.data!.data.items.map((i) => ({ ...i })), proposedPrice: r.proposedPrice ? String(r.proposedPrice) : '', customerMessage: r.customerMessage ?? '' })}>Complete costing</Button> : undefined}
      />
      <SectionCard className="mb-4" title="Lifecycle" subtitle="Approvals, invoices and payments update this history automatically.">
        <ol className="flex flex-wrap items-center gap-1.5">
          {FLOW.map((s, i) => { const idx = FLOW.indexOf(r.status); const offFlow = idx < 0; return (<li key={s} className={`flex items-center gap-1.5 ${offFlow || i > idx ? 'opacity-40' : ''}`}><span className={`h-2 w-2 ${!offFlow && i === idx ? 'bg-brand-400' : !offFlow && i < idx ? 'bg-emerald-400' : 'bg-slate-600'}`} /><span className="text-[11.5px] text-slate-300">{humanize(s)}</span>{i < FLOW.length - 1 && <span className="mx-1 h-px w-3 bg-white/10" />}</li>); })}
        </ol>
        {['REJECTED', 'COMMERCIALLY_WAIVED'].includes(r.status) && <p className="mt-2 text-[12px] text-slate-400">This request ended as <StatusBadge status={r.status} />.</p>}
        {r.status === 'PENDING_INTERNAL_APPROVAL' && can(user?.permissions, 'approvals:read') &&
          <Link className="mt-4 inline-block text-sm text-brand-300" to="/approvals">Review approval tasks →</Link>}
        {['APPROVED','IMPLEMENTED','INVOICED','PARTIALLY_PAID'].includes(r.status) && can(user?.permissions, 'recovery:read') &&
          <Link className="mt-4 inline-block text-sm text-brand-300" to="/invoices">Review invoices and payments →</Link>}
        {next.length > 0 && canWrite && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-slate-500">Move to:</span>
            {next.map((s) => <Button key={s} variant="secondary" size="sm" onClick={() => { setTransition(s); setNote(''); }}>{humanize(s)}</Button>)}
          </div>
        )}
        {r.status === 'CUSTOMER_APPROVAL_PENDING' && can(user?.permissions, 'changes:approve') && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.06] pt-4">
            <ReviewLink key={id} id={id!}/>
            <span className="text-[12px] text-slate-500">Record customer decision:</span>
            <Button variant="success" size="sm" onClick={() => { setDecision('APPROVED'); setDecisionNote(''); }}><Check className="h-3.5 w-3.5" /> Approved by customer</Button>
            <Button variant="danger" size="sm" onClick={() => { setDecision('REJECTED'); setDecisionNote(''); }}><X className="h-3.5 w-3.5" /> Rejected by customer</Button>
            <Button variant="secondary" size="sm" onClick={() => { setDecision('COMMERCIALLY_WAIVED'); setDecisionNote(''); }}>Commercially waived</Button>
            <span className="text-[11.5px] text-slate-600">RevCheck never contacts the customer; the decision is recorded here.</span>
          </div>
        )}
      </SectionCard>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <SectionCard title="Additional cost" subtitle="Sum of item costs"><p className="tabular text-[20px] font-semibold text-slate-50">{fmtMoney(r.additionalCost, r.currency)}</p></SectionCard>
        <SectionCard title="Proposed price" subtitle="Charged to the customer"><p className="tabular text-[20px] font-semibold text-slate-50">{r.proposedPrice ? fmtMoney(r.proposedPrice, r.currency) : <span className="text-[13px] font-medium text-amber-300">Costing required</span>}</p></SectionCard>
        <SectionCard title="Production at request" subtitle={`${humanize(r.productionStatusAtRequest ?? 'NOT_STARTED')}`}><p className="tabular text-[20px] font-semibold text-slate-50">{fmtNum(r.productionProgressAtRequest ?? 0)}%</p></SectionCard>
        <SectionCard title="Revised quotation" subtitle="Required when scope or price changes"><p className="text-[14px] font-semibold text-slate-50">{r.requiresRevisedQuotation ? 'Yes' : 'No'}</p></SectionCard>
      </div>

      <div className="mt-4"><Tabs value={tab} onChange={setTab}><Tab id="details" label="Details" /><Tab id="items" label="Items" count={q.data.data.items.length} /><Tab id="history" label="History" count={q.data.data.history.length} /><Tab id="approvals" label="Approvals" count={q.data.data.approvals.length} /></Tabs></div>

      {tab === 'details' && (
        <SectionCard className="mt-4" title="Change details">
          <KeyValue columns={2} items={[
            { label: 'Description', value: r.description },
            { label: 'Affected items', value: r.affectedItems },
            { label: 'Customer message', value: r.customerMessage },
            { label: 'Order', value: order.data ? `${order.data.data.order.number} — ${order.data.data.customer.name}` : r.purchaseOrderId },
          ]} />
        </SectionCard>
      )}
      {tab === 'items' && (
        <SectionCard className="mt-4" title="Additional work items" subtitle={`Estimated cost ${fmtMoney(cost, r.currency)} · the proposed price is set during costing`} flush>
          <div className="overflow-x-auto"><table className="min-w-full divide-y divide-white/[0.05] text-[12.5px]">
            <thead className="bg-white/[0.02]"><tr>{['Category', 'Description', 'Quantity', 'Unit cost', 'Total cost', 'Charge price'].map((h) => <th key={h} className="th text-right">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-white/[0.04]">{q.data.data.items.map((i) => <tr key={i.id}><td className="td text-left text-slate-300">{humanize(i.category)}</td><td className="td text-left text-slate-100">{i.description}</td><td className="td tabular text-right">{fmtNum(i.quantity, 2)}</td><td className="td tabular text-right">{fmtMoney(i.unitCost, r.currency)}</td><td className="td tabular text-right font-semibold">{fmtMoney(i.totalCost, r.currency)}</td><td className="td tabular text-right text-slate-400">{i.chargePrice ? fmtMoney(i.chargePrice, r.currency) : '—'}</td></tr>)}</tbody>
          </table></div>
        </SectionCard>
      )}
      {tab === 'history' && (
        <SectionCard className="mt-4" title="Immutable history" flush>
          <ol className="divide-y divide-white/[0.04]">
            {[...q.data.data.history].reverse().map((h) => <li key={h.id} className="flex items-start gap-3 px-4 py-3"><span className="mt-1.5 h-2 w-2 shrink-0 bg-brand-400" /><div className="min-w-0 flex-1"><p className="text-[13px] text-slate-200">{h.fromStatus ? `${humanize(h.fromStatus)} → ${humanize(h.toStatus)}` : humanize(h.toStatus)}</p>{h.note && <p className="text-[12px] text-slate-500">{h.note}</p>}</div><span className="text-[11.5px] text-slate-600">{fmtDateTime(h.createdAt)}</span></li>)}
          </ol>
        </SectionCard>
      )}
      {tab === 'approvals' && (
        <SectionCard className="mt-4" title="Internal approval" flush>
          {q.data.data.approvals.length ? <ul className="divide-y divide-white/[0.04]">{q.data.data.approvals.map((a) => <li key={a.id} className="flex items-center justify-between px-4 py-3 text-[13px]"><Link to="/approvals" className="text-slate-200 hover:text-white">Approval flow{a.currentStep !== undefined ? ` · step ${a.currentStep + 1}` : ''}</Link><StatusBadge status={a.status} /></li>)}</ul> : <p className="px-4 py-6 text-[12.5px] text-slate-500">No approval policy matched this change, or internal approval has not been requested yet.</p>}
          <div className="px-4 pb-3"><Link to="/approvals" className="text-[12px] font-medium text-brand-300 hover:text-brand-200">Open approval centre</Link></div>
        </SectionCard>
      )}

      <Modal open={transition !== null} onClose={() => setTransition(null)} title={`Move to ${humanize(transition ?? '')}`} size="sm" footer={<><Button variant="secondary" onClick={() => setTransition(null)}>Cancel</Button><Button loading={act.loading} onClick={async () => { if (transition && await act.run({ path: 'transition', body: { to: transition, note } })) setTransition(null); }}>Confirm</Button></>}>
        <Field label="Note (optional)"><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason for this transition" /></Field>
      </Modal>
      <Modal open={decision !== null} onClose={() => setDecision(null)} title={`Record customer decision: ${humanize(decision ?? '')}`} size="sm" footer={<><Button variant="secondary" onClick={() => setDecision(null)}>Cancel</Button><Button variant={decision === 'REJECTED' ? 'danger' : 'success'} disabled={decision === 'APPROVED' && !decisionNote.trim()} loading={act.loading} onClick={async () => { if (decision && await act.run({ path: 'customer-decision', body: { approved: decision === 'APPROVED', response: decisionNote, decision } })) setDecision(null); }}>Record decision</Button></>}>
        <Field label={decision === 'APPROVED' ? 'Customer approval reference (required)' : 'Customer response / reference'}><Textarea value={decisionNote} onChange={(e) => setDecisionNote(e.target.value)} placeholder="e.g. Approved by email on 14 Mar, reference PO amendment AM-12" /></Field>
      </Modal>
      <Modal open={costing.open} onClose={() => setCosting({ ...costing, open: false })} title="Complete costing" size="lg" footer={<><Button variant="secondary" onClick={() => setCosting({ ...costing, open: false })}>Cancel</Button><Button loading={act.loading} disabled={!costing.proposedPrice} onClick={async () => { if (await act.run({ path: 'cost', body: { items: costing.items.map((i) => ({ category: i.category, description: i.description, quantity: i.quantity, unitCost: i.unitCost, chargePrice: i.chargePrice })), proposedPrice: costing.proposedPrice, customerMessage: costing.customerMessage } })) setCosting({ ...costing, open: false }); }}>Save costing</Button></>}>
        <div className="space-y-2">
          {costing.items.map((i, idx) => (
            <div key={i.id ?? idx} className="grid grid-cols-[130px_1fr_80px_110px] gap-2">
              <Select aria-label="Category" value={i.category} onChange={(e) => setCosting((c) => ({ ...c, items: c.items.map((x, j) => (j === idx ? { ...x, category: e.target.value } : x)) }))}>{['ADDITIONAL_WORK', 'MATERIAL', 'MACHINING', 'COATING', 'INSPECTION', 'PACKAGING', 'FREIGHT', 'TOOLING', 'OTHER'].map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select>
              <Input aria-label="Description" value={i.description} onChange={(e) => setCosting((c) => ({ ...c, items: c.items.map((x, j) => (j === idx ? { ...x, description: e.target.value } : x)) }))} />
              <Input aria-label="Unit cost" type="number" step="0.01" value={i.unitCost} onChange={(e) => setCosting((c) => ({ ...c, items: c.items.map((x, j) => (j === idx ? { ...x, unitCost: Number(e.target.value) } : x)) }))} />
              <Input aria-label="Charge price" type="number" step="0.01" value={i.chargePrice} onChange={(e) => setCosting((c) => ({ ...c, items: c.items.map((x, j) => (j === idx ? { ...x, chargePrice: Number(e.target.value) } : x)) }))} />
            </div>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={`Proposed price (${r.currency})`} required hint="Defaults to cost at your standard margin; adjust as needed"><Input type="number" step="0.01" min="0" value={costing.proposedPrice} onChange={(e) => setCosting({ ...costing, proposedPrice: e.target.value })} /></Field>
          <Field label="Message to customer (draft)"><Textarea value={costing.customerMessage} onChange={(e) => setCosting({ ...costing, customerMessage: e.target.value })} /></Field>
        </div>
        <p className="mt-3 text-[11.5px] text-slate-500">Saving sends the request to the internal approval flow. The customer message is a draft only — RevCheck does not send external communication.</p>
      </Modal>
    </div>
  );
}
