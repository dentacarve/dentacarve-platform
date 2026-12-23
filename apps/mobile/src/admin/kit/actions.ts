import { useCallback, useRef, useState } from 'react';
import { type QueryKey, useQueryClient } from '@tanstack/react-query';
import { NetworkError, isApiError } from '@dd/api-client';
import { toast } from './toast';

export function errorMessage(e: unknown): string {
  if (isApiError(e))
    return e.status === 403
      ? 'You do not have permission to do this.'
      : e.message || `Request failed (${e.status})`;
  if (e instanceof NetworkError) return 'Cannot reach the server. Check your connection.';
  return e instanceof Error ? e.message : 'Something went wrong';
}

/**
 * Run a change: one at a time, toast the result, refresh the given queries.
 * `rethrow` keeps the error for the caller (sheets show it inline).
 */
export function useAction() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const running = useRef(false);
  const run = useCallback(
    async <T>(
      key: string,
      fn: () => Promise<T>,
      opts: { success?: string; invalidate?: QueryKey[]; rethrow?: boolean } = {},
    ): Promise<T | undefined> => {
      if (running.current) return undefined;
      running.current = true;
      setBusy(key);
      try {
        const r = await fn();
        if (opts.success) toast(opts.success);
        await Promise.all(
          (opts.invalidate ?? []).map((k) => qc.invalidateQueries({ queryKey: k })),
        );
        return r;
      } catch (e) {
        if (opts.rethrow) throw e;
        toast(errorMessage(e), 'error');
        return undefined;
      } finally {
        running.current = false;
        setBusy(null);
      }
    },
    [qc],
  );
  return { run, busy };
}
