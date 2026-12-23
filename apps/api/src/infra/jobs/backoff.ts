/** Exponential backoff with jitter: base * 2^(attempt-1), capped, ±jitter. */
export interface BackoffOptions {
  baseMs?: number;
  maxMs?: number;
  /** 0..1 fraction of the delay used as +/- jitter */
  jitter?: number;
  random?: () => number;
}

export function backoffMs(attempt: number, opts: BackoffOptions = {}): number {
  const base = opts.baseMs ?? 30_000;
  const max = opts.maxMs ?? 60 * 60_000;
  const jitter = opts.jitter ?? 0.2;
  const rnd = opts.random ?? Math.random;
  const raw = Math.min(max, base * 2 ** Math.max(0, attempt - 1));
  const spread = raw * jitter;
  return Math.max(0, Math.round(raw - spread + rnd() * 2 * spread));
}
