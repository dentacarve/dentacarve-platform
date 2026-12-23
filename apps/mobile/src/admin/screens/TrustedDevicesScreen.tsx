import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react-native';
import type { TrustedDeviceDto } from '@dd/shared';
import { Button, IconButton, TextField } from '../../components/ui';
import { color } from '../../theme';
import { ago, date } from '../format';
import {
  Actions,
  AdminPage,
  ConfirmSheet,
  Empty,
  KV,
  Loaded,
  Note,
  RowCard,
  SelectField,
  useAction,
} from '../kit';
import { adminApi } from '../session';

const KEY = ['admin', 'trusted-devices'];
type Platform = 'ios' | 'android';

/** Which phones may open the hidden admin sign-in. */
export function TrustedDevicesScreen() {
  const q = useQuery({ queryKey: KEY, queryFn: () => adminApi().admin.trustedDevices() });
  const { run } = useAction();
  const [adding, setAdding] = useState(false);
  const [deviceId, setDeviceId] = useState('');
  const [label, setLabel] = useState('');
  const [platform, setPlatform] = useState<Platform | ''>('');
  const [rename, setRename] = useState<TrustedDeviceDto | null>(null);
  const [remove, setRemove] = useState<TrustedDeviceDto | null>(null);

  const add = () => {
    setDeviceId('');
    setLabel('');
    setPlatform('');
    setAdding(true);
  };

  return (
    <AdminPage
      title="Admin phones"
      onRefresh={() => q.refetch()}
      right={
        <IconButton
          label="Add phone"
          icon={<Plus size={22} color={color.primary} />}
          onPress={add}
        />
      }
    >
      <Note>
        On the new phone, tap the app version 12 times to see its device ID and add it here. After
        that, 5 taps open the admin sign-in there.
      </Note>
      <Loaded query={q}>
        {(rows) =>
          rows.length ? (
            rows.map((d) => (
              <RowCard
                key={d.id}
                title={d.label}
                subtitle={d.deviceId}
                chip={
                  d.platform ? { label: d.platform === 'ios' ? 'iPhone' : 'Android' } : undefined
                }
              >
                <KV
                  label="Added"
                  value={`${date(d.createdAt)}${d.addedByName ? ` by ${d.addedByName}` : ''}`}
                />
                <KV label="Last checked" value={d.lastSeenAt ? ago(d.lastSeenAt) : 'Not yet'} />
                <Actions>
                  <Button
                    label="Rename"
                    size="md"
                    variant="ghost"
                    onPress={() => {
                      setLabel(d.label);
                      setRename(d);
                    }}
                  />
                  <Button label="Remove" size="md" variant="ghost" onPress={() => setRemove(d)} />
                </Actions>
              </RowCard>
            ))
          ) : (
            <Empty title="No phones yet" />
          )
        }
      </Loaded>

      <ConfirmSheet
        open={adding}
        onClose={() => setAdding(false)}
        requireReason={false}
        title="Add a phone"
        description="The person still signs in with their own code and sees only what their role allows."
        confirmLabel="Add phone"
        disabled={!deviceId.trim() || !label.trim()}
        onConfirm={() =>
          run(
            'add',
            () =>
              adminApi().admin.addTrustedDevice({
                deviceId: deviceId.trim(),
                label: label.trim(),
                platform: platform || null,
              }),
            { success: 'Phone added', invalidate: [KEY], rethrow: true },
          )
        }
      >
        <TextField
          label="Device ID"
          value={deviceId}
          onChangeText={setDeviceId}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <TextField label="Name" value={label} onChangeText={setLabel} maxLength={120} />
        <SelectField<Platform>
          label="Type of phone"
          value={platform}
          onChange={setPlatform}
          options={[
            { value: 'ios', label: 'iPhone' },
            { value: 'android', label: 'Android' },
          ]}
        />
      </ConfirmSheet>
      <ConfirmSheet
        open={!!rename}
        onClose={() => setRename(null)}
        requireReason={false}
        title="Rename phone"
        confirmLabel="Save"
        disabled={!label.trim()}
        onConfirm={async () => {
          if (rename)
            await run(
              'rename',
              () => adminApi().admin.renameTrustedDevice(rename.id, { label: label.trim() }),
              { success: 'Name saved', invalidate: [KEY], rethrow: true },
            );
        }}
      >
        <TextField label="Name" value={label} onChangeText={setLabel} maxLength={120} />
      </ConfirmSheet>
      <ConfirmSheet
        open={!!remove}
        onClose={() => setRemove(null)}
        requireReason={false}
        danger
        title={`Remove ${remove?.label ?? 'phone'}?`}
        description="The hidden admin sign-in stops opening on this phone, and the app signs out of admin the next time it is opened there."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (remove)
            await run('remove', () => adminApi().admin.removeTrustedDevice(remove.id), {
              success: 'Phone removed',
              invalidate: [KEY],
              rethrow: true,
            });
        }}
      />
    </AdminPage>
  );
}
