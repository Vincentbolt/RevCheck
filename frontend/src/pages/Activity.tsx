import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bot, ChevronRight, Filter, User } from 'lucide-react';
import { api } from '../api/client';
import { useList } from '../hooks/useList';
import { Badge, Button, Drawer, ErrorState, KeyValue, LoadingBlock, PageHeader } from '../components/ui';
import { DataTable, FilterBar, type Column } from '../components/DataTable';
import { fmtDateTime, humanize, titleCaseRole } from '../lib/format';

// ─── Types (verified against /audit-logs live responses) ─────────────────────
// actorName / beforeData / afterData are omitted by the API when null (Jackson non_null).
// The endpoint filters by action, entityType and actorId only — it has no free-text search.

interface AuditRow {
  id: string; createdAt: string; actorId?: string | null; actorName?: string | null; action: string; entityType: string; entityId?: string | null;
  entityLabel?: string | null; ipAddress?: string | null; beforeData?: unknown; afterData?: unknown;
}
interface Member { id: string; name: string }

function JsonBlock({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <p className="section-label mb-1.5">{label}</p>
      {value === undefined || value === null ? (
        <p className="border border-dashed border-white/[0.08] px-3 py-2.5 text-[12.5px] text-slate-500">No value snapshot was recorded for this event.</p>
      ) : (
        <pre className="max-h-72 overflow-auto border border-white/[0.08] bg-white/[0.02] p-3 font-mono text-[12px] leading-relaxed text-slate-300">{JSON.stringify(value, null, 2)}</pre>
      )}
    </div>
  );
}

export default function Activity() {
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [selected, setSelected] = useState<AuditRow | null>(null);

  const list = useList<AuditRow>('/audit-logs', { action: action || undefined, entityType: entityType || undefined }, 50);
  // Filter options are derived from real events: the most recent 200 rows, independent of the active filters.
  const facets = useQuery({ queryKey: ['audit-logs', 'facets'], queryFn: () => api.get<AuditRow[]>('/audit-logs', { pageSize: 200 }), staleTime: 60_000 });
  const members = useQuery({ queryKey: ['users'], queryFn: () => api.get<Member[]>('/users') });

  const nameById = useMemo(() => new Map((members.data?.data ?? []).map((m) => [m.id, m.name])), [members.data]);
  const actions = useMemo(() => [...new Set((facets.data?.data ?? []).map((r) => r.action))].sort(), [facets.data]);
  const types = useMemo(() => [...new Set((facets.data?.data ?? []).map((r) => r.entityType))].sort(), [facets.data]);

  const actorName = (r: AuditRow) => r.actorName ?? (r.actorId ? nameById.get(r.actorId) ?? r.actorId.slice(0, 8) : 'System');

  const columns: Array<Column<AuditRow>> = [
    { key: 'createdAt', header: 'Time', render: (r) => <span className="tabular text-slate-400">{fmtDateTime(r.createdAt)}</span> },
    {
      key: 'actor', header: 'Actor', render: (r) => (
        <span className="flex items-center gap-2 text-slate-200">
          {r.actorId ? <User className="h-3.5 w-3.5 text-slate-500" /> : <Bot className="h-3.5 w-3.5 text-slate-500" />}
          <span className={nameById.has(r.actorId ?? '') || r.actorName ? '' : 'font-mono text-[12px]'} title={r.actorId ?? 'No user was associated with this event'}>{actorName(r)}</span>
        </span>
      ),
    },
    {
      key: 'action', header: 'Action', render: (r) => (
        <div>
          <p className="font-medium text-slate-100">{humanize(r.action)}</p>
          <p className="font-mono text-[11px] text-slate-500">{r.action}</p>
        </div>
      ),
    },
    {
      key: 'entity', header: 'Record', render: (r) => (
        <div className="min-w-0">
          <p className="max-w-sm truncate text-slate-200" title={r.entityLabel ?? undefined}>{r.entityLabel ?? '—'}</p>
          <p className="text-[11.5px] text-slate-500">{titleCaseRole(r.entityType)}</p>
        </div>
      ),
    },
    { key: 'ipAddress', header: 'IP address', render: (r) => <span className="font-mono text-[12px] text-slate-500">{r.ipAddress ?? '—'}</span> },
    { key: 'open', header: '', align: 'right', render: () => <ChevronRight className="ml-auto h-4 w-4 text-slate-600" /> },
  ];

  return (
    <div>
      <PageHeader title="Activity History" subtitle="An append-only audit trail of every material change in your organisation: who did what, to which record, and from where." />

      <FilterBar>
        <div className="flex min-w-0 max-w-full items-center gap-2">
          <Filter className="h-4 w-4 text-slate-500" />
          <select className="input w-auto min-w-0 flex-1 sm:max-w-xs" value={action} onChange={(e) => { setAction(e.target.value); list.setPage(1); }} aria-label="Filter by action">
            <option value="">All actions</option>
            {actions.map((a) => <option key={a} value={a}>{humanize(a)}</option>)}
          </select>
        </div>
        <select className="input w-auto min-w-[160px]" value={entityType} onChange={(e) => { setEntityType(e.target.value); list.setPage(1); }} aria-label="Filter by record type">
          <option value="">All record types</option>
          {types.map((t) => <option key={t} value={t}>{titleCaseRole(t)}</option>)}
        </select>
        {(action || entityType) && <Button size="sm" variant="ghost" onClick={() => { setAction(''); setEntityType(''); list.setPage(1); }}>Clear filters</Button>}
        <span className="ml-auto text-[12px] text-slate-500">Filters are applied server-side across the whole history</span>
      </FilterBar>

      {list.error ? <ErrorState message={list.error} onRetry={() => void list.refetch()} /> : !list.rows ? <LoadingBlock label="Loading activity…" /> : (
        <DataTable
          columns={columns} rows={list.rows} meta={list.meta} loading={list.loading}
          onPage={(p) => list.setPage(p)} onRowClick={setSelected} dense
          emptyTitle="No activity matches these filters." emptyDescription="Try a different action or record type."
        />
      )}

      <Drawer open={Boolean(selected)} onClose={() => setSelected(null)} title="Event detail" subtitle={selected ? humanize(selected.action) : undefined} wide>
        {selected && (
          <div className="space-y-5">
            <KeyValue items={[
              { label: 'Time', value: fmtDateTime(selected.createdAt) },
              { label: 'Actor', value: actorName(selected) },
              { label: 'Action', value: <span className="font-mono text-[12.5px]">{selected.action}</span> },
              { label: 'Record type', value: titleCaseRole(selected.entityType) },
              { label: 'Record', value: selected.entityLabel ?? '—' },
              { label: 'Record ID', value: selected.entityId ? <span className="font-mono text-[12px] text-slate-300">{selected.entityId}</span> : '—' },
              { label: 'IP address', value: selected.ipAddress ? <span className="font-mono text-[12.5px]">{selected.ipAddress}</span> : '—' },
              { label: 'Event ID', value: <span className="font-mono text-[12px] text-slate-300">{selected.id}</span> },
            ]} />
            <div className="space-y-4">
              <JsonBlock label="Before" value={selected.beforeData} />
              <JsonBlock label="After" value={selected.afterData} />
            </div>
            {!selected.beforeData && !selected.afterData && (
              <p className="text-[12px] leading-relaxed text-slate-500"><Badge className="mr-2 bg-white/[0.04] text-slate-400 ring-white/10">Note</Badge>No before/after values were stored for this event — only the action, record, actor and source address are kept.</p>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
