import { DEFAULT_WORKFLOW, type SlaRisk } from '@dd/shared';
import type { Tone } from '../../../theme';

export const statusLabel = (code: string) =>
  DEFAULT_WORKFLOW.statuses.find((s) => s.code === code)?.label ?? code;

export const RISK_LABEL: Record<SlaRisk, string> = {
  BREACHED: 'Breached',
  AT_RISK: 'At risk',
  ON_TRACK: 'On track',
  PAUSED: 'Paused',
  NONE: 'No SLA',
};

const RISK_TONE: Record<SlaRisk, Tone> = {
  BREACHED: 'danger',
  AT_RISK: 'warning',
  ON_TRACK: 'neutral',
  PAUSED: 'neutral',
  NONE: 'neutral',
};

/** Live countdown chip, same rules as the website's SlaChip. */
export function slaChip(
  dueAt: string | null,
  risk: SlaRisk,
  now: number,
): { label: string; tone: Tone } {
  if (risk === 'PAUSED') return { label: RISK_LABEL.PAUSED, tone: RISK_TONE.PAUSED };
  if (!dueAt) return { label: RISK_LABEL.NONE, tone: RISK_TONE[risk] };
  const minutes = Math.round((new Date(dueAt).getTime() - now) / 60_000);
  const a = Math.abs(minutes);
  const time = `${Math.floor(a / 60)}h ${String(a % 60).padStart(2, '0')}m`;
  const live = risk !== 'NONE' && minutes <= 0 ? 'BREACHED' : risk;
  return { label: minutes <= 0 ? `${time} over` : time, tone: RISK_TONE[live] };
}

export const tierChip = (code: string, name: string): { label: string; tone: Tone } => ({
  label: name.replace(/\s*\(.*\)$/, ''),
  tone: code === 'RUSH' ? 'rush' : code === 'EXPRESS' ? 'review' : 'neutral',
});

const CATEGORY_TONE: Record<string, Tone> = {
  production: 'review',
  review: 'success',
  payment: 'warning',
  done: 'success',
  cancelled: 'danger',
};
export const categoryTone = (category: string): Tone => CATEGORY_TONE[category] ?? 'neutral';
