'use client';
/** 30-day push volume (the earlier app push-analytics-dashboard): every push, event-driven and broadcast. */
import { useQuery } from '@tanstack/react-query';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { pushAdmin } from './push-api';

const label = (code: string) =>
  code === 'BROADCAST' ? 'Broadcast' : code === 'BROADCAST_TEST' ? 'Test send' : code;

export function PushAnalyticsPanel() {
  const q = useQuery({ queryKey: ['push', 'analytics'], queryFn: () => pushAdmin.analytics(30) });
  const a = q.data?.data;
  const max = Math.max(1, ...(a?.byDay.map((d) => d.sent + d.failed) ?? [1]));
  const total = a?.byDay.reduce((n, d) => n + d.sent + d.failed, 0) ?? 0;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Card>
        <CardHeader
          title="Pushes per day"
          description="Last 30 days, UTC. One count per send to a user (or per broadcast)."
          actions={<StubBadge show={q.data?.source === 'stub'} />}
        />
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !a || total === 0 ? (
          <EmptyState title="Nothing sent in the last 30 days" />
        ) : (
          <>
            <div
              className="flex h-48 items-end gap-[3px]"
              role="img"
              aria-label={`Pushes per day, ${total} in total`}
            >
              {a.byDay.map((d) => (
                <div
                  key={d.day}
                  className="flex h-full flex-1 flex-col justify-end"
                  title={`${d.day}: ${d.sent} sent, ${d.failed} failed`}
                >
                  {d.failed ? (
                    <div
                      className="rounded-t-sm bg-danger"
                      style={{ height: `${(d.failed / max) * 100}%` }}
                    />
                  ) : null}
                  <div
                    className={d.failed ? 'bg-forest-700' : 'rounded-t-sm bg-forest-700'}
                    style={{ height: `${(d.sent / max) * 100}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-caption text-ink-muted">
              <span>{a.byDay[0]?.day}</span>
              <span>{a.byDay.at(-1)?.day}</span>
            </div>
            <div className="mt-3 flex gap-4 text-caption">
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-forest-700" /> Sent
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm bg-danger" /> Failed
              </span>
            </div>
          </>
        )}
      </Card>
      <Card>
        <CardHeader title="By event" />
        {a?.byEvent.length ? (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>Event</Th>
                  <Th className="text-right">Sent</Th>
                  <Th className="text-right">Failed</Th>
                </tr>
              </THead>
              <tbody>
                {a.byEvent.map((e) => (
                  <Tr key={e.eventCode}>
                    <Td className="font-mono text-caption">{label(e.eventCode)}</Td>
                    <Td className="text-right tabular-nums">{e.sent}</Td>
                    <Td className="text-right tabular-nums">
                      {e.failed ? <span className="text-danger">{e.failed}</span> : 0}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        ) : (
          <p className="text-small text-ink-muted">No events yet.</p>
        )}
      </Card>
    </div>
  );
}
