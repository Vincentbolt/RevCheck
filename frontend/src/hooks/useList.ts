import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../api/client';
import { ListMeta } from '../components/DataTable';

/** Standard paginated list query with page/search/status/sort state plus extra filters. */
export function useList<T>(endpoint: string, extraFilters: Record<string, string | number | boolean | undefined | null> = {}, pageSize = 15) {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<{ by: string; dir: 'asc' | 'desc' }>({ by: '', dir: 'desc' });

  const key = [endpoint, page, q, status, sort.by, sort.dir, JSON.stringify(extraFilters)];
  const query = useQuery<{ data: T[]; meta?: import('../api/client').Meta }, Error>({
    queryKey: key,
    queryFn: () => api.get<T[]>(endpoint, { page, pageSize, q: q || undefined, status: status || undefined, sortBy: sort.by || undefined, sortDir: sort.by ? sort.dir : undefined, ...extraFilters }),
    placeholderData: keepPreviousData,
  });
  const m = query.data?.meta;
  const meta: ListMeta | undefined = m ? { page: Number(m.page), pageSize: Number(m.pageSize), total: Number(m.total), totalPages: Number(m.totalPages) } : undefined;
  return {
    rows: query.data?.data, meta, loading: query.isFetching, error: query.error?.message ?? null,
    page, setPage, q, setQ, status, setStatus, sort,
    onSort: (by: string, dir: 'asc' | 'desc') => setSort({ by, dir }),
    refetch: query.refetch,
  };
}
