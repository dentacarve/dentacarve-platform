'use client';
import type { SlaRisk } from '@dd/shared';
import { Clock, PauseCircle } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useCaseLabels } from '@/lib/i18n/case-labels';
import { fmt, useFormat } from '@/lib/i18n/client';

const TONE: Record<SlaRisk, string> = {
  BREACHED: 'bg-danger-bg text-danger',
  AT_RISK: 'bg-warning-bg text-warning',
  ON_TRACK: 'bg-border/70 text-ink',
  PAUSED: 'bg-border/70 text-ink-muted',
  NONE: 'bg-border/50 text-ink-muted',
};
/** English labels (admin filters); the chip itself uses caseKit.sla.risk. */
export const RISK_LABEL: Record<SlaRisk, string> = {
  BREACHED: 'Breached',
  AT_RISK: 'At risk',
  ON_TRACK: 'On track',
  PAUSED: 'Paused',
  NONE: 'No SLA',
};

/** Live SLA countdown (FR-058 colours: on track / at risk / breached). */
export function SlaChip({
  dueAt,
  risk,
  now,
  showDue = true,
}: {
  dueAt: string | null;
  risk: SlaRisk;
  now: number;
  showDue?: boolean;
}) {
  const L = useCaseLabels();
  const f = useFormat();
  const riskLabel = L.t.sla.risk;
  const minutes = dueAt ? Math.round((new Date(dueAt).getTime() - now) / 60_000) : null;
  const live: SlaRisk =
    risk === 'PAUSED' || risk === 'NONE'
      ? risk
      : minutes !== null && minutes <= 0
        ? 'BREACHED'
        : risk;
  return (
    <div className="flex flex-col items-start gap-0.5">
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-chip font-semibold whitespace-nowrap',
          TONE[live],
        )}
        title={riskLabel[live]}
      >
        {live === 'PAUSED' ? (
          <PauseCircle className="size-3.5" aria-hidden />
        ) : (
          <Clock className="size-3.5" aria-hidden />
        )}
        {live === 'PAUSED'
          ? riskLabel.PAUSED
          : minutes === null
            ? '—'
            : minutes <= 0
              ? fmt(L.t.sla.over, { time: L.countdown(-minutes) })
              : L.countdown(minutes)}
        <span className="sr-only"> ({riskLabel[live]})</span>
      </span>
      {showDue && dueAt ? (
        <span className="text-caption text-ink-muted">
          {fmt(L.t.sla.due, { time: f.time(dueAt) })}
        </span>
      ) : null}
    </div>
  );
}
