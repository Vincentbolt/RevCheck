import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Search } from 'lucide-react';
import { ReactNode } from 'react';
import { EmptyState, ErrorState, LoadingBlock, Button } from './ui';

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  sortable?: boolean;
  className?: string;
  align?: 'right' | 'left' | 'center';
}

export interface ListMeta { page: number; pageSize: number; total: number; totalPages: number }

export function DataTable<T extends { id: string }>({ columns, rows, meta, loading, error, onRowClick, onPage, onSort, sort, emptyAction, emptyTitle = 'No records found', emptyDescription, dense, rowClassName, footer }: {
  columns: Array<Column<T>>;
  rows: T[] | undefined;
  meta?: ListMeta;
  loading?: boolean;
  error?: string | null;
  onRowClick?: (row: T) => void;
  onPage?: (page: number) => void;
  onSort?: (field: string, dir: 'asc' | 'desc') => void;
  sort?: { by: string; dir: 'asc' | 'desc' };
  emptyAction?: ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  dense?: boolean;
  rowClassName?: (row: T) => string;
  footer?: ReactNode;
}) {
  if (loading && !rows) return <LoadingBlock />;
  if (error) return <div className="p-1"><ErrorState message={error} /></div>;
  if (!rows?.length) return <div className="card"><EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} /></div>;

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Scrollable table">
        <table className="min-w-full divide-y divide-white/[0.06]">
          <thead className="bg-white/[0.02]">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={`th ${c.align === 'right' ? 'text-right' : ''} ${c.className ?? ''}`} aria-sort={sort?.by === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {c.sortable && onSort ? (
                    <button className="inline-flex items-center gap-1 transition hover:text-slate-200" onClick={() => onSort(c.key, sort?.by === c.key && sort.dir === 'asc' ? 'desc' : 'asc')}>
                      {c.header}
                      {sort?.by === c.key ? (sort.dir === 'asc' ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />) : null}
                    </button>
                  ) : c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {rows.map((row) => (
              <tr
                key={row.id}
                tabIndex={onRowClick ? 0 : undefined}
                className={`transition-colors ${onRowClick ? 'cursor-pointer outline-none focus-visible:bg-brand-950/60' : ''} hover:bg-white/[0.035] ${rowClassName?.(row) ?? ''}`}
                onClick={e => { if (!(e.target as Element).closest("button, a, input, select, textarea, label")) onRowClick?.(row); }}
                onKeyDown={(e) => { if (e.target === e.currentTarget && onRowClick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onRowClick(row); } }}
              >
                {columns.map((c) => (
                  <td key={c.key} className={`td ${dense ? '!py-2' : ''} ${c.align === 'right' ? 'text-right tabular' : ''} ${c.className ?? ''}`}>
                    {c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? '—')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer}
      {meta && meta.totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-white/[0.015] px-4 py-2.5">
          <p className="text-[12px] text-slate-500">
            Page <span className="font-semibold text-slate-300">{meta.page}</span> of {meta.totalPages} · {meta.total.toLocaleString('en-IN')} record{meta.total === 1 ? '' : 's'}
          </p>
          <div className="flex items-center gap-1.5">
            <Button variant="secondary" size="sm" disabled={meta.page <= 1} onClick={() => onPage?.(meta.page - 1)}>
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </Button>
            <Button variant="secondary" size="sm" disabled={meta.page >= meta.totalPages} onClick={() => onPage?.(meta.page + 1)}>
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
      {meta && meta.totalPages <= 1 && (
        <div className="border-t border-white/[0.06] bg-white/[0.015] px-4 py-2 text-[12px] text-slate-500">{meta.total.toLocaleString('en-IN')} record{meta.total === 1 ? '' : 's'}</div>
      )}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className = '' }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={`relative ${className}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
      <input className="input pl-9" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} aria-label={placeholder} />
    </div>
  );
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="mb-4 flex flex-wrap items-center gap-3">{children}</div>;
}
