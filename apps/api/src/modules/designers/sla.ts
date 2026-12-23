/** SLA risk classification (pure; unit-tested). */
import type { SlaRisk } from '@dd/shared';

export const PRODUCTION_STATUSES = [
  'READY_FOR_ASSIGNMENT',
  'ASSIGNED',
  'IN_DESIGN',
  'IN_QC',
  'PREVIEW_PROCESSING',
  'REVISION_REQUESTED',
];

/** Cases a designer is actively holding (capacity). */
export const DESIGNER_ACTIVE_STATUSES = [
  'ASSIGNED',
  'IN_DESIGN',
  'IN_QC',
  'PREVIEW_PROCESSING',
  'REVISION_REQUESTED',
];

export function slaRisk(
  c: {
    slaDueAt: Date | null;
    slaPausedAt: Date | null;
    slaStoppedAt: Date | null;
    slaBreached: boolean;
  },
  tierMinutes: number,
  atRiskBps: number,
  now = new Date(),
): { risk: SlaRisk; minutesRemaining: number | null } {
  if (!c.slaDueAt) return { risk: 'NONE', minutesRemaining: null };
  const minutesRemaining = Math.floor((c.slaDueAt.getTime() - now.getTime()) / 60_000);
  if (c.slaStoppedAt) return { risk: c.slaBreached ? 'BREACHED' : 'NONE', minutesRemaining };
  if (c.slaPausedAt) return { risk: 'PAUSED', minutesRemaining };
  if (minutesRemaining < 0 || c.slaBreached) return { risk: 'BREACHED', minutesRemaining };
  if (minutesRemaining * 10_000 <= tierMinutes * atRiskBps)
    return { risk: 'AT_RISK', minutesRemaining };
  return { risk: 'ON_TRACK', minutesRemaining };
}

export const RISK_ORDER: Record<SlaRisk, number> = {
  BREACHED: 0,
  AT_RISK: 1,
  ON_TRACK: 2,
  PAUSED: 3,
  NONE: 4,
};

/** Minute-of-day in a zone (shift windows). */
export function minuteOfDay(at: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return h * 60 + m;
}

export function onShift(
  p: { shiftStartMinute: number | null; shiftEndMinute: number | null; timeZone: string },
  at = new Date(),
): boolean {
  if (p.shiftStartMinute === null || p.shiftEndMinute === null) return true;
  const m = minuteOfDay(at, p.timeZone);
  return p.shiftStartMinute <= p.shiftEndMinute
    ? m >= p.shiftStartMinute && m < p.shiftEndMinute
    : m >= p.shiftStartMinute || m < p.shiftEndMinute; // overnight shift
}
