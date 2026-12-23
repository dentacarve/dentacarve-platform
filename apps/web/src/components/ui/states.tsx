'use client';
import { isApiError, NetworkError } from '@dd/api-client';
import { AlertTriangle, FlaskConical, Inbox, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './button';

export function errorMessage(e: unknown): string {
  if (isApiError(e)) {
    if (e.status === 403) return 'You do not have permission to do this.';
    return e.message || `Request failed (${e.status})`;
  }
  if (e instanceof NetworkError)
    return 'Cannot reach the server. Check your connection and that the API is running.';
  if (e instanceof Error) return e.message;
  return 'Something went wrong';
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-border/70', className)} aria-hidden />;
}

export function LoadingBlock({ rows = 5, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-2.5 py-2">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
      <span className="sr-only">{label}…</span>
    </div>
  );
}

export function EmptyState({
  title,
  children,
  icon,
  action,
}: {
  title: string;
  children?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-border px-6 py-10 text-center">
      <span className="flex size-11 items-center justify-center rounded-pill bg-mint-200 text-ink">
        {icon ?? <Inbox className="size-5" aria-hidden />}
      </span>
      <p className="font-heading text-body font-semibold text-primary">{title}</p>
      {children ? <p className="max-w-md text-small text-ink-muted">{children}</p> : null}
      {action}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
  title = 'Could not load this',
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}) {
  const rid = isApiError(error)
    ? error.requestId
    : error instanceof NetworkError
      ? error.requestId
      : undefined;
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-2 rounded-card border border-danger/30 bg-danger-bg px-6 py-8 text-center"
    >
      <AlertTriangle className="size-6 text-danger" aria-hidden />
      <p className="font-heading text-body font-semibold text-danger">{title}</p>
      <p className="max-w-md text-small text-ink">{errorMessage(error)}</p>
      {rid ? <p className="font-mono text-caption text-ink-muted">Request ID {rid}</p> : null}
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RefreshCw className="size-3.5" aria-hidden /> Try again
        </Button>
      ) : null}
    </div>
  );
}

/** Shown when data comes from ./lib/api/stubs because the endpoint isn't deployed yet. */
export function StubBadge({ show, className }: { show: boolean | undefined; className?: string }) {
  if (!show) return null;
  return (
    <span
      title="This endpoint is not deployed on the API yet — showing preview data. Changes are not saved."
      className={cn(
        'inline-flex items-center gap-1 rounded-pill bg-warning-bg px-2.5 py-1 text-chip font-semibold text-warning',
        className,
      )}
    >
      <FlaskConical className="size-3.5" aria-hidden /> Preview data
    </span>
  );
}

/** Wraps a react-query result: loading → skeleton, error → error state, else children. */
export function QueryState<D>({
  q,
  children,
  rows,
  empty,
}: {
  q: {
    isPending: boolean;
    isError: boolean;
    error: unknown;
    data: D | undefined;
    refetch: () => unknown;
  };
  children: (d: D) => ReactNode;
  rows?: number;
  empty?: (d: D) => ReactNode | null;
}) {
  if (q.isPending) return <LoadingBlock rows={rows} />;
  if (q.isError || q.data === undefined)
    return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const e = empty?.(q.data);
  if (e) return <>{e}</>;
  return <>{children(q.data)}</>;
}
