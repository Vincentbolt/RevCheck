import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { api } from '../../api/client';
import { useList } from '../../hooks/useList';
import { useAuth, can } from '../../stores/auth';
import { Button, PageHeader, StatusBadge, Tab, Tabs } from '../../components/ui';
import { DataTable, FilterBar, SearchInput, type Column } from '../../components/DataTable';
import { fmtMoney, fmtPct, humanize } from '../../lib/format';
import type { Quotation, QuotationDetail } from './QuotationDetail';

const STATUSES = ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT', 'CUSTOMER_ACCEPTED', 'CUSTOMER_REJECTED', 'REVISED', 'EXPIRED', 'CANCELLED'];
const PAGE_SIZE = 15;
export default function QuotationsList() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const writable = can(user?.permissions, 'quotations:write');
  const list = useList<Quotation>('/quotations', {}, PAGE_SIZE);
  const rows = list.rows;
  const meta = list.meta;
  const details = useQueries({
    queries: (rows ?? []).map((x) => ({ queryKey: ['quotations', x.id], queryFn: () => api.get<QuotationDetail>(`/quotations/${x.id}`), staleTime: 60_000 })),
  });
  const detailFor = useMemo(() => new Map((rows ?? []).map((x, i) => [x.id, details[i]] as const)), [rows, details]);

  const columns: Array<Column<Quotation>> = [
    { key: 'number', header: 'Quotation', render: (x) => <span className="font-mono text-[12.5px] font-medium text-slate-100">{x.number}</span> },
    {
      key: 'customerId', header: 'Customer', className: 'min-w-[200px] max-w-[300px]',
      render: (x) => {
        const dt = detailFor.get(x.id);
        if (!dt || dt.isPending) return <span className="skeleton inline-block h-3.5 w-32" aria-hidden="true" />;
        return <span className="block truncate text-slate-300">{dt.data?.data.customer?.name ?? '—'}</span>;
      },
    },
    { key: 'currentVersion', header: 'Version', render: (x) => <span className="tabular text-slate-400">v{x.currentVersion}</span> },
    {
      key: 'total', header: 'Total', align: 'right',
      render: (x) => {
        const dt = detailFor.get(x.id);
        if (!dt || dt.isPending) return <span className="skeleton inline-block h-3.5 w-16" aria-hidden="true" />;
        return <span className="tabular font-semibold text-slate-100">{dt.data ? fmtMoney(dt.data.data.current.total, dt.data.data.current.currency) : '—'}</span>;
      },
    },
    { key: 'targetMarginPct', header: 'Target margin', align: 'right', render: (x) => <span className="tabular text-slate-300">{fmtPct(x.targetMarginPct)}</span> },
    { key: 'status', header: 'Status', render: (x) => <StatusBadge status={x.status} /> },
  ];


  return (
    <div>
      <PageHeader
        title="Quotations"
        subtitle="Quotes issued to customers, from first draft to the customer's decision. Open a quotation to review versions, submit it or record the outcome."
        actions={writable && <Button onClick={() => navigate('/quotations/new')}><Plus className="h-4 w-4" />New quotation</Button>}
      />
      <div className="mb-4 overflow-x-auto">
        <Tabs value={list.status} onChange={(s) => { list.setPage(1); list.setStatus(s); }}>
          <Tab id="" label="All" />
          {STATUSES.map((s) => <Tab key={s} id={s} label={humanize(s)} />)}
        </Tabs>
      </div>
      <FilterBar>
        <SearchInput value={list.q} onChange={(v) => { list.setQ(v); list.setPage(1); }} placeholder="Search by quotation number…" className="w-full sm:w-72" />
      </FilterBar>
      <DataTable<Quotation>
        columns={columns}
        rows={rows}
        meta={meta}
        loading={list.loading}
        error={list.error}
        onPage={list.setPage}
        onRowClick={(x) => navigate(`/quotations/${x.id}`)}
        emptyTitle={list.status ? `No ${humanize(list.status).toLowerCase()} quotations` : 'No quotations found'}
        emptyDescription={list.status ? `No matching quotations are ${humanize(list.status).toLowerCase()}.` : list.q ? `No quotation number matches “${list.q}”.` : 'Create a quotation to start quoting a customer.'}
        emptyAction={!list.status && !list.q && writable ? <Button onClick={() => navigate('/quotations/new')}><Plus className="h-4 w-4" />New quotation</Button> : undefined}
      />
    </div>
  );
}
