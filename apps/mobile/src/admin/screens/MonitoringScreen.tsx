import { useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { ErrorGroupDto, JobRunDto } from '@dd/shared';
import { Button, Chip } from '../../components/ui';
import { useNow } from '../../hooks/useNow';
import type { Tone } from '../../theme';
import { useCan } from '../AdminAuthProvider';
import { ago, dateTime, titleCase } from '../format';
import {
  AdminPage,
  ConfirmSheet,
  Empty,
  KV,
  Loaded,
  Note,
  Pills,
  Row,
  Section,
  Sheet,
  Stats,
  useAction,
} from '../kit';
import { adminApi } from '../session';
import { ChipRow } from './cases/ChipRow';
import { usePoll } from './cases/hooks';

type Source = 'all' | 'api' | 'web' | 'mobile' | 'worker';
const SOURCES: { value: Source; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'api', label: 'API' },
  { value: 'web', label: 'Web' },
  { value: 'mobile', label: 'Mobile' },
  { value: 'worker', label: 'Worker' },
];

const JOB_TONE: Record<string, Tone> = {
  SUCCEEDED: 'success',
  RETRYING: 'warning',
  FAILED: 'danger',
  DEAD: 'danger',
};
const JOBS = ['admin', 'job-runs'];

const levelTone = (level: string): Tone =>
  level === 'fatal' || level === 'error' ? 'danger' : 'warning';
const short = (s: string) => (s.length > 160 ? `${s.slice(0, 160)}…` : s);
const canRetry = (j: JobRunDto) => !!j.jobId && (j.status === 'FAILED' || j.status === 'DEAD');

