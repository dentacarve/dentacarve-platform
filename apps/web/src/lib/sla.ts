import type { Risk } from './api/types';

/** FR-058: on track / at risk (≤ threshold % of the clock left) / breached. */
export function slaRisk(
  dueAt: string | null,
  totalMinutes: number | null,
  now: number,
  thresholdPct = 25,
): { risk: Risk; minutesLeft: number | null } {
  if (!dueAt) return { risk: 'none', minutesLeft: null };
  const left = Math.round((new Date(dueAt).getTime() - now) / 60_000);
  if (left <= 0) return { risk: 'breached', minutesLeft: left };
  const total = totalMinutes ?? 24 * 60;
  return { risk: left <= (total * thresholdPct) / 100 ? 'at_risk' : 'on_track', minutesLeft: left };
}

export function countdown(minutes: number | null): string {
  if (minutes === null) return '—';
  const neg = minutes < 0;
  const m = Math.abs(minutes);
  const h = Math.floor(m / 60);
  const mm = String(m % 60).padStart(2, '0');
  return `${neg ? '−' : ''}${h}h ${mm}m`;
}
