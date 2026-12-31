import { ReviewHint } from '../../components/ChangeReview';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { GitPullRequestArrow, Plus } from 'lucide-react';
import { Column, DataTable, FilterBar, SearchInput } from '../../components/DataTable';
import { Button, PageHeader, StatusBadge, Modal, Field, Input, Textarea, Select, SectionCard } from '../../components/ui';
import { useList } from '../../hooks/useList';
import { useAction } from '../../hooks/useAction';
import { useAuth } from '../../stores/auth';
import { api } from '../../api/client';
import { fmtDate, fmtMoney, humanize } from '../../lib/format';

export interface ChangeRequest { id: string; number: string; purchaseOrderId: string; customerId: string; title: string; description?: string; source: string; status: string; additionalCost: number; proposedPrice?: number; currency: string; productionStatusAtRequest?: string; productionProgressAtRequest?: number; requiresRevisedQuotation?: boolean; affectedItems?: string; createdAt: string }
interface Order { id: string; number: string; customerId: string; status: string; currency: string }
interface Customer { id: string; name: string }

const FLOW = ['DETECTED', 'COSTING_REQUIRED', 'PENDING_INTERNAL_APPROVAL', 'CUSTOMER_APPROVAL_PENDING', 'APPROVED', 'IMPLEMENTED', 'INVOICED', 'PAID', 'CLOSED'];
const TRANSITIONS: Record<string, string[]> = {
  DETECTED: ['UNDER_REVIEW', 'COSTING_REQUIRED', 'REJECTED', 'COMMERCIALLY_WAIVED'], UNDER_REVIEW: ['COSTING_REQUIRED', 'PENDING_INTERNAL_APPROVAL', 'REJECTED', 'COMMERCIALLY_WAIVED'], COSTING_REQUIRED: ['PENDING_INTERNAL_APPROVAL', 'REJECTED', 'COMMERCIALLY_WAIVED'], PENDING_INTERNAL_APPROVAL: ['CUSTOMER_APPROVAL_PENDING', 'REJECTED'], CUSTOMER_APPROVAL_PENDING: ['APPROVED', 'REJECTED', 'COMMERCIALLY_WAIVED'], APPROVED: ['IMPLEMENTED', 'INVOICED'], IMPLEMENTED: ['INVOICED'], INVOICED: ['PARTIALLY_PAID', 'PAID'], PARTIALLY_PAID: ['PAID'], PAID: ['CLOSED'], REJECTED: ['CLOSED'], COMMERCIALLY_WAIVED: ['CLOSED'], CLOSED: [],
};
export { FLOW, TRANSITIONS };

