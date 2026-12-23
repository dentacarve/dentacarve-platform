import { formatMoney, minorDigits, parseMajor } from '@dd/shared';

export function money(
  amountMinor: number | null | undefined,
  currency: string | null | undefined,
  compact = false,
) {
  if (amountMinor === null || amountMinor === undefined || !currency) return '—';
  return formatMoney({ amountMinor, currency }, 'en-US', { compact });
}

/** Minor units to the plain number shown in a price box, using the currency's own decimals. */
export const toMajor = (minor: number, currency: string) => minor / 10 ** minorDigits(currency);

/** A typed price back to minor units (rounded to what the currency allows). */
export const toMinor = (major: string | number, currency: string) =>
  Math.round(Number(major) * 10 ** minorDigits(currency));

/** Step of a price box: 0.01 for USD, 1 for JPY, 0.001 for KWD. */
export const moneyStep = (currency: string) => String(10 ** -minorDigits(currency));

/** Money that is about to move: exact, and undefined when the text is not a clear amount. */
export function parseAmount(text: string, currency: string): number | undefined {
  try {
    return parseMajor(text, currency).amountMinor;
  } catch {
    return undefined;
  }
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
const tf = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });

export const dateTime = (iso: string | null | undefined) => (iso ? dtf.format(new Date(iso)) : '—');
export const date = (iso: string | null | undefined) => (iso ? df.format(new Date(iso)) : '—');
export const time = (iso: string | null | undefined) => (iso ? tf.format(new Date(iso)) : '—');

export function ago(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return '—';
  const s = Math.round((now - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export const teeth = (t: number[]) =>
  t.length === 0 ? '' : t.length > 2 && isRun(t) ? `${t[0]}–${t[t.length - 1]}` : t.join(', ');

function isRun(t: number[]) {
  return t.every((v, i) => i === 0 || Math.abs(v - t[i - 1]!) === 1);
}

export const initials = (name: string | null | undefined) =>
  (name ?? '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

export const titleCase = (code: string) =>
  code
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
