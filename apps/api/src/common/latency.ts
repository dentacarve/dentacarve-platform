/**
 * In-memory request latency stats per route (monitoring dashboard). No DB
 * writes per request (Neon cost rule); a bounded reservoir per route gives
 * p50/p95/p99. Per API instance and reset on restart — on serverless this is
 * per warm function instance, which is good enough for a hot-route signal.
 */
const RESERVOIR = 512;
const MAX_ROUTES = 400;

interface RouteStats {
  method: string;
  route: string;
  count: number;
  errors: number;
  max: number;
  samples: number[];
}

const stats = new Map<string, RouteStats>();
export const latencyWindowStartedAt = new Date();

export function recordLatency(method: string, route: string, status: number, ms: number): void {
  const key = `${method} ${route}`;
  let s = stats.get(key);
  if (!s) {
    if (stats.size >= MAX_ROUTES) return;
    s = { method, route, count: 0, errors: 0, max: 0, samples: [] };
    stats.set(key, s);
  }
  s.count++;
  if (status >= 500) s.errors++;
  if (ms > s.max) s.max = ms;
  if (s.samples.length < RESERVOIR) s.samples.push(ms);
  else {
    // reservoir sampling keeps a uniform sample of all requests
    const j = Math.floor(Math.random() * s.count);
    if (j < RESERVOIR) s.samples[j] = ms;
  }
}

function pct(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const i = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Math.round(sorted[Math.max(0, i)]! * 10) / 10;
}

export function latencySnapshot(): {
  route: string;
  method: string;
  count: number;
  errors: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
}[] {
  return [...stats.values()]
    .map((s) => {
      const sorted = [...s.samples].sort((a, b) => a - b);
      return {
        route: s.route,
        method: s.method,
        count: s.count,
        errors: s.errors,
        p50Ms: pct(sorted, 50),
        p95Ms: pct(sorted, 95),
        p99Ms: pct(sorted, 99),
        maxMs: Math.round(s.max * 10) / 10,
      };
    })
    .sort((a, b) => b.p95Ms * b.count - a.p95Ms * a.count);
}