export default function ChangeRequests() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const currency = user?.organization?.currency ?? 'INR';
  const canWrite = user?.permissions?.includes('*') || user?.permissions?.includes('changes:write');
  const [createOpen, setCreateOpen] = useState(params.get('new') === '1');
  const list = useList<ChangeRequest>('/change-requests', {status: params.get('status') || undefined});
  const orders = useList<Order>('/orders', {}, 100);
  const customers = useList<Customer>('/customers', {}, 100);
  const orderMap = useMemo(() => new Map(orders.rows?.map((o) => [o.id, o])), [orders.rows]);
  const customerMap = useMemo(() => new Map(customers.rows?.map((c) => [c.id, c.name])), [customers.rows]);

  const columns: Column<ChangeRequest>[] = [
    { key: 'number', header: 'Request', render: (c) => <span className="font-mono text-[12.5px] font-medium text-slate-100">{c.number}</span> },
    { key: 'title', header: 'Change', render: (c) => <div className="min-w-0"><p className="truncate text-slate-100">{c.title}</p><p className="truncate text-[11.5px] text-slate-500">{humanize(c.source)} · {orderMap.get(c.purchaseOrderId)?.number ?? 'Order'}</p></div> },
    { key: 'customer', header: 'Customer', render: (c) => <span className="text-slate-300">{customerMap.get(c.customerId) ?? '—'}</span> },
    { key: 'status', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
    { key: 'additionalCost', header: 'Additional cost', align: 'right', render: (c) => <span className="tabular text-slate-200">{fmtMoney(c.additionalCost, c.currency)}</span> },
    { key: 'proposedPrice', header: 'Proposed price', align: 'right', render: (c) => <span className="tabular font-semibold text-slate-100">{c.proposedPrice ? fmtMoney(c.proposedPrice, c.currency) : 'Not costed'}</span> },
    { key: 'createdAt', header: 'Raised', render: (c) => <span className="text-slate-400">{fmtDate(c.createdAt)}</span> },
  ];

  return (
    <div>
      <PageHeader title="Change Requests" subtitle="Every customer change after the order: detected, costed, approved, implemented, invoiced and paid." actions={canWrite ? <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Log change request</Button> : undefined} />
      <div className="mb-3 flex flex-wrap gap-2">
        {['', 'DETECTED', 'COSTING_REQUIRED', 'PENDING_INTERNAL_APPROVAL', 'CUSTOMER_APPROVAL_PENDING', 'APPROVED', 'IMPLEMENTED', 'INVOICED', 'PAID', 'REJECTED', 'COMMERCIALLY_WAIVED', 'CLOSED'].map((s) => (
          <button key={s || 'all'} onClick={() => { setParams(s ? {status:s} : {}); list.setPage(1); }} className={`border px-3 py-1.5 text-[12.5px] font-medium transition ${(params.get('status') || '') === s ? 'border-white bg-white text-black' : 'border-white/[0.1] text-slate-400 hover:text-white'}`}>{s ? humanize(s) : 'All'}</button>
        ))}
      </div>
      <FilterBar><SearchInput value={list.q} onChange={(v) => { list.setQ(v); list.setPage(1); }} placeholder="Search change request…" /><span className="ml-auto self-center text-[12px] text-slate-500">{list.meta?.total ?? 0} requests</span></FilterBar>
      <DataTable columns={columns} rows={list.rows} meta={list.meta} loading={list.loading} error={list.error} onPage={list.setPage} onRowClick={(c) => navigate(`/change-requests/${c.id}`)} emptyTitle="No change requests" emptyDescription="Customer changes detected on documents or logged manually appear here." />
      <CreateChangeRequest open={createOpen} onClose={() => setCreateOpen(false)} orders={orders.rows ?? []} customers={customers.rows ?? []} preselectedOrder={params.get('order') ?? undefined} currency={currency} />
    </div>
  );
}

