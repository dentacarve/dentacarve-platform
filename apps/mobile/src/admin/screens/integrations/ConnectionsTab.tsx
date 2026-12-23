import type { ReactNode } from 'react';
import { Button } from '../../../components/ui';
import { useCan } from '../../AdminAuthProvider';
import { ago, num, titleCase } from '../../format';
import { Actions, AdminPage, Empty, KV, Loaded, Note, RowCard, toast, useAction } from '../../kit';
import { adminApi } from '../../session';
import { INTEGRATIONS_KEY, useIntegrations } from './query';

export function ConnectionsTab({ pills }: { pills: ReactNode }) {
  const q = useIntegrations();
  const canSync = useCan(['config.edit', 'intake.scanner_cloud']);
  const { run, busy } = useAction();
  const sync = async (id: string) => {
    const r = await run(id, () => adminApi().admin.syncScannerConnection(id), {
      invalidate: [INTEGRATIONS_KEY],
    });
    if (r)
      toast(
        `Sync ${r.status.toLowerCase()} · ${r.imported} new`,
        r.status === 'FAILED' ? 'error' : 'ok',
      );
  };
  return (
    <AdminPage title="Scanner integrations" below={pills} onRefresh={() => q.refetch()}>
      <Loaded query={q}>
        {({ connections }) =>
          connections.length ? (
            connections.map((c) => (
              <RowCard
                key={c.id}
                title={c.organizationName}
                subtitle={c.connectorName}
                meta={c.displayName ?? c.externalAccountId}
                chip={{
                  label: titleCase(c.status),
                  tone: c.status === 'ACTIVE' ? 'success' : 'warning',
                }}
              >
                {c.lastError ? <Note tone="danger">{c.lastError}</Note> : null}
                <KV
                  label="Last sync"
                  value={
                    c.lastSyncAt
                      ? [ago(c.lastSyncAt), c.lastSyncStatus?.toLowerCase()]
                          .filter(Boolean)
                          .join(' · ')
                      : 'Not yet'
                  }
                />
                <KV label="Scans" value={num(c.importsCount)} />
                {canSync ? (
                  <Actions>
                    <Button
                      label="Sync now"
                      size="md"
                      variant="ghost"
                      loading={busy === c.id}
                      disabled={!!busy}
                      onPress={() => void sync(c.id)}
                    />
                  </Actions>
                ) : null}
              </RowCard>
            ))
          ) : (
            <Empty title="No customer has connected a scanner yet" />
          )
        }
      </Loaded>
    </AdminPage>
  );
}
