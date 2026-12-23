'use client';
import type { CaseSummary } from '@dd/shared';
import { useQueries } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, CreditCard, Eye, Hourglass, Plus, Upload } from 'lucide-react';
import Link from 'next/link';
import { useMemo } from 'react';
import { CaseSearch } from '@/components/customer/case-search';
import { CaseStatusBadge, SlaText, TierPill } from '@/components/customer/bits';
import { PageHeader } from '@/components/shell/page-header';
import { useSession } from '@/components/shell/session-context';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { api } from '@/lib/api/client';
import { useNow } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { qk, useCases, useNotifications, useSubscription } from '@/lib/customer/api';
import { caseAction, caseMatchesFilter, formatCredits } from '@/lib/customer/logic';
import { useCaseLabels } from '@/lib/i18n/case-labels';
import { fmt, plural, useFormat, useT } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/messages/types';

type PortalT = Messages['portal'];
type Labels = ReturnType<typeof useCaseLabels>;

function greeting(t: PortalT, now: number, name: string) {
  const h = new Date(now).getHours();
  const d = t.dashboard;
  return fmt(h < 12 ? d.morning : h < 17 ? d.afternoon : d.evening, { name });
}

const ACTION = {
  review: {
    Icon: Eye,
    tone: 'bg-mint-200 text-teal-700',
    href: (c: CaseSummary) => `/app/cases/${c.id}/review`,
    primary: true,
  },
  info: {
    Icon: AlertCircle,
    tone: 'bg-danger-bg text-danger',
    href: (c: CaseSummary) => `/app/cases/${c.id}`,
    primary: false,
  },
  pay: {
    Icon: CreditCard,
    tone: 'bg-warning-bg text-warning',
    href: (c: CaseSummary) => `/app/cases/${c.id}/pay`,
    primary: true,
  },
  verifying: {
    Icon: Hourglass,
    tone: 'bg-warning-bg text-warning',
    href: (c: CaseSummary) => `/app/cases/${c.id}`,
    primary: false,
  },
} as const;

function actionCopy(t: PortalT, L: Labels, c: CaseSummary): string {
  const copy = t.dashboard.copy;
  switch (caseAction(c.status)) {
    case 'review':
      return fmt(copy.review, { tier: L.tier(c.tierCode, c.tierName) });
    case 'info':
      return copy.info;
    case 'pay':
      return fmt(copy.pay, {
        amount: c.amountMinor != null && c.currency ? L.priceShort(c.amountMinor, c.currency) : '',
      });
    case 'verifying':
      return copy.verifying;
    default:
      return '';
  }
}

function rowAction(t: PortalT, c: CaseSummary): { label: string; href: string } {
  const r = t.dashboard.row;
  if (c.status === 'PREVIEW_READY') return { label: r.review, href: `/app/cases/${c.id}/review` };
  if (c.status === 'AWAITING_PAYMENT') return { label: r.pay, href: `/app/cases/${c.id}/pay` };
  if (c.status === 'ON_HOLD') return { label: r.upload, href: `/app/cases/${c.id}` };
  if (c.status === 'FILES_RELEASED' || c.status === 'COMPLETED')
    return { label: r.download, href: `/app/cases/${c.id}#files` };
  if (c.status === 'DRAFT') return { label: r.continue, href: `/app/new?draft=${c.id}` };
  return { label: r.open, href: `/app/cases/${c.id}` };
}

/** Turnaround for the month from recent finished cases' timelines (submitted → first preview). */
function useTurnaround(cases: CaseSummary[]) {
  const monthStart = useMemo(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  }, []);
  const sample = cases
    .filter(
      (c) =>
        Date.parse(c.updatedAt) >= monthStart &&
        ['review', 'payment', 'done'].includes(c.statusCategory),
    )
    .slice(0, 8);
  const details = useQueries({
    queries: sample.map((c) => ({
      queryKey: qk.case(c.id),
      queryFn: () => api.cases.get(c.id),
      staleTime: 60_000,
    })),
  });
  const durations: number[] = [];
  let onTime = 0;
  for (const d of details) {
    const c = d.data;
    if (!c) continue;
    const sub = c.timeline.find((t) => t.toStatus === 'SUBMITTED')?.at ?? c.submittedAt;
    const ready = c.timeline.find((t) => t.toStatus === 'PREVIEW_READY')?.at;
    if (!sub || !ready) continue;
    durations.push((Date.parse(ready) - Date.parse(sub)) / 60_000);
    if (!c.slaDueAt || Date.parse(ready) <= Date.parse(c.slaDueAt)) onTime++;
  }
  const loading = details.some((d) => d.isPending);
  if (!durations.length)
    return { loading, avg: null as number | null, onTimePct: null as number | null };
  return {
    loading,
    avg: durations.reduce((a, b) => a + b, 0) / durations.length,
    onTimePct: Math.round((onTime / durations.length) * 100),
  };
}