export function CreateChangeRequest({ open, onClose, orders, customers, preselectedOrder, currency }: { open: boolean; onClose: () => void; orders: Order[]; customers: Customer[]; preselectedOrder?: string; currency: string }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({ purchaseOrderId: preselectedOrder ?? '', title: '', description: '', source: 'CUSTOMER_EMAIL', affectedItems: '', requiresRevisedQuotation: true });
  const [items, setItems] = useState<Array<{ category: string; description: string; quantity: string; unitCost: string; chargePrice: string }>>([{ category: 'ADDITIONAL_WORK', description: '', quantity: '1', unitCost: '0', chargePrice: '0' }]);
  const create = useAction(async (input: unknown) => api.post<ChangeRequest>('/change-requests', input), { success: 'Change request logged', invalidate: ['change-requests', 'orders'] });
  const cost = items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.unitCost) || 0), 0);
  const submit = async () => {
    if (!form.purchaseOrderId || !form.title.trim()) return;
    const res = await create.run({ ...form, items: items.map((i) => ({ ...i, quantity: i.quantity || '0', unitCost: i.unitCost || '0', chargePrice: i.chargePrice || '0' })) });
    if (res?.id) { onClose(); navigate(`/change-requests/${res.id}`); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Log a customer change request" size="lg" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={create.loading} disabled={!form.purchaseOrderId || !form.title.trim()} onClick={() => void submit()}>Log change request</Button></>}>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label="Purchase order" required><Select value={form.purchaseOrderId} onChange={(e) => setForm({ ...form, purchaseOrderId: e.target.value })}><option value="">Select order…</option>{orders.map((o) => <option key={o.id} value={o.id}>{o.number}</option>)}</Select></Field>
        <Field label="Source"><Select value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })}>{['CUSTOMER_EMAIL', 'REVISED_PO', 'PHONE_CALL', 'MEETING', 'ENGINEERING_CHANGE', 'OTHER'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</Select></Field>
        <div className="md:col-span-2"><Field label="Title" required><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Additional zinc-nickel coating on all brackets" /></Field></div>
        <div className="md:col-span-2"><Field label="Description"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          {form.description.trim() && <details className="mt-2">
            <summary className="cursor-pointer">AI reviewer suggestion · local, advisory only</summary>
            <ReviewHint text={form.title + ' ' + form.description}/>
          </details>}
        </div>
        <Field label="Affected items"><Input value={form.affectedItems} onChange={(e) => setForm({ ...form, affectedItems: e.target.value })} placeholder="All units on the order" /></Field>
        <Field label="Requires revised quotation"><Select value={form.requiresRevisedQuotation ? 'yes' : 'no'} onChange={(e) => setForm({ ...form, requiresRevisedQuotation: e.target.value === 'yes' })}><option value="yes">Yes</option><option value="no">No</option></Select></Field>
      </div>
      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between"><p className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">Additional work items · estimated cost {fmtMoney(cost, currency)}</p><Button variant="secondary" size="sm" onClick={() => setItems((i) => [...i, { category: 'ADDITIONAL_WORK', description: '', quantity: '1', unitCost: '0', chargePrice: '0' }])}><Plus className="h-3.5 w-3.5" /> Add item</Button></div>
        <div className="space-y-2">
          {items.map((it, i) => (
            <div key={i} className="grid grid-cols-[140px_1fr_70px_100px_100px] gap-2">
              <Select aria-label="Category" value={it.category} onChange={(e) => setItems((a) => a.map((x, idx) => (idx === i ? { ...x, category: e.target.value } : x)))}>{['ADDITIONAL_WORK', 'MATERIAL', 'MACHINING', 'COATING', 'INSPECTION', 'PACKAGING', 'FREIGHT', 'TOOLING', 'OTHER'].map((c) => <option key={c} value={c}>{humanize(c)}</option>)}</Select>
              <Input aria-label="Description" placeholder="Description of additional work" value={it.description} onChange={(e) => setItems((a) => a.map((x, idx) => (idx === i ? { ...x, description: e.target.value } : x)))} />
              <Input aria-label="Quantity" type="number" min="0" value={it.quantity} onChange={(e) => setItems((a) => a.map((x, idx) => (idx === i ? { ...x, quantity: e.target.value } : x)))} />
              <Input aria-label="Unit cost" type="number" min="0" step="0.01" placeholder="Unit cost" value={it.unitCost} onChange={(e) => setItems((a) => a.map((x, idx) => (idx === i ? { ...x, unitCost: e.target.value } : x)))} />
              <Input aria-label="Charge price" type="number" min="0" step="0.01" placeholder="Charge" value={it.chargePrice} onChange={(e) => setItems((a) => a.map((x, idx) => (idx === i ? { ...x, chargePrice: e.target.value } : x)))} />
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11.5px] text-slate-500">Items are provisional until costing is completed. The proposed price is confirmed on the request page.</p>
      </div>
    </Modal>
  );
}

export function ChangeFlowBar({ status }: { status: string }) {
  const idx = FLOW.indexOf(status);
  return (
    <ol className="flex flex-wrap items-center gap-1.5">
      {FLOW.map((s, i) => <li key={s} className={`flex items-center gap-1.5 ${i > idx ? 'opacity-40' : ''}`}><span className={`h-2 w-2 ${i === idx ? 'bg-brand-400' : i < idx ? 'bg-emerald-400' : 'bg-slate-600'}`} /><span className="text-[11.5px] text-slate-300">{humanize(s)}</span>{i < FLOW.length - 1 && <span className="mx-1 h-px w-4 bg-white/10" />}</li>)}
    </ol>
  );
}

export function ChangeStat({ label, value, currency }: { label: string; value?: number | null; currency: string }) {
  return <SectionCard title={label}><p className="tabular text-[20px] font-semibold text-slate-50">{value === null || value === undefined ? '—' : fmtMoney(value, currency)}</p></SectionCard>;
}
