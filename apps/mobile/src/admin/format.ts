/** Display helpers for the admin area: same output as the website's lib/format.ts (English). */
import { formatMoney } from '@dd/shared';

export function money(
  amountMinor: number | null | undefined,
  currency: string | null | undefined,
  compact = false,
) {
  if (amountMinor === null || amountMinor === undefined || !currency) return '—';
  return formatMoney({ amountMinor, currency }, 'en-US', { compact });
}

export function credits(centi: number | null | undefined) {
  if (centi === null || centi === undefined) return '—';
  const v = centi / 100;
  return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

export function bytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

const dtf = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
const df = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const dateTime = (iso: string | null | undefined) => (iso ? dtf.format(new Date(iso)) : '—');
export const date = (iso: string | null | undefined) => (iso ? df.format(new Date(iso)) : '—');

export function ago(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return '—';
  const s = Math.round((now - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export const num = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : n.toLocaleString('en-US');

export const titleCase = (code: string) =>
  code
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

/** Local calendar day as 'YYYY-MM-DD'. */
export function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 'YYYY-MM-DD' → local Date, or null when it is not a real day. */
export function parseDay(v: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isoDay(d) === v ? d : null;
}

export const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoDay(d);
};