const ATTENTION_ORDER = ['info', 'review', 'pay', 'verifying'];

export function Dashboard() {
  const session = useSession();
  const t = useT('portal');
  const d = t.dashboard;
  const L = useCaseLabels();
  const f = useFormat();
  const now = useNow(30_000);
  const casesQ = useCases();
  const sub = useSubscription();
  const notes = useNotifications();
  const cases = useMemo(() => casesQ.data?.items ?? [], [casesQ.data]);
  const active = cases.filter((c) => caseMatchesFilter(c.status, 'active'));
  const review = cases.filter((c) => c.status === 'PREVIEW_READY');
  const attention = cases
    .filter((c) => caseAction(c.status))
    // A question from the designer blocks their work, so it comes first.
    .sort(
      (a, b) =>
        ATTENTION_ORDER.indexOf(caseAction(a.status)!) -
        ATTENTION_ORDER.indexOf(caseAction(b.status)!),
    );
  const recent = [...cases]
    .filter((c) => c.status !== 'DRAFT')
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, 6);
  const tat = useTurnaround(cases);
  const oldestReady = review.length
    ? review.reduce((a, b) => (Date.parse(a.updatedAt) < Date.parse(b.updatedAt) ? a : b))
    : null;
  const rush = active.filter((c) => c.tierCode === 'RUSH').length;
  const express = active.filter((c) => c.tierCode === 'EXPRESS').length;
  const onHold = cases.filter((c) => c.status === 'ON_HOLD').length;
  const firstName = session.name.split(/\s+/).slice(0, 2).join(' ');
  const s = sub.data;

  const subtitle = casesQ.isPending
    ? d.loading
    : [
        review.length ? plural(L.locale, review.length, d.waiting) : d.noneWaiting,
        onHold ? plural(L.locale, onHold, d.needYou) : '',
      ]
        .filter(Boolean)
        .join(' ');

  return (
    <>
      <div className="relative mb-4 flex flex-wrap items-center justify-between gap-3">
        <CaseSearch />
      </div>
      <PageHeader
        title={greeting(t, now, firstName)}
        description={<span aria-live="polite">{subtitle}</span>}
        actions={
          <Link
            href="/app/new"
            className={cn(buttonVariants({ size: 'lg' }), 'no-underline hover:text-on-accent')}
          >
            <Plus className="size-4" aria-hidden /> {t.common.newOrder}
          </Link>
        }
      />

      <div className="relative grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <section className="flex flex-col gap-1.5 rounded-card-lg bg-dark-card p-5 text-on-dark shadow-card">
          <span className="text-small text-on-dark-muted-gradient">{d.activeCases}</span>
          {casesQ.isPending ? (
            <Skeleton className="h-9 w-12 bg-on-dark/20" />
          ) : (
            <span className="font-heading text-h-1 font-bold text-aqua-300">{active.length}</span>
          )}
          <span className="text-caption text-on-dark-muted-gradient">
            {fmt(d.rushExpress, { rush, express })}
          </span>
        </section>
        <Kpi
          label={d.awaitingApproval}
          value={casesQ.isPending ? null : f.number(review.length)}
          hint={
            oldestReady
              ? fmt(d.oldestReady, { ago: f.ago(oldestReady.updatedAt, now) })
              : d.caughtUp
          }
        />
        <Kpi
          label={d.avgTurnaround}
          value={
            tat.loading && casesQ.isPending ? null : tat.avg != null ? L.duration(tat.avg) : '—'
          }
          hint={
            tat.onTimePct != null ? (
              <span className="font-semibold text-success">
                {fmt(d.onTime, { pct: tat.onTimePct })}
              </span>
            ) : (
              d.scanToPreview
            )
          }
        />
        <Kpi
          label={d.creditsLeft}
          value={sub.isPending ? null : s ? formatCredits(s.creditsBalanceCenti) : '—'}
          suffix={
            s ? fmt(d.ofCredits, { n: formatCredits(s.plan.includedCreditsCenti) }) : undefined
          }
          hint={
            s ? (
              fmt(d.renews, { date: f.date(s.currentPeriodEnd) })
            ) : (
              <Link href="/app/billing">{d.payPerCase}</Link>
            )
          }
        />
      </div>

      <Card className="relative mt-6">
        <CardHeader title={d.needsAttention} />
        {casesQ.isPending ? (
          <LoadingBlock rows={2} />
        ) : casesQ.isError ? (
          <ErrorState error={casesQ.error} onRetry={() => casesQ.refetch()} />
        ) : attention.length === 0 ? (
          <EmptyState title={d.nothingTitle}>{d.nothingBody}</EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {attention.slice(0, 6).map((c) => {
              const key = caseAction(c.status)!;
              const a = ACTION[key];
              const at = d.actions[key];
              return (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center gap-4 rounded-card border border-border bg-surface-raised p-4"
                >
                  <span
                    className={cn(
                      'flex size-11 flex-none items-center justify-center rounded-pill',
                      a.tone,
                    )}
                  >
                    <a.Icon className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">
                      {c.reference} · {L.caseType(c.caseTypeCode, c.caseTypeName)}{' '}
                      {L.teethShort(c.teeth)} · {at.label}
                    </p>
                    <p className="text-small text-ink-muted">{actionCopy(t, L, c)}</p>
                  </div>
                  <Link
                    href={a.href(c)}
                    className={cn(
                      buttonVariants({ variant: a.primary ? 'primary' : 'dark' }),
                      'no-underline',
                      a.primary ? 'hover:text-on-accent' : 'hover:text-on-primary',
                    )}
                  >
                    {c.status === 'ON_HOLD' ? <Upload className="size-4" aria-hidden /> : null}
                    {at.cta}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div className="relative mt-6 grid gap-6 xl:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader
            title={d.recentCases}
            actions={
              <Link href="/app/cases" className="text-small font-semibold">
                {d.viewAll}
              </Link>
            }
          />
          {casesQ.isPending ? (
            <LoadingBlock rows={5} />
          ) : recent.length === 0 ? (
            <EmptyState
              title={d.noCases}
              action={
                <Link
                  href="/app/new"
                  className={cn(buttonVariants(), 'mt-2 no-underline hover:text-on-accent')}
                >
                  {d.firstCase}
                </Link>
              }
            >
              {t.common.emptyHint}
            </EmptyState>
          ) : (
            <TableWrap className="border-0 bg-transparent">
              <Table>
                <THead>
                  <tr>
                    <Th>{t.common.caseId}</Th>
                    <Th>{t.common.type}</Th>
                    <Th>{t.common.teeth}</Th>
                    <Th>{t.common.tier}</Th>
                    <Th>{t.common.status}</Th>
                    <Th>{t.common.dueIn}</Th>
                    <Th className="text-end">{t.common.action}</Th>
                  </tr>
                </THead>
                <tbody>
                  {recent.map((c) => {
                    const a = rowAction(t, c);
                    return (
                      <Tr key={c.id}>
                        <Td className="font-semibold whitespace-nowrap">{c.reference}</Td>
                        <Td>{L.caseType(c.caseTypeCode, c.caseTypeName)}</Td>
                        <Td className="whitespace-nowrap tabular-nums">{L.teethShort(c.teeth)}</Td>
                        <Td>
                          <TierPill code={c.tierCode} name={c.tierName} />
                        </Td>
                        <Td>
                          <CaseStatusBadge status={c.status} label={c.statusLabel} />
                        </Td>
                        <Td>
                          <SlaText dueAt={c.slaDueAt} status={c.status} now={now} />
                        </Td>
                        <Td className="text-end">
                          <Link
                            href={a.href}
                            className="font-semibold"
                            aria-label={`${a.label} ${c.reference}`}
                          >
                            {a.label}
                          </Link>
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </Card>
        <Card>
          <CardHeader
            title={d.recentActivity}
            actions={
              <Link href="/app/alerts" className="text-small font-semibold">
                {d.allAlerts}
              </Link>
            }
          />
          {notes.isPending ? (
            <LoadingBlock rows={4} />
          ) : (notes.data?.items.length ?? 0) === 0 ? (
            <EmptyState title={d.noActivity} />
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {notes.data!.items.slice(0, 6).map((n) => (
                <li key={n.id} className="py-2.5">
                  <Link
                    href={n.caseId ? `/app/cases/${n.caseId}` : '/app/alerts'}
                    className="group block text-ink no-underline hover:text-ink"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-small font-semibold group-hover:underline">
                        {n.title}
                      </span>
                      <span className="flex-none text-caption text-ink-muted">
                        {f.ago(n.createdAt, now)}
                      </span>
                    </span>
                    <span className="line-clamp-2 text-caption text-ink-muted">{n.body}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link
            href="/app/new"
            className="mt-4 inline-flex items-center gap-1 text-small font-semibold"
          >
            {d.startNew} <ArrowRight className="size-3.5 rtl:-scale-x-100" aria-hidden />
          </Link>
        </Card>
      </div>
    </>
  );
}

function Kpi({
  label,
  value,
  hint,
  suffix,
}: {
  label: string;
  value: string | null;
  hint?: React.ReactNode;
  suffix?: string;
}) {
  return (
    <Card className="flex flex-col gap-1.5 p-5 md:p-5">
      <span className="text-small text-ink-muted">{label}</span>
      {value === null ? (
        <Skeleton className="h-9 w-16" />
      ) : (
        <span className="font-heading text-h-1 font-bold text-primary tabular-nums">
          {value}
          {suffix ? (
            <span className="ms-1.5 text-body font-semibold text-ink-muted">{suffix}</span>
          ) : null}
        </span>
      )}
      {hint ? <span className="text-caption text-ink-muted">{hint}</span> : null}
    </Card>
  );
}
