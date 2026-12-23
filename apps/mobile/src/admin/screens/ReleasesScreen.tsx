import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { OtaReleaseDto } from '@dd/shared';
import { useCan } from '../AdminAuthProvider';
import { AdminPage, ConfirmSheet, Loaded, Note, Pills, useAction } from '../kit';
import { adminApi } from '../session';
import { GateEditor, GATES } from './releases/GateEditor';
import { ReleaseFlow } from './releases/ReleaseFlow';
import { ReleaseSlot } from './releases/ReleaseSlot';
import { confirmCopy, type PendingRelease, type ReleasePlatform, slotRows } from './releases/slots';

const OTA = ['admin', 'ota'];

function apply(p: PendingRelease, reason: string): Promise<OtaReleaseDto | null> {
  const api = adminApi();
  if (p.kind === 'archive')
    return api.http.request<OtaReleaseDto>(
      'POST',
      `/v1/admin/ota/releases/${encodeURIComponent(p.r.id)}/archive`,
      { body: { reason } },
    );
  if (p.kind === 'rollback')
    return api.admin.rollbackOta({
      channel: p.r.channel,
      platform: p.r.platform,
      runtimeVersion: p.r.runtimeVersion,
      reason,
    });
  return p.r.status === 'PUBLISHED'
    ? api.admin.setOtaPercent(p.r.id, p.pct, reason)
    : api.admin.rolloutOtaRelease(p.r.id, p.pct, reason);
}

const DONE: Record<PendingRelease['kind'], string> = {
  rollout: 'Rollout updated',
  rollback: 'Rolled back',
  archive: 'Release archived',
};

export function ReleasesScreen() {
  const { run } = useAction();
  const canEdit = useCan(['app.release.manage', 'config.edit']);
  const ota = useQuery({
    queryKey: OTA,
    queryFn: () => adminApi().admin.otaReleases({ limit: 200 }),
  });
  const gates = useQuery({ queryKey: GATES, queryFn: () => adminApi().admin.appVersions() });
  const [channel, setChannel] = useState('production');
  const [platform, setPlatform] = useState<'all' | ReleasePlatform>('all');
  const [pending, setPending] = useState<PendingRelease | null>(null);
  const copy = pending ? confirmCopy(pending) : null;

  const channels = useMemo(
    () => [
      ...new Set([
        'production',
        ...(ota.data ?? []).map((r) => r.channel),
        ...(gates.data ?? []).map((g) => g.channel),
      ]),
    ],
    [ota.data, gates.data],
  );
  const platforms: ReleasePlatform[] = platform === 'all' ? ['ios', 'android'] : [platform];

  return (
    <AdminPage
      title="App releases"
      onRefresh={() => Promise.all([ota.refetch(), gates.refetch()])}
      below={
        <>
          {channels.length > 1 ? (
            <Pills
              options={channels.map((c) => ({ value: c, label: c }))}
              value={channel}
              onChange={setChannel}
            />
          ) : null}
          <Pills<'all' | ReleasePlatform>
            options={[
              { value: 'all', label: 'All' },
              { value: 'ios', label: 'iOS' },
              { value: 'android', label: 'Android' },
            ]}
            value={platform}
            onChange={setPlatform}
          />
        </>
      }
    >
      <Note>
        {`Over-the-air updates, ${channel}. Step a release up, pause it, roll back or archive it. Phones pick changes up on their next launch.`}
      </Note>
      <Loaded query={ota}>
        {(releases) =>
          platforms.map((p) => (
            <ReleaseSlot
              key={`${channel}-${p}`}
              platform={p}
              rows={slotRows(releases, channel, p)}
              canEdit={canEdit}
              onAction={setPending}
            />
          ))
        }
      </Loaded>
      <Note>
        {`Native version gate, ${channel}. Builds below the latest live build see a soft "update available" prompt. Builds below the minimum see a blocking Update Required screen. Raise the minimum only after the new build is live in the store.`}
      </Note>
      <Loaded query={gates}>
        {(rows) =>
          platforms.map((p) => {
            const gate = rows.find((g) => g.platform === p && g.channel === channel);
            return (
              <GateEditor
                key={`${channel}-${p}-${gate?.updatedAt ?? 'new'}`}
                platform={p}
                channel={channel}
                gate={gate}
                canEdit={canEdit}
              />
            );
          })
        }
      </Loaded>
      <ReleaseFlow />

      <ConfirmSheet
        open={!!pending}
        onClose={() => setPending(null)}
        title={copy?.title ?? ''}
        description={copy?.description}
        confirmLabel={copy?.confirmLabel}
        danger={copy?.danger}
        onConfirm={async (reason) => {
          if (pending)
            await run('release', () => apply(pending, reason), {
              success: DONE[pending.kind],
              invalidate: [OTA],
              rethrow: true,
            });
        }}
      />
    </AdminPage>
  );
}
