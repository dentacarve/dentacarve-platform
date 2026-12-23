import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Card({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn(
        'rounded-card-lg border border-border/70 bg-surface p-5 shadow-card-soft md:p-6',
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({
  title,
  description,
  actions,
  className,
  as: As = 'h2',
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  as?: 'h2' | 'h3';
}) {
  return (
    <div className={cn('mb-4 flex flex-wrap items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <As className="font-heading text-h-3 font-semibold text-ink">{title}</As>
        {description ? <p className="mt-0.5 text-small text-ink-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** KPI tile like the mockups' top row. */
export function StatCard({
  label,
  value,
  hint,
  badge,
  tone = 'default',
  children,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  badge?: ReactNode;
  tone?: 'default' | 'danger' | 'warning';
  children?: ReactNode;
}) {
  return (
    <Card className="flex min-w-0 flex-col gap-1.5 p-5 md:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-small text-ink-muted">{label}</span>
        {badge}
      </div>
      <span
        className={cn(
          'font-heading text-h-2 font-semibold',
          tone === 'danger' ? 'text-danger' : tone === 'warning' ? 'text-warning' : 'text-ink',
        )}
      >
        {value}
      </span>
      {children}
      {hint ? <span className="text-caption text-ink-muted">{hint}</span> : null}
    </Card>
  );
}

export function Meter({
  value,
  max,
  tone = 'forest',
  label,
}: {
  value: number;
  max: number;
  tone?: 'forest' | 'warning' | 'danger';
  label?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className="h-2 w-full overflow-hidden rounded-pill bg-border"
      role="meter"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
    >
      <div
        className={cn(
          'h-full rounded-pill',
          tone === 'danger'
            ? 'bg-danger'
            : tone === 'warning'
              ? 'bg-warning-icon'
              : 'bg-forest-700',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
