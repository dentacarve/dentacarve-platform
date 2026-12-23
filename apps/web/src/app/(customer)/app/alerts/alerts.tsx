'use client';
import type { NotificationDto } from '@dd/shared';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Bell, CheckCheck, CircleCheck, CreditCard, Eye, Package } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState, ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { api } from '@/lib/api/client';
import { useNow } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { qk, useNotifications } from '@/lib/customer/api';
import { fmt, useFormat, useT } from '@/lib/i18n/client';

function iconFor(code: string) {
  if (/PREVIEW|DESIGN/.test(code)) return { Icon: Eye, tone: 'bg-lime-200 text-forest-700' };
  if (/HOLD|INFO|REJECT|FAIL/.test(code))
    return { Icon: AlertCircle, tone: 'bg-danger-bg text-danger' };
  if (/PAY|INVOICE|CREDIT|PLAN|SUBSCRIPTION/.test(code))
    return { Icon: CreditCard, tone: 'bg-warning-bg text-warning' };
  if (/RELEASE|COMPLETE|FILES/.test(code))
    return { Icon: CircleCheck, tone: 'bg-success-bg text-success' };
  if (/CASE|ORDER|SUBMIT/.test(code)) return { Icon: Package, tone: 'bg-card text-forest-700' };
  return { Icon: Bell, tone: 'bg-card text-ink-muted' };
}

/** Alerts inbox (app Inbox): Today / Earlier, unread dot, tap → case, mark all read. */
export function Alerts() {
  const t = useT('account').alerts;
  const f = useFormat();
  const router = useRouter();
  const qc = useQueryClient();
  const now = useNow(60_000);
  const notes = useNotifications();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [marking, setMarking] = useState(false);
  const items = useMemo(
    () => (notes.data?.items ?? []).filter((n) => !unreadOnly || !n.readAt),
    [notes.data, unreadOnly],
  );
  const unread = (notes.data?.items ?? []).filter((n) => !n.readAt).length;
  const startOfDay = new Date(now).setHours(0, 0, 0, 0);
  const groups = [
    { label: t.today, items: items.filter((n) => Date.parse(n.createdAt) >= startOfDay) },
    { label: t.earlier, items: items.filter((n) => Date.parse(n.createdAt) < startOfDay) },
  ].filter((g) => g.items.length);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: qk.notifications });
    void qc.invalidateQueries({ queryKey: ['notifications', 'unread'] });
  };

  async function open(n: NotificationDto) {
    if (!n.readAt) {
      // Optimistic: the dot goes away straight away.
      qc.setQueryData(qk.notifications, (d: typeof notes.data) =>
        d
          ? {
              ...d,
              items: d.items.map((x) =>
                x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x,
              ),
            }
          : d,
      );
      void api.notifications.markRead({ ids: [n.id] }).then(refresh, () => undefined);
    }
    if (n.caseId)
      router.push(
        /PREVIEW/.test(n.eventCode) ? `/app/cases/${n.caseId}/review` : `/app/cases/${n.caseId}`,
      );
  }

  return (
    <>
      <PageHeader
        title={t.title}
        actions={
          <Button
            variant="onDark"
            disabled={!unread}
            loading={marking}
            onClick={async () => {
              setMarking(true);
              try {
                await api.notifications.markRead({ all: true });
                refresh();
              } catch (e) {
                toast.error(errorMessage(e));
              } finally {
                setMarking(false);
              }
            }}
          >
            <CheckCheck className="size-4" aria-hidden /> {t.markAllRead}
          </Button>
        }
      />
      <div className="relative mb-5 flex gap-2" role="tablist" aria-label={t.filter}>
        {[
          { v: false, label: t.all },
          { v: true, label: unread ? fmt(t.unreadN, { n: unread }) : t.unread },
        ].map((f) => (
          <button
            key={String(f.v)}
            type="button"
            role="tab"
            aria-selected={unreadOnly === f.v}
            onClick={() => setUnreadOnly(f.v)}
            className={cn(
              'h-9 rounded-pill px-4 text-small font-semibold',
              unreadOnly === f.v
                ? 'bg-pill text-ink'
                : 'border border-on-dark/25 bg-on-dark/10 text-on-dark hover:bg-on-dark/20',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
      <Card className="relative mx-auto max-w-3xl">
        {notes.isPending ? (
          <LoadingBlock rows={6} />
        ) : notes.isError ? (
          <ErrorState error={notes.error} onRetry={() => notes.refetch()} />
        ) : !groups.length ? (
          <EmptyState
            icon={<Bell className="size-5" aria-hidden />}
            title={unreadOnly ? t.caughtUp : t.noAlerts}
          >
            {t.emptyBody}
          </EmptyState>
        ) : (
          groups.map((g) => (
            <section key={g.label} className="mb-4 last:mb-0" aria-label={g.label}>
              <h2 className="mb-2 text-label font-semibold text-ink-muted uppercase">{g.label}</h2>
              <ul className="flex flex-col divide-y divide-border">
                {g.items.map((n) => {
                  const { Icon, tone } = iconFor(n.eventCode);
                  const inner = (
                    <>
                      <span
                        className={cn(
                          'flex size-10 flex-none items-center justify-center rounded-pill',
                          tone,
                        )}
                      >
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span
                            className={cn('truncate text-small text-ink', !n.readAt && 'font-bold')}
                          >
                            {n.title}
                          </span>
                          <span className="flex-none text-caption text-ink-muted">
                            {f.ago(n.createdAt, now)}
                          </span>
                        </span>
                        <span className="line-clamp-2 text-small text-ink-muted">{n.body}</span>
                      </span>
                      {!n.readAt ? (
                        <span className="size-2.5 flex-none rounded-pill bg-lime-500">
                          <span className="sr-only">{t.unread}</span>
                        </span>
                      ) : (
                        <span className="size-2.5 flex-none" />
                      )}
                    </>
                  );
                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => void open(n)}
                        className="flex w-full items-center gap-3 rounded-md px-2 py-3 text-start hover:bg-card"
                      >
                        {inner}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
        {notes.data && notes.data.items.length >= 100 ? (
          <p className="mt-3 text-center text-caption text-ink-muted">
            {t.latest100.split('{case}')[0]}
            <Link href="/app/cases">{t.caseLink}</Link>
            {t.latest100.split('{case}')[1]}
          </p>
        ) : null}
      </Card>
    </>
  );
}
