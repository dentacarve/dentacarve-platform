'use client';
import { caseReasonLabel, type CaseStatusEvent } from '@dd/shared';
import { Check, Copy, MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { cn } from '@/lib/cn';
import { statusTone, type Tone } from '@/lib/customer/logic';
import { useCaseLabels } from '@/lib/i18n/case-labels';
import { fmt, useFormat, useLocale, useT } from '@/lib/i18n/client';

const TONE_TO_BADGE: Record<Tone, BadgeTone> = {
  neutral: 'neutral',
  success: 'success',
  warning: 'warning',
  danger: 'danger',
  review: 'lime',
};

export function CaseStatusBadge({ status, label }: { status: string; label?: string }) {
  const L = useCaseLabels();
  return <Badge tone={TONE_TO_BADGE[statusTone(status)]}>{L.status(status, label)}</Badge>;
}

/** Phase 4: source badge — the case started from a WhatsApp message (intakeChannel WHATSAPP). */
export function IntakeBadge({ channel, compact }: { channel?: string | null; compact?: boolean }) {
  const t = useT('caseKit').bits;
  if (channel !== 'WHATSAPP') return null;
  return (
    <Badge tone="lime" title={t.cameViaWhatsapp} data-testid="intake-whatsapp">
      <MessageCircle className="me-1 inline size-3.5 align-[-2px]" aria-hidden />
      {compact ? t.whatsapp : t.cameViaWhatsapp}
    </Badge>
  );
}

export function TierPill({ code, name }: { code: string; name?: string }) {
  const label = useCaseLabels().tier(code, name);
  if (code === 'RUSH') return <Badge tone="limeStrong">{label}</Badge>;
  return <span className="text-small text-ink">{label}</span>;
}

/** Live SLA text with the same rules as the app (paused / stopped / overdue). */
export function SlaText({
  dueAt,
  status,
  now,
}: {
  dueAt: string | null;
  status: string;
  now: number;
}) {
  const L = useCaseLabels();
  const s = L.sla(dueAt, status, now);
  if (!s.label) return <span className="text-ink-muted">—</span>;
  const cls =
    s.tone === 'danger'
      ? 'bg-danger-bg text-danger'
      : s.tone === 'warning'
        ? 'bg-warning-bg text-warning'
        : s.minutesLeft === null
          ? 'text-ink-muted'
          : 'text-ink';
  return (
    <span
      className={cn(
        'rounded-pill tabular-nums',
        s.tone === 'neutral' ? '' : 'px-2 py-0.5 text-chip font-semibold',
        cls,
      )}
    >
      {s.minutesLeft !== null && s.minutesLeft >= 0 ? L.duration(s.minutesLeft) : s.label}
    </span>
  );
}

export function Timeline({ events }: { events: CaseStatusEvent[] }) {
  const L = useCaseLabels();
  const f = useFormat();
  const locale = useLocale();
  if (!events.length)
    return <p className="text-small text-ink-muted">{L.t.bits.draftNotSubmitted}</p>;
  return (
    <ol className="relative flex flex-col gap-4 border-s-2 border-border ps-5">
      {events.map((e, i) => (
        <li key={`${e.at}-${i}`} className="relative">
          <span
            aria-hidden
            className={cn(
              'absolute top-1 -start-[27px] size-3 rounded-pill ring-4 ring-surface',
              i === events.length - 1 ? 'bg-lime-500' : 'bg-forest-700',
            )}
          />
          <p className="text-small font-semibold text-ink">{L.status(e.toStatus, e.label)}</p>
          <p className="text-caption text-ink-muted">
            {f.dateTime(e.at)}
            {/* The designer's own words when there are some, else why it moved. */}
            {(e.note ?? caseReasonLabel(e.reasonCode, locale))
              ? ` · ${e.note ?? caseReasonLabel(e.reasonCode, locale)}`
              : ''}
          </p>
        </li>
      ))}
    </ol>
  );
}

export function CopyButton({
  value,
  label,
  onDark,
}: {
  value: string;
  label: string;
  onDark?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const t = useT('caseKit').bits;
  return (
    <button
      type="button"
      aria-label={fmt(t.copyLabel, { label })}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          /* clipboard blocked: the value is selectable */
        }
      }}
      className={cn(
        'inline-flex h-8 items-center gap-1 rounded-pill px-3 text-caption font-bold',
        copied
          ? 'bg-lime-400 text-ink'
          : onDark
            ? 'border border-forest-600 bg-forest-800 text-on-dark'
            : 'bg-accent-soft text-forest-700',
      )}
    >
      {copied ? (
        <Check className="size-3.5" aria-hidden />
      ) : (
        <Copy className="size-3.5" aria-hidden />
      )}
      {copied ? t.copied : t.copy}
      <span className="sr-only" aria-live="polite">
        {copied ? fmt(t.labelCopied, { label }) : ''}
      </span>
    </button>
  );
}

/** Label / value row used on summaries. */
export function Row({
  label,
  value,
  strong,
}: {
  label: string;
  value: React.ReactNode;
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1 text-small">
      <span className="text-ink-muted">{label}</span>
      <span
        className={cn('text-end tabular-nums text-ink', strong ? 'font-bold' : 'font-semibold')}
      >
        {value}
      </span>
    </div>
  );
}
