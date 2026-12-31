import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ChevronRight, ShoppingCart, Upload } from 'lucide-react';
import { Column, DataTable, FilterBar, SearchInput } from '../../components/DataTable';
import { Button, PageHeader, StatusBadge, SeverityBadge } from '../../components/ui';
import { useList } from '../../hooks/useList';
import { useAuth } from '../../stores/auth';
import { fmtDate, fmtMoney, fmtNum, humanize } from '../../lib/format';

interface OrderRow { id: string; number: string; status: string; verificationStatus?: string; riskLevel?: string; total: number | string; currency: string; orderDate?: string; deliveryDate?: string; revisionLabel?: string | null; createdAt?: string; customerId: string }
interface Customer { id: string; name: string; code: string }

const STATUSES = ['RECEIVED', 'UNDER_VERIFICATION', 'VERIFIED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'IN_PRODUCTION', 'COMPLETED', 'CANCELLED'];

export default function OrdersList() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const status = params.get('status') ?? '';
  const risk = params.get('risk') ?? '';
  const verification = params.get('verification') ?? '';
  const list = useList<OrderRow>('/orders', { risk: risk || undefined, status: status || undefined, verification: verification || undefined });
  const customers = useList<Customer>('/customers', {}, 100);
  const customerName = useMemo(() => new Map(customers.rows?.map((c) => [c.id, c.name])), [customers.rows]);
  const canWrite = user?.permissions?.includes('*') || user?.permissions?.includes('orders:write');

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    list.setPage(1);
    setParams(next, { replace: true });
  };

  const columns: Column<OrderRow>[] = [
    { key: 'number', header: 'Order', sortable: true, render: (o) => (
      <div className="flex items-center gap-2">
        <span className="font-mono text-[12.5px] font-medium text-slate-100">{o.number}</span>
        {o.revisionLabel && <span className="bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-slate-400 ring-1 ring-white/10">{o.revisionLabel}</span>}
      </div>
    ) },
    { key: 'customer', header: 'Customer', render: (o) => <span className="text-slate-300">{customerName.get(o.customerId) ?? '—'}</span> },
    { key: 'orderDate', header: 'Order date', sortable: true, render: (o) => <span className="text-slate-400">{fmtDate(o.orderDate)}</span> },
    { key: 'deliveryDate', header: 'Delivery', render: (o) => <span className="text-slate-400">{fmtDate(o.deliveryDate)}</span> },
    { key: 'status', header: 'Status', render: (o) => <StatusBadge status={o.status} /> },
    { key: 'verificationStatus', header: 'Verification', render: (o) => o.verificationStatus ? <StatusBadge status={o.verificationStatus} /> : <span className="text-slate-600">—</span> },
    { key: 'riskLevel', header: 'Risk', render: (o) => o.riskLevel && o.riskLevel !== 'NONE' ? <SeverityBadge severity={o.riskLevel} /> : <span className="text-[12px] text-slate-500">No findings</span> },
    { key: 'total', header: 'Order value', align: 'right', sortable: true, render: (o) => <span className="tabular font-semibold text-slate-100">{fmtMoney(o.total, o.currency)}</span> },
  ];

  return (
    <div>
      <PageHeader
        title="Purchase Orders"
        subtitle="Every customer order, its verification status, risk level and commercial position."
        actions={(
          <>
            <Link to="/documents?upload=1"><Button variant="secondary"><Upload className="h-4 w-4" /> Upload order document</Button></Link>
            {canWrite && <Link to="/orders/new"><Button><ShoppingCart className="h-4 w-4" /> New purchase order</Button></Link>}
          </>
        )}
      />
      <div className="mb-3 flex flex-wrap gap-2">
        <button onClick={() => setFilter('status', '')} className={`border px-3 py-1.5 text-[12.5px] font-medium transition ${!status ? 'border-white bg-white text-black' : 'border-white/[0.1] text-slate-400 hover:text-white'}`}>All</button>
        {STATUSES.map((s) => (
          <button key={s} onClick={() => setFilter('status', s)} className={`border px-3 py-1.5 text-[12.5px] font-medium transition ${status === s ? 'border-white bg-white text-black' : 'border-white/[0.1] text-slate-400 hover:text-white'}`}>{humanize(s)}</button>
        ))}
      </div>
      <FilterBar>
        <SearchInput value={list.q} onChange={(v) => { list.setQ(v); list.setPage(1); }} placeholder="Search order number…" />
        <select className="input w-auto" value={verification} onChange={(e) => setFilter('verification', e.target.value)} aria-label="Verification status">
          <option value="">All verification states</option>
          {['PENDING', 'VERIFIED', 'FAILED'].map((v) => <option key={v} value={v}>{humanize(v)}</option>)}
        </select>
        <select className="input w-auto" value={risk} onChange={(e) => setFilter('risk', e.target.value)} aria-label="Risk level">
          <option value="">All risk levels</option>
          {['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((v) => <option key={v} value={v}>{humanize(v)} risk</option>)}
        </select>
        <span className="ml-auto self-center text-[12px] text-slate-500">{fmtNum(list.meta?.total)} orders</span>
      </FilterBar>
      {risk && (
        <div className="mb-3 flex items-center gap-2 border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-[12.5px] text-rose-200">
          <AlertTriangle className="h-4 w-4" /> Showing {humanize(risk)}-risk orders. <button className="underline" onClick={() => setFilter('risk', '')}>Clear</button>
        </div>
      )}
      <DataTable
        columns={columns}
        rows={list.rows}
        meta={list.meta}
        loading={list.loading}
        error={list.error}
        onPage={list.setPage}
        onSort={list.onSort}
        sort={list.sort.by ? list.sort : undefined}
        onRowClick={(o) => navigate(`/orders/${o.id}`)}
        rowClassName={(o) => (o.riskLevel === 'CRITICAL' ? 'border-l-2 border-l-rose-500' : '')}
        emptyTitle="No purchase orders yet"
        emptyDescription="Upload a customer PO document or create an order manually to start verification."
        emptyAction={canWrite ? <Link to="/orders/new"><Button>Create the first order</Button></Link> : undefined}
        footer={<div className="flex items-center justify-between px-4 py-2 text-[11.5px] text-slate-500"><span>Critical-risk orders are marked with a red edge.</span><Link to="/risk" className="inline-flex items-center gap-1 text-brand-300 hover:text-brand-200">Risk overview <ChevronRight className="h-3 w-3" /></Link></div>}
      />
      {list.rows?.some((o) => o.status === 'RECEIVED' && o.verificationStatus === 'PENDING') && (
        <p className="mt-3 text-[12px] text-slate-500">{list.rows.filter((o) => o.status === 'RECEIVED' && o.verificationStatus === 'PENDING').length} order(s) on this page still need verification before submission.</p>
      )}
    </div>
  );
}
