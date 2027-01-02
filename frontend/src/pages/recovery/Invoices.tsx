import TallyUpload from "./TallyUpload";
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, Receipt } from 'lucide-react';
import { Column, DataTable, FilterBar, SearchInput } from '../../components/DataTable';
import { Button, PageHeader, StatusBadge, Modal, Field, Input, Select, ErrorState, LoadingBlock } from '../../components/ui';
import { useList } from '../../hooks/useList';
import { useAction } from '../../hooks/useAction';
import { useAuth } from '../../stores/auth';
import { api } from '../../api/client';
import { fmtDate, fmtMoney, humanize } from '../../lib/format';

interface Invoice { id: string; number: string; customerId: string; purchaseOrderId?: string; status: string; currency: string; subtotal: number; taxAmount: number; total: number; paidAmount: number; issuedAt?: string; dueDate?: string; balance?: number }
interface Customer { id: string; name: string }
interface Order { taxPct?: number; revisionLabel?: string; id: string; number: string; customerId: string; total: number; currency: string }

export default function Invoices() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const canWrite = user?.permissions?.includes('*') || user?.permissions?.includes('recovery:write');
  const [createOpen, setCreateOpen] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [tax, setTax] = useState('');
  const validTax = /^\d{1,12}(\.\d{1,2})?$/.test(tax);
  const list = useList<Invoice>('/invoices');
  const customers = useList<Customer>('/customers', {}, 100);
  const orders = useList<Order>('/orders', { status: 'APPROVED' }, 100);
  const create = useAction(async (id: string) => api.post<Invoice>(`/invoices/from-order/${id}?taxAmount=${encodeURIComponent(tax)}`, {}), { success: 'Invoice created from order', invalidate: ['invoices'] });
  const customerName = new Map(customers.rows?.map((c) => [c.id, c.name]));
  const balance = (i: Invoice) => i.balance ?? Number(i.total) - Number(i.paidAmount);

  const columns: Column<Invoice>[] = [
    { key: 'number', header: 'Invoice', render: (i) => <span className="font-mono text-[12.5px] font-medium text-slate-100">{i.number}</span> },
    { key: 'customer', header: 'Customer', render: (i) => <span className="text-slate-300">{customerName.get(i.customerId) ?? '—'}</span> },
    { key: 'issuedAt', header: 'Issued', render: (i) => <span className="text-slate-400">{fmtDate(i.issuedAt)}</span> },
    { key: 'dueDate', header: 'Due', render: (i) => <span className={i.dueDate && new Date(i.dueDate) < new Date() && balance(i) > 0 ? 'text-rose-300' : 'text-slate-400'}>{fmtDate(i.dueDate)}</span> },
    { key: 'total', header: 'Total', align: 'right', render: (i) => <span className="tabular text-slate-200">{fmtMoney(i.total, i.currency)}</span> },
    { key: 'paidAmount', header: 'Paid', align: 'right', render: (i) => <span className="tabular text-emerald-300">{fmtMoney(i.paidAmount, i.currency)}</span> },
    { key: 'balance', header: 'Balance', align: 'right', render: (i) => <span className="tabular font-semibold text-slate-100">{fmtMoney(balance(i), i.currency)}</span> },
    { key: 'status', header: 'Status', render: (i) => <StatusBadge status={i.status} /> },
  ];

  return (
    <div>
      <PageHeader title="Invoice Reconciliation" subtitle="Compare invoice lines with orders and review missing approved charges." actions={canWrite ? <><TallyUpload /><Button onClick={() => { setOrderId(''); setTax(''); setCreateOpen(true); }}><Plus className="h-4 w-4" /> Invoice from order</Button></> : undefined} />
      <FilterBar><SearchInput value={list.q} onChange={(v) => { list.setQ(v); list.setPage(1); }} placeholder="Search invoice number…" /><select className="input w-auto" value={list.status} onChange={(e) => list.setStatus(e.target.value)} aria-label="Status"><option value="">All statuses</option>{['ISSUED', 'PARTIALLY_PAID', 'PAID', 'SETTLED_WITH_CREDIT', 'OVERDUE'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}</select><span className="ml-auto self-center text-[12px] text-slate-500">{list.meta?.total ?? 0} invoices</span></FilterBar>
      <DataTable columns={columns} rows={list.rows} meta={list.meta} loading={list.loading} error={list.error} onPage={list.setPage} onRowClick={(i) => navigate(`/invoices/${i.id}`)} emptyTitle="No invoices yet" emptyDescription="Create an invoice from an approved order to reconcile it automatically." />
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create invoice from order" size="sm" footer={<><Button variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button><Button loading={create.loading} disabled={!orderId || !validTax} onClick={async () => { const inv = await create.run(orderId); if (inv?.id) { setCreateOpen(false); navigate(`/invoices/${inv.id}`); } }}>Create & reconcile</Button></>}>
        <Field label="Approved order" required hint="Approved additional work on the order is included by default">
          <Select value={orderId} onChange={(e) => { setOrderId(e.target.value); setTax(''); }}><option value="">Select order…</option>{(orders.rows ?? []).map((o) => <option key={o.id} value={o.id}>{o.number} · {o.revisionLabel || "Original"} · {fmtMoney(o.total, o.currency)}</option>)}</Select>
        </Field>
        {orderId && <div className="mt-3">
          <Field label="Confirmed invoice tax amount" required hint="Review tax on the order and additional work. Enter 0 only if no tax applies.">
            <Input aria-label="Confirmed invoice tax amount" inputMode="decimal" value={tax} onChange={e => setTax(e.target.value)} />
          </Field>
          <p className="mt-2 text-xs text-slate-400">Order tax rate · {orders.rows?.find(o => o.id === orderId)?.taxPct ?? '—'}%. Check earlier revisions for unbilled changes before creating the invoice.</p>
        </div>}
        {orders.loading && <LoadingBlock />}
        {orders.error && <ErrorState message={orders.error} />}
        <div className="mt-4 flex items-center gap-2 text-[12px] text-slate-500"><Receipt className="h-4 w-4" /> After creation the invoice is reconciled: every approved order line and change request is checked against the invoice lines.</div>
      </Modal>
    </div>
  );
}
