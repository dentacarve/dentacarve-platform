import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

const tones = {
  neutral: 'bg-border/70 text-ink',
  success: 'bg-success-bg text-success',
  warning: 'bg-warning-bg text-warning',
  danger: 'bg-danger-bg text-danger',
  lime: 'bg-lime-200 text-ink',
  limeStrong: 'bg-lime-400 text-ink',
  dark: 'bg-primary text-on-primary',
  outline: 'border border-border bg-surface-raised text-ink',
} as const;
export type BadgeTone = keyof typeof tones;

export function Badge({
  tone = 'neutral',
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & { tone?: BadgeTone }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-chip font-semibold whitespace-nowrap',
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

export function TierBadge({ code, name }: { code: string; name?: string }) {
  const tone: BadgeTone = code === 'RUSH' ? 'limeStrong' : code === 'EXPRESS' ? 'lime' : 'neutral';
  const label = name
    ? name.replace(/\s*\(.*\)$/, '')
    : code.charAt(0) + code.slice(1).toLowerCase();
  return <Badge tone={tone}>{label}</Badge>;
}

const STATUS_TONE: Record<string, BadgeTone> = {
  intake: 'neutral',
  production: 'lime',
  review: 'success',
  payment: 'warning',
  done: 'success',
  cancelled: 'danger',
  draft: 'outline',
};
export function StatusBadge({ label, category }: { label: string; category?: string }) {
  return <Badge tone={STATUS_TONE[category ?? ''] ?? 'neutral'}>{label}</Badge>;
}
