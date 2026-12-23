/**
 * Pure helpers for the admin analytics page (kept free of React so they can be
 * unit-tested in node).
 */
import type { AnalyticsAcquisition } from '@dd/shared';

/** Shown wherever a section is empty: why visitor data may be missing. */
export const CONSENT_NOTE =
  'Visitor, page and click events are recorded only after a visitor accepts analytics cookies. Sign-ups, orders and payments are recorded by the server either way.';

export const RANGE_PRESETS = [7, 30, 90] as const;

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Last `days` days including today (UTC, as the API buckets by UTC day). */
export function lastDays(days: number, now = new Date()): { from: string; to: string } {
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const from = new Date(to.getTime() - (days - 1) * 86_400_000);
  return { from: isoDay(from), to: isoDay(to) };
}

/** Which preset (if any) a range matches, so the preset button shows as active. */
export function matchingPreset(
  range: { from: string; to: string },
  now = new Date(),
): number | null {
  for (const d of RANGE_PRESETS) {
    const r = lastDays(d, now);
    if (r.from === range.from && r.to === range.to) return d;
  }
  return null;
}

/** Compact `key=value` chips for event properties (objects are JSON, long values clipped). */
export function propertyChips(
  props: Record<string, unknown>,
  max = 60,
): { key: string; text: string; full: string }[] {
  return Object.entries(props)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => {
      const value = typeof v === 'object' ? JSON.stringify(v) : String(v);
      const full = `${k}=${value}`;
      return { key: k, full, text: full.length > max ? `${full.slice(0, max - 1)}…` : full };
    });
}

export interface TouchRow {
  source: string;
  medium: string;
  first: number;
  last: number;
}

/** First-touch (rows) vs last-touch sign-ups per source / medium, largest first. */
export function touchComparison(a: AnalyticsAcquisition): TouchRow[] {
  const map = new Map<string, TouchRow>();
  const get = (source: string, medium: string) => {
    const k = `${source}\u0000${medium}`;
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

/** Sign-ups per source (first and last touch), top `limit` for a small bar chart. */
export function signupsBySource(
  a: AnalyticsAcquisition,
  limit = 8,
): { source: string; first: number; last: number }[] {
  const map = new Map<string, { source: string; first: number; last: number }>();
  for (const r of touchComparison(a)) {
    const x = map.get(r.source) ?? { source: r.source, first: 0, last: 0 };
    x.first += r.first;
    x.last += r.last;
    map.set(r.source, x);
  }
  return [...map.values()].sort((x, y) => y.first - x.first || y.last - x.last).slice(0, limit);
}

/** "12.5%" with at most one decimal; "—" for no base. */
export function pctLabel(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${Math.round(v * 10) / 10}%`;
}

/** Short day label for chart axes ("13 Dec"). */
export function dayLabel(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}
