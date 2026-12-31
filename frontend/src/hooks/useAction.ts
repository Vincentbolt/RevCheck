import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { api, errorMessage } from '../api/client';
import { useToast } from '../components/ui';

/** Mutation helper with toasts, loading state and cache invalidation — used for every write action. */
export function useAction<TVariables, TResult = unknown>(
  fn: (vars: TVariables) => Promise<{ data: TResult }>,
  opts: { success?: string | ((r: TResult) => string); invalidate?: unknown[]; onError?: (e: unknown) => void } = {},
) {
  const qc = useQueryClient();
  const { push } = useToast();
  const [loading, setLoading] = useState(false);
  const run = useCallback(async (vars: TVariables): Promise<TResult | undefined> => {
    setLoading(true);
    try {
      const { data } = await fn(vars);
      if (opts.success) push('success', typeof opts.success === 'function' ? opts.success(data) : opts.success);
      (opts.invalidate ?? []).forEach((k) => qc.invalidateQueries({ queryKey: k === undefined ? undefined : [k] }));
      return data;
    } catch (e) {
      push('error', errorMessage(e));
      opts.onError?.(e);
      return undefined;
    } finally { setLoading(false); }
  }, [fn, opts.success, opts.invalidate, opts.onError, qc, push]);
  return { run, loading };
}
