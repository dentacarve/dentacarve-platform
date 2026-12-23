import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { PushDeviceRow } from '@dd/shared';
import { Button } from '../../../components/ui';
import { ago, date, num } from '../../format';
import {
  Actions,
  AdminListPage,
  ConfirmSheet,
  KV,
  Note,
  Pills,
  RowCard,
  SearchField,
  Section,
  SelectField,
  toast,
  useAction,
} from '../../kit';
import { PUSH, pushAdmin, type PushFrame } from './api';
import { useDebounced } from './useDebounced';

type Platform = '' | 'ios' | 'android';

export function Devices({ title, below, notice }: PushFrame) {
  const { run } = useAction();
  const [platform, setPlatform] = useState<Platform>('');
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const [remove, setRemove] = useState<PushDeviceRow | null>(null);
  const [pruning, setPruning] = useState(false);
  const [days, setDays] = useState('90');
  const q = useInfiniteQuery({
    queryKey: [...PUSH, 'devices', platform, term],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => pushAdmin.devices({ platform, q: term, page: pageParam }),
    getNextPageParam: (p) => (p.page < p.totalPages ? p.page + 1 : undefined),
  });
  const total = q.data?.pages[0]?.total;

  return (
    <>
      <AdminListPage
        title={title}
        below={below}
        query={q}
        keyOf={(d) => d.id}
        empty="No devices"
        emptyBody={
          term || platform
            ? 'Nothing matches this search.'
            : 'Devices appear here once someone signs in to the app and allows notifications.'
        }
        top={
          <>
            {notice}
            <Section
              title="Device registry"
              description="One row per signed-in phone. Tokens are shown shortened; dead tokens are removed automatically when Firebase rejects them."
            >
              <Pills<Platform>
                value={platform}
                onChange={setPlatform}
                options={[
                  { value: '', label: 'All' },
                  { value: 'ios', label: 'iOS' },
                  { value: 'android', label: 'Android' },
                ]}
              />
              <SearchField
                value={search}
                onChangeText={setSearch}
                maxLength={100}
                placeholder="Name, e-mail or phone"
                accessibilityLabel="Search devices by user"
              />
              {total === undefined ? null : <Note>{`${num(total)} device(s)`}</Note>}
              <Actions>
                <Button
                  label="Prune stale"
                  size="md"
                  variant="ghost"
                  onPress={() => setPruning(true)}
                />
              </Actions>
            </Section>
          </>
        }
        renderItem={(d) => (
          <RowCard
            title={d.user.name ?? '—'}
            subtitle={d.user.contact ?? d.user.id}
            chip={
              d.disabled
                ? { label: 'Disabled', tone: 'warning' }
                : { label: d.platform === 'ios' ? 'iOS' : 'Android' }
            }
          >
            {d.disabled ? (
              <KV label="Platform" value={d.platform === 'ios' ? 'iOS' : 'Android'} />
            ) : null}
            <KV label="App version" value={d.appVersion ?? '—'} />
            <KV label="Token" value={d.tokenPreview} />
            <KV label="Last seen" value={ago(d.lastSeenAt)} />
            <KV label="Registered" value={date(d.createdAt)} />
            <Actions>
              <Button label="Remove" size="md" variant="ghost" onPress={() => setRemove(d)} />
            </Actions>
          </RowCard>
        )}
      />
      <ConfirmSheet
        open={!!remove}
        onClose={() => setRemove(null)}
        danger
        requireReason={false}
        title="Remove this device?"
        description={`${remove?.user.name ?? remove?.user.contact ?? 'This user'}: the phone stops getting pushes until the app registers again (next sign-in or launch).`}
        confirmLabel="Remove"
        onConfirm={async () => {
          if (remove)
            await run('remove', () => pushAdmin.deleteDevice(remove.id), {
              success: 'Device removed',
              invalidate: [PUSH],
              rethrow: true,
            });
        }}
      />
      <ConfirmSheet
        open={pruning}
        onClose={() => setPruning(false)}
        danger
        requireReason={false}
        title="Prune stale devices"
        description="Deletes registrations that have not checked in for the chosen time (usually uninstalled or signed out elsewhere)."
        confirmLabel="Prune"
        onConfirm={async () => {
          const r = await run('prune', () => pushAdmin.prune(Number(days)), {
            invalidate: [PUSH],
            rethrow: true,
          });
          if (r) toast(`${r.deleted} device(s) removed`);
        }}
      >
        <SelectField
          label="Not seen for"
          value={days}
          onChange={setDays}
          options={['30', '60', '90', '180'].map((n) => ({ value: n, label: `${n} days` }))}
        />
      </ConfirmSheet>
    </>
  );
}
