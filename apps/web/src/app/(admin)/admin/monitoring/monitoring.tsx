'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, StatCard } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { Segmented } from '@/components/ui/tabs';
import { admin } from '@/lib/api/adapter';
import { notify, useNow } from '@/lib/api/hooks';
import { ago, titleCase } from '@/lib/format';

const JOB_TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
  SUCCEEDED: 'success',
  RETRYING: 'warning',
  RUNNING: 'neutral',
  FAILED: 'danger',
  DEAD: 'danger',
};

export function Monitoring() {
  const qc = useQueryClient();
  const now = useNow(30_000);
  const [source, setSource] = useState<'all' | 'api' | 'web' | 'mobile' | 'worker'>('all');
  const health = useQuery({ queryKey: ['health'], queryFn: admin.health, refetchInterval: 30_000 });
  const summary = useQuery({
    queryKey: ['health-summary'],
    queryFn: admin.healthSummary,
    refetchInterval: 30_000,
  });
  const errors = useQuery({
    queryKey: ['errors', source],
    queryFn: () => admin.errors(source === 'all' ? undefined : source),
    refetchInterval: 60_000,
  });
  const jobs = useQuery({
    queryKey: ['job-runs'],
    queryFn: () => admin.jobRuns(),
    refetchInterval: 30_000,
  });
  const [retry, setRetry] = useState<string | null>(null);
  const s = summary.data?.data;
  const h = health.data;
  const [allRoutes, setAllRoutes] = useState(false);
  const routes = s ? [...s.latency].sort((a, b) => b.p95Ms - a.p95Ms) : [];

  return (
    <>
      <PageHeader
        eyebrow="Admin console · Operations"
        title="In-house monitoring"
        actions={
          h ? (
            <Badge
              tone={h.status === 'ok' ? 'success' : h.status === 'degraded' ? 'warning' : 'danger'}
            >
              {h.status === 'ok' ? 'All systems healthy' : titleCase(h.status)} · checked{' '}
              {ago(new Date(health.dataUpdatedAt).toISOString(), now)}
            </Badge>
          ) : null
        }
      />
      <div className="relative mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="API"
          value={health.isError ? 'Unreachable' : h ? titleCase(h.status) : '…'}
          tone={
            health.isError || h?.status === 'down'
              ? 'danger'
              : h?.status === 'degraded'
                ? 'warning'
                : 'default'
          }
          hint={h ? `v${h.version} · up ${Math.round(h.uptimeSeconds / 3600)} h` : undefined}
        />
        <StatCard
          label="Database"
          value={h?.checks.db ? titleCase(h.checks.db.status) : s ? titleCase(s.db.status) : '…'}
          hint={h?.checks.db?.latencyMs != null ? `${h.checks.db.latencyMs} ms` : undefined}
          tone={h?.checks.db?.status === 'down' ? 'danger' : 'default'}
        />
        <StatCard
          label="Errors · 24 h"
          value={s ? String(s.errorsLast24h) : '…'}
          badge={<StubBadge show={summary.data?.source === 'stub'} />}
          tone={s && s.errorsLast24h > 50 ? 'warning' : 'default'}
        />
        <StatCard
          label="Job queue"
          value={s ? `${s.jobs.queued} queued` : '…'}
          hint={
            s
              ? `${s.jobs.running} running · ${s.jobs.failedLast24h} failed in 24 h · ${s.jobs.dead} dead`
              : undefined
          }
          tone={s && s.jobs.dead ? 'danger' : 'default'}
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Errors, grouped"
            description="Same error and place = one group. Request ids link logs to a user's report."
            actions={
              <>
                <StubBadge show={errors.data?.source === 'stub'} />
                <Segmented
                  label="Source"
                  value={source}
                  onChange={setSource}
                  options={(['all', 'api', 'web', 'mobile', 'worker'] as const).map((v) => ({
                    value: v,
                    label: v === 'all' ? 'All' : v,
                  }))}
                />
              </>
            }
          />
          {errors.isPending ? (
            <LoadingBlock />
          ) : errors.isError ? (
            <ErrorState error={errors.error} onRetry={() => errors.refetch()} />
          ) : errors.data.data.length === 0 ? (
            <EmptyState title="No errors" />
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {errors.data.data.map((e) => (
                <li key={e.fingerprint} className="flex items-start gap-3 py-3">
                  <Badge
                    tone={e.level === 'fatal' || e.level === 'error' ? 'danger' : 'warning'}
                    className="mt-0.5"
                  >
                    {e.source}
                  </Badge>
                  <div className="min-w-0 flex-1">
                    <p className="text-small font-semibold break-words">{e.message}</p>
                    <p className="text-caption text-ink-muted">
                      {e.count}× · {e.users} user{e.users === 1 ? '' : 's'} · last{' '}
                      {ago(e.lastSeenAt, now)}
                      {e.lastRequestId ? (
                        <>
                          {' · '}
                          <span className="font-mono">{e.lastRequestId}</span>
                        </>
                      ) : null}
                      {e.lastRelease ? ` · ${e.lastRelease}` : ''}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Background jobs"
            description="Recent runs. Failed jobs can be retried."
            actions={<StubBadge show={jobs.data?.source === 'stub'} />}
          />
          {jobs.isPending ? (
            <LoadingBlock />
          ) : jobs.isError ? (
            <ErrorState error={jobs.error} onRetry={() => jobs.refetch()} />
          ) : jobs.data.data.length === 0 ? (
            <EmptyState title="No job runs yet" />
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {jobs.data.data.map((j) => (
                <li key={j.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="font-mono text-[12.5px] font-semibold">{j.jobType}</p>
                    <p className="truncate text-caption text-ink-muted">
                      {j.cronName ? `${j.cronName} · ` : ''}
                      {ago(j.startedAt, now)}
                      {j.durationMs != null ? ` · ${(j.durationMs / 1000).toFixed(1)} s` : ''}
                      {j.attempt > 1 ? ` · attempt ${j.attempt}` : ''}
                      {j.error ? ` · ${j.error}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={JOB_TONE[j.status] ?? 'neutral'}>{titleCase(j.status)}</Badge>
                    {j.status === 'FAILED' || j.status === 'DEAD' ? (
                      <Button
                        size="iconSm"
                        variant="secondary"
                        aria-label={`Retry ${j.jobType}`}
                        onClick={() => setRetry(j.jobId)}
                      >
                        <RotateCcw className="size-4" />
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader
            title="Latency by route"
            description={
              s ? `Slowest first by p95 · since ${ago(s.latencyWindowStartedAt, now)}` : undefined
            }
            actions={
              routes.length > 10 ? (
                <Button size="sm" variant="secondary" onClick={() => setAllRoutes((v) => !v)}>
                  {allRoutes ? 'Show top 10' : `Show all ${routes.length}`}
                </Button>
              ) : null
            }
          />
          {!s ? (
            summary.isError ? (
              <ErrorState error={summary.error} />
            ) : (
              <LoadingBlock rows={3} />
            )
          ) : s.latency.length === 0 ? (
            <EmptyState title="No traffic recorded yet" />
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <Th>Route</Th>
                    <Th className="text-right">Requests</Th>
                    <Th className="text-right">Errors</Th>
                    <Th className="text-right">p50</Th>
                    <Th className="text-right">p95</Th>
                    <Th className="text-right">p99</Th>
                  </tr>
                </THead>
                <tbody>
                  {(allRoutes ? routes : routes.slice(0, 10)).map((l) => (
                    <Tr key={`${l.method} ${l.route}`}>
                      <Td className="font-mono text-[12.5px]">
                        {l.method} {l.route}
                      </Td>
                      <Td className="text-right tabular-nums">{l.count}</Td>
                      <Td className="text-right tabular-nums">{l.errors}</Td>
                      <Td className="text-right tabular-nums">{l.p50Ms} ms</Td>
                      <Td className="text-right tabular-nums">{l.p95Ms} ms</Td>
                      <Td className="text-right tabular-nums">{l.p99Ms} ms</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          )}
          {s ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {Object.entries(s.providers).map(([k, v]) => (
                <Badge key={k} tone={v.configured ? 'success' : 'warning'}>
                  {k}: {v.provider}
                  {v.configured ? '' : ' (not configured)'}
                </Badge>
              ))}
            </div>
          ) : null}
        </Card>
      </div>
      <ConfirmDialog
        open={!!retry}
        onOpenChange={(v) => !v && setRetry(null)}
        title="Retry this job"
        description="Runs the job again with the same input."
        confirmLabel="Retry"
        onConfirm={async (reason) => {
          if (!retry) return;
          notify(await admin.retryJob(retry, reason), 'Job queued again');
          await qc.invalidateQueries({ queryKey: ['job-runs'] });
        }}
      />
    </>
  );
}
