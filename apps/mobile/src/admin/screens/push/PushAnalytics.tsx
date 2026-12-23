import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import type { PushStats } from '@dd/shared';
import { color } from '../../../theme';
import { num } from '../../format';
import { AdminPage, Empty, LineChart, Loaded, Note, Row, Section, Stats } from '../../kit';
import { MoreRows } from '../reports/MoreRows';
import { PUSH, pushAdmin, type PushFrame } from './api';

const eventLabel = (code: string) =>
  code === 'BROADCAST' ? 'Broadcast' : code === 'BROADCAST_TEST' ? 'Test send' : code;

export function PushAnalytics({
  title,
  below,
  notice,
  stats,
}: PushFrame & { stats: UseQueryResult<PushStats, Error> }) {
  const q = useQuery({
    queryKey: [...PUSH, 'analytics'],
    queryFn: () => pushAdmin.analytics(30),
  });
  return (
    <AdminPage
      title={title}
      below={below}
      onRefresh={() => Promise.all([q.refetch(), stats.refetch()])}
    >
      {notice}
      <Loaded query={stats}>
        {(s) => (
          <Stats
            items={[
              {
                label: 'Registered devices',
                value: num(s.totalDevices),
                note: `iOS ${num(s.iosDevices)} · Android ${num(s.androidDevices)}`,
              },
              {
                label: 'Reachable users',
                value: num(s.reachableUsers),
                note: 'Users with at least one device',
              },
              {
                label: 'Pushes sent · 7 days',
                value: num(s.sent7d),
                note:
                  s.successRate7d === null
                    ? 'No sends yet'
                    : `${s.successRate7d}% accepted · ${num(s.failed7d)} failed`,
                warn: s.successRate7d !== null && s.successRate7d < 80,
              },
              {
                label: 'Broadcasts · 30 days',
                value: num(s.campaigns30d),
                note: s.scheduled ? `${num(s.scheduled)} scheduled` : undefined,
              },
              {
                label: 'Stale devices',
                value: num(s.staleDevices),
                note: 'Not seen for 30+ days',
                warn: s.staleDevices > 0,
              },
            ]}
          />
        )}
      </Loaded>
      <Loaded query={q}>
        {(a) => (
          <>
            <Section
              title="Pushes per day"
              description="Last 30 days, UTC. One count per send to a user (or per broadcast)."
            >
              {a.byDay.some((d) => d.sent + d.failed > 0) ? (
                <LineChart
                  labels={a.byDay.map((d) => d.day)}
                  format={num}
                  series={[
                    { name: 'Sent', values: a.byDay.map((d) => d.sent) },
                    { name: 'Failed', values: a.byDay.map((d) => d.failed), hue: color.danger },
                  ]}
                />
              ) : (
                <Empty title="Nothing sent in the last 30 days" />
              )}
            </Section>
            <Section title="By event">
              {a.byEvent.length ? (
                <MoreRows
                  rows={a.byEvent}
                  render={(e) => (
                    <Row
                      title={eventLabel(e.eventCode)}
                      subtitle={`${num(e.failed)} failed`}
                      value={`${num(e.sent)} sent`}
                    />
                  )}
                />
              ) : (
                <Note>No events yet.</Note>
              )}
            </Section>
          </>
        )}
      </Loaded>
    </AdminPage>
  );
}
