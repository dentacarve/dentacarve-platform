'use client';
import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { errorMessage } from '@/components/ui/states';
import type { Loaded } from './adapter';

/**
 * Runs a mutation (the earlier app pattern: useTransition-style busy flag + refresh), toasts
 * the outcome and invalidates the given queries. Results from the adapter with
 * `source: 'stub'` are reported as preview-only so nobody thinks it was saved.
 */
export function useAction() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(
    async <D>(
      key: string,
      fn: () => Promise<Loaded<D> | D>,
      opts: { success: string; invalidate?: QueryKey[]; rethrow?: boolean },
    ): Promise<Loaded<D> | D | undefined> => {
      setBusy(key);
      try {
        const r = await fn();
        const stubbed =
          !!r && typeof r === 'object' && 'source' in r && (r as Loaded<D>).source === 'stub';
        if (stubbed)
          toast.info('Preview only', {
            description: 'This endpoint is not deployed on the API yet — nothing was saved.',
          });
        else toast.success(opts.success);
        await Promise.all(
          (opts.invalidate ?? []).map((k) => qc.invalidateQueries({ queryKey: k })),
        );
        return r;
      } catch (e) {
        if (opts.rethrow) throw e;
        toast.error(errorMessage(e));
        return undefined;
      } finally {
        setBusy(null);
      }
    },
    [qc],
  );
  return { run, busy };
}

/** Ticks every `ms` so SLA countdowns stay live without refetching. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Toast for mutations run inside a ConfirmDialog (errors stay in the dialog). */
export function notify(r: unknown, success: string) {
  const stubbed =
    !!r && typeof r === 'object' && 'source' in r && (r as { source: string }).source === 'stub';
  if (stubbed)
    toast.info('Preview only', {
      description: 'This endpoint is not deployed on the API yet — nothing was saved.',
    });
  else toast.success(success);
}
