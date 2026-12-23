import { type AnalyticsAcquisition, rangeDays, toIsoDay } from '@dd/shared';

export interface Range {
  from: string;
  to: string;
}

/** Shown wherever a section is empty: why visitor data may be missing. */
export const CONSENT_NOTE =
  'Visitor, page and click events are recorded only after a visitor accepts analytics cookies. Sign-ups, orders and payments are recorded by the server either way.';

export const RANGE_PRESETS = [7, 30, 90] as const;
const MAX_DAYS = 401;

/** Last `days` days including today, in UTC like the API's buckets. */
export function lastDays(days: number, now = new Date()): Range {
  return {
    from: toIsoDay(new Date(now.getTime() - (days - 1) * 86_400_000)),
    to: toIsoDay(now),
  };
}

export function matchingPreset(range: Range): number | null {
  return (
    RANGE_PRESETS.find((d) => {
      const r = lastDays(d);
      return r.from === range.from && r.to === range.to;
    }) ?? null
  );
}

export function rangeProblem(range: Range): string | null {
  if (range.from > range.to) return '"From" must be on or before "To".';
  if (rangeDays(range.from, range.to) > MAX_DAYS) return 'Pick a period of at most 400 days.';
  return null;
}

/** "key=value" lines for event properties (objects as JSON, the same as the website). */
export function propertyLines(props: Record<string, unknown>): { key: string; value: string }[] {
  return Object.entries(props)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([key, v]) => ({ key, value: typeof v === 'object' ? JSON.stringify(v) : String(v) }));
}

export interface TouchRow {
  source: string;
  medium: string;
  first: number;
  last: number;
}

/** First-touch and last-touch sign-ups per source / medium, largest first. */
export function touchComparison(a: AnalyticsAcquisition): TouchRow[] {
  const map = new Map<string, TouchRow>();
  const get = (source: string, medium: string) => {
    const k = JSON.stringify([source, medium]);
    let r = map.get(k);
    if (!r) map.set(k, (r = { source, medium, first: 0, last: 0 }));
    return r;
  };
  for (const r of a.rows) if (r.signups > 0) get(r.source, r.medium).first += r.signups;
  for (const r of a.lastTouch) if (r.signups > 0) get(r.source, r.medium).last += r.signups;
  return [...map.values()].sort(
    (x, y) => Math.max(y.first, y.last) - Math.max(x.first, x.last) || y.first - x.first,
  );
}

export function signupsBySource(a: AnalyticsAcquisition, limit = 8) {
  const map = new Map<string, { source: string; first: number; last: number }>();
  for (const r of touchComparison(a)) {
    const x = map.get(r.source) ?? { source: r.source, first: 0, last: 0 };
    x.first += r.first;
    x.last += r.last;
    map.set(r.source, x);
  }
  return [...map.values()].sort((x, y) => y.first - x.first || y.last - x.last).slice(0, limit);
}

export function pctLabel(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${Math.round(v * 10) / 10}%`;
}

/** "13 Dec" */
export function dayLabel(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}
