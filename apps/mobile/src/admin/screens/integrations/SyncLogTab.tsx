import { type ReactNode, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { Tone } from '../../../theme';
import { dateTime, titleCase } from '../../format';
import { AdminListPage, KV, Note, RowCard, SelectField, Two } from '../../kit';
import { adminApi } from '../../session';
import { INTEGRATIONS_KEY, useIntegrations } from './query';

const LOG_TONE: Record<string, Tone> = {
  SUCCEEDED: 'success',
  FAILED: 'danger',
  RUNNING: 'review',
  PARTIAL: 'warning',
};
const STATUSES = ['SUCCEEDED', 'PARTIAL', 'FAILED', 'SKIPPED', 'RUNNING'];

export function SyncLogTab({ pills }: { pills: ReactNode }) {
  const overview = useIntegrations();
  const [connector, setConnector] = useState('');
  const [status, setStatus] = useState('');
  const query = useInfiniteQuery({
    queryKey: [...INTEGRATIONS_KEY, 'logs', connector, status],
    queryFn: ({ pageParam }) =>
      adminApi().admin.integrationSyncLogs({
        connector: connector || undefined,
        status: status || undefined,
        cursor: pageParam,
        limit: 50,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  return (
    <AdminListPage
      title="Scanner integrations"
      below={pills}
      query={query}
      keyOf={(l) => l.id}
      empty="No sync attempts yet"
      top={
        <Two>
          <SelectField
            label="Connector"
            value={connector}
            onChange={setConnector}
            options={[
              { value: '', label: 'All' },
              ...(overview.data?.connectors ?? []).map((c) => ({ value: c.code, label: c.name })),
            ]}
          />
          <SelectField
            label="Result"
            value={status}
            onChange={setStatus}
            options={[
              { value: '', label: 'All' },
              ...STATUSES.map((s) => ({ value: s, label: titleCase(s) })),
            ]}
          />
        </Two>
      }
      renderItem={(l) => (
        <RowCard
          title={l.organizationName ?? 'No customer'}
          subtitle={`${l.connector} · ${l.trigger.toLowerCase()}`}
          meta={dateTime(l.startedAt)}
          chip={{ label: titleCase(l.status), tone: LOG_TONE[l.status] ?? 'neutral' }}
        >
          {l.error ? <Note tone="danger">{l.error}</Note> : null}
          <KV
            label="Found / new / duplicates"
            value={`${l.found} / ${l.imported} / ${l.deduped}`}
          />
          <KV label="Time taken" value={l.durationMs === null ? '—' : `${l.durationMs} ms`} />
        </RowCard>
      )}
    />
  );
}
