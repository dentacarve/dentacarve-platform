/**
 * Customer-facing display helpers shared by the web portal and the mobile app
 * (hoisted from apps/web/src/lib/customer/logic.ts + apps/mobile/src/lib/format.ts,
 * which were kept byte-for-byte identical). Pure: no DOM / React Native imports.
 */
import { formatMoney, minorDigits } from '../money';
import { DEFAULT_WORKFLOW } from '../seed/workflow';
import { areConsecutive, isValidFdi } from '../teeth';
import type { StatusTone } from './status';

const MINUTE = 60_000;

/** "5 h 14 m", "0 h 48 m", "2 d 3 h" — tabular, matches the mockups. */
export function formatDurationShort(totalMinutes: number): string {
  const m = Math.max(0, Math.floor(totalMinutes));
  const days = Math.floor(m / 1440);
  const hours = Math.floor((m % 1440) / 60);
  const mins = m % 60;
  if (days > 0) return `${days} d ${hours} h`;
  return `${hours} h ${String(mins).padStart(2, '0')} m`;
}

export interface SlaDisplay {
  label: string;
  tone: StatusTone;
  /** Minutes left (negative when overdue); null when no clock. */
  minutesLeft: number | null;
}

/**
 * SLA countdown for a case. Paused statuses show "Clock paused"; stopped
 * (review / payment / done) and not-yet-started statuses show nothing
 * time-critical. `now` accepts a Date (mobile) or epoch ms (web).
 */
export function formatSla(
  slaDueAt: string | null | undefined,
  status: string,
  now: Date | number = Date.now(),
): SlaDisplay {
  const behaviour = DEFAULT_WORKFLOW.statuses.find((s) => s.code === status)?.sla;
  if (behaviour === 'PAUSED') return { label: 'Clock paused', tone: 'neutral', minutesLeft: null };
  if (!slaDueAt || behaviour === 'STOPPED' || behaviour === 'NOT_STARTED')
    return { label: '', tone: 'neutral', minutesLeft: null };
  const nowMs = typeof now === 'number' ? now : now.getTime();
  const minutesLeft = Math.floor((new Date(slaDueAt).getTime() - nowMs) / MINUTE);
  if (minutesLeft < 0)
    return { label: `Overdue ${formatDurationShort(-minutesLeft)}`, tone: 'danger', minutesLeft };
  return {
    label: `Due in ${formatDurationShort(minutesLeft)}`,
    tone: minutesLeft < 60 ? 'warning' : 'neutral',
    minutesLeft,
  };
}

/** Tier promise from minutes: 180 → "3 h", 1440 → "24 h", with optional lower bound "2–3 h". */
export function formatTurnaround(
  durationMinutes: number,
  minDurationMinutes?: number | null,
): string {
  const h = (n: number) => (n % 60 === 0 ? String(n / 60) : (n / 60).toFixed(1));
  if (minDurationMinutes && minDurationMinutes < durationMinutes)
    return `${h(minDurationMinutes)}–${h(durationMinutes)} h`;
  return `${h(durationMinutes)} h`;
}

/** "tooth 16" · "teeth 11, 21" · "teeth 24–26" (consecutive run on one arch) · "full arch". */
export function teethLabel(teeth: readonly number[]): string {
  const valid = teeth.filter(isValidFdi);
  if (valid.length === 0) return 'full arch';
  if (valid.length === 1) return `tooth ${valid[0]}`;
  const sorted = [...valid].sort((a, b) => a - b);
  if (valid.length >= 3 && areConsecutive([...valid]))
    return `teeth ${sorted[0]}–${sorted[sorted.length - 1]}`;
  return `teeth ${sorted.join(', ')}`;
}

/** Bare teeth for tables: "16", "24–26", "11, 21", "Full arch". */
export function teethShort(teeth: readonly number[]): string {
  const l = teethLabel(teeth);
  return l === 'full arch' ? 'Full arch' : l.replace(/^(teeth|tooth) /, '');
}

export function formatPrice(
  amountMinor: number | null | undefined,
  currency: string | null | undefined,
  locale = 'en-US',
): string {
  if (amountMinor == null || !currency) return '—';
  return formatMoney({ amountMinor, currency }, locale, { compact: true });
}

/** Whole-currency short form for buttons: "Approve & pay $22". */
export function formatPriceShort(amountMinor: number, currency: string, locale = 'en-US'): string {
  return formatMoney({ amountMinor, currency }, locale, {
    compact: amountMinor % 10 ** minorDigits(currency) === 0,
  });
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 10 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`;
}

/** Case type display name without the "(…)" detail. */
export const shortName = (name: string): string => name.split(' (')[0] ?? name;

const COUNTRY_CURRENCY: Record<string, string> = {
  IN: 'INR',
  US: 'USD',
  GB: 'GBP',
  AE: 'AED',
  SA: 'SAR',
  AU: 'AUD',
  CA: 'CAD',
  SG: 'SGD',
  DE: 'EUR',
  FR: 'EUR',
  IT: 'EUR',
  ES: 'EUR',
  NL: 'EUR',
  IE: 'EUR',
};

/** Default billing currency for an onboarding country. */
export function currencyForCountry(country: string): string {
  return COUNTRY_CURRENCY[country.toUpperCase()] ?? 'USD';
}
