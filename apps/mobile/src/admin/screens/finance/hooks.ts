import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../../kit';

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** One action at a time inside a sheet. Toasts sit under an open sheet, so errors are returned. */
export function useSheetAction() {
  const running = useRef(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      running.current = false;
      setBusy(null);
    }
  };
  return { run, busy, error, setError };
}

/**
 * Close a sheet that has just closed a sheet on top of it. iOS drops the second
 * dismissal while the first is still animating, which would leave it stuck open.
 */
export const afterSheetClosed = (fn: () => void) => setTimeout(fn, 450);