export function MonitoringScreen() {
  const now = useNow(30_000).getTime();
  const canManage = useCan('monitoring.manage');
  const { run } = useAction();
  const every30 = usePoll(30_000);
  const every60 = usePoll(60_000);
  const [source, setSource] = useState<Source>('all');
  const [error, setError] = useState<ErrorGroupDto | null>(null);
  const [job, setJob] = useState<JobRunDto | null>(null);
  const [retry, setRetry] = useState<JobRunDto | null>(null);
  const [allRoutes, setAllRoutes] = useState(false);

  const health = useQuery({
    queryKey: ['admin', 'health'],
    queryFn: () => adminApi().health(),
    refetchInterval: every30,
  });
  const summary = useQuery({
    queryKey: ['admin', 'health-summary'],
    queryFn: () => adminApi().admin.health(),
    refetchInterval: every30,
  });
  const errors = useQuery({
    queryKey: ['admin', 'errors', source],
    queryFn: () => adminApi().admin.errorGroups({ source: source === 'all' ? undefined : source }),
    refetchInterval: every60,
  });
  const jobs = useQuery({
    queryKey: JOBS,
    queryFn: () => adminApi().admin.jobRuns({ limit: 50 }),
    refetchInterval: every30,
  });

  const h = health.data;
  const s = summary.data;
  const db = h?.checks.db;
  const waiting = summary.isError ? 'Unknown' : '…';
  const routes = s ? [...s.latency].sort((a, b) => b.p95Ms - a.p95Ms) : [];

  return (
    <AdminPage
      title="Monitoring"
      subtitle={
        h && !health.isError
          ? `${h.status === 'ok' ? 'All systems healthy' : titleCase(h.status)} · checked ${ago(new Date(health.dataUpdatedAt).toISOString(), now)}`
          : undefined
      }
      onRefresh={() =>
        Promise.all([health.refetch(), summary.refetch(), errors.refetch(), jobs.refetch()])
      }
    >
      <Stats
        items={[
          {
            label: 'API',
            value: health.isError ? 'Unreachable' : h ? titleCase(h.status) : '…',
            note: h ? `v${h.version} · up ${Math.round(h.uptimeSeconds / 3600)} h` : undefined,
            warn: health.isError || (!!h && h.status !== 'ok'),
          },
          {
            label: 'Database',
            value: db ? titleCase(db.status) : s ? titleCase(s.db.status) : waiting,
            note: db?.latencyMs != null ? `${db.latencyMs} ms` : undefined,
            warn: db?.status === 'down',
          },
          {
            label: 'Errors · 24 h',
            value: s ? String(s.errorsLast24h) : waiting,
            warn: !!s && s.errorsLast24h > 50,
          },
          {
            label: 'Job queue',
            value: s ? `${s.jobs.queued} queued` : waiting,
            note: s
              ? `${s.jobs.running} running · ${s.jobs.failedLast24h} failed in 24 h · ${s.jobs.dead} dead`
              : undefined,
            warn: !!s && s.jobs.dead > 0,
          },
        ]}
      />

      <Section
        title="Errors, grouped"
        description="Same error and place = one group. Request ids link logs to a user's report."
      >
        <Pills options={SOURCES} value={source} onChange={setSource} />
        <Loaded query={errors}>
          {(rows) =>
            rows.length ? (
              <View>
                {rows.map((e) => (
                  <Row
                    key={e.fingerprint}
                    title={short(e.message)}
                    subtitle={`${e.count}× · ${e.users} user${e.users === 1 ? '' : 's'} · last ${ago(e.lastSeenAt, now)}`}
                    chip={{ label: e.source, tone: levelTone(e.level) }}
                    onPress={() => setError(e)}
                  />
                ))}
              </View>
            ) : (
              <Empty title="No errors" />
            )
          }
        </Loaded>
      </Section>

      <Section title="Background jobs" description="Recent runs. Failed jobs can be retried.">
        <Loaded query={jobs}>
          {({ items }) =>
            items.length ? (
              <View>
                {items.map((j) => (
                  <View key={j.id}>
                    <Row
                      title={j.jobType}
                      subtitle={[
                        j.cronName,
                        ago(j.startedAt, now),
                        j.durationMs != null ? `${(j.durationMs / 1000).toFixed(1)} s` : null,
                        j.attempt > 1 ? `attempt ${j.attempt}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      meta={j.error ? short(j.error) : null}
                      chip={{ label: titleCase(j.status), tone: JOB_TONE[j.status] ?? 'neutral' }}
                      onPress={() => setJob(j)}
                    />
                    {canManage && canRetry(j) ? (
                      <Button
                        label={`Retry ${j.jobType}`}
                        size="md"
                        variant="ghost"
                        onPress={() => setRetry(j)}
                      />
                    ) : null}
                  </View>
                ))}
              </View>
            ) : (
              <Empty title="No job runs yet" />
            )
          }
        </Loaded>
      </Section>

      <Section
        title="Latency by route"
        description={
          s ? `Slowest first by p95 · since ${ago(s.latencyWindowStartedAt, now)}` : undefined
        }
      >
        <Loaded query={summary}>
          {(d) => (
            <>
              {routes.length ? (
                <View>
                  {(allRoutes ? routes : routes.slice(0, 10)).map((l) => (
                    <Row
                      key={`${l.method} ${l.route}`}
                      title={`${l.method} ${l.route}`}
                      subtitle={`p50 ${l.p50Ms} ms · p95 ${l.p95Ms} ms · p99 ${l.p99Ms} ms`}
                      meta={`${l.count} requests · ${l.errors} errors`}
                    />
                  ))}
                </View>
              ) : (
                <Empty title="No traffic recorded yet" />
              )}
              {routes.length > 10 ? (
                <Button
                  label={allRoutes ? 'Show top 10' : `Show all ${routes.length}`}
                  size="md"
                  variant="ghost"
                  onPress={() => setAllRoutes((v) => !v)}
                />
              ) : null}
              <ChipRow>
                {Object.entries(d.providers).map(([name, p]) => (
                  <Chip
                    key={name}
                    label={`${name}: ${p.provider}${p.configured ? '' : ' (not configured)'}`}
                    tone={p.configured ? 'success' : 'warning'}
                  />
                ))}
              </ChipRow>
            </>
          )}
        </Loaded>
      </Section>

      <Sheet open={!!error} onClose={() => setError(null)} title="Error">
        {error ? (
          <>
            <Note tone="danger">{error.message}</Note>
            <View>
              <KV label="Source" value={error.source} />
              <KV label="Level" value={error.level} />
              {error.code ? <KV label="Code" value={error.code} /> : null}
              {error.route ? <KV label="Route" value={error.route} /> : null}
              <KV label="Times" value={error.count} />
              <KV label="Users" value={error.users} />
              <KV label="First seen" value={dateTime(error.firstSeenAt)} />
              <KV label="Last seen" value={dateTime(error.lastSeenAt)} />
              <KV label="Last request id" value={error.lastRequestId ?? '—'} />
              <KV label="Release" value={error.lastRelease ?? '—'} />
            </View>
          </>
        ) : null}
      </Sheet>
      <Sheet open={!!job} onClose={() => setJob(null)} title={job?.jobType ?? 'Job'}>
        {job ? (
          <>
            <View>
              <KV label="Status" value={titleCase(job.status)} />
              {job.cronName ? <KV label="Schedule" value={job.cronName} /> : null}
              <KV label="Attempt" value={job.attempt} />
              <KV label="Started" value={dateTime(job.startedAt)} />
              <KV label="Finished" value={dateTime(job.finishedAt)} />
            </View>
            {job.error ? <Note tone="danger">{job.error}</Note> : null}
          </>
        ) : null}
      </Sheet>
      <ConfirmSheet
        open={!!retry}
        onClose={() => setRetry(null)}
        title="Retry this job"
        description={`${retry?.jobType ?? 'The job'} runs again with the same input.`}
        confirmLabel="Retry"
        onConfirm={async (reason) => {
          const id = retry?.jobId;
          if (id)
            await run(
              'retry',
              () => adminApi().admin.retryJob(id, { reason, resetAttempts: true }),
              {
                success: 'Job queued again',
                invalidate: [JOBS, ['admin', 'health-summary']],
                rethrow: true,
              },
            );
        }}
      />
    </AdminPage>
  );
}
