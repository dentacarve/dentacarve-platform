import { useState } from 'react';
import {
  type AppVersionGateDto,
  type PutAppVersionGateRequest,
  PutAppVersionGateRequestSchema,
} from '@dd/shared';
import { Button, TextField } from '../../../components/ui';
import { ago } from '../../format';
import { ConfirmSheet, KV, Note, Section, SwitchRow, Two, useAction } from '../../kit';
import { adminApi } from '../../session';
import { PLATFORM_LABEL, type ReleasePlatform } from './slots';

export const GATES = ['admin', 'version-gates'];
const digits = (v: string) => v.replace(/\D/g, '');

/** Remount it (key) when the saved gate changes, so nobody saves over newer values. */
export function GateEditor({
  platform,
  channel,
  gate,
  canEdit,
}: {
  platform: ReleasePlatform;
  channel: string;
  gate?: AppVersionGateDto;
  canEdit: boolean;
}) {
  const { run } = useAction();
  const saved = {
    latest: String(gate?.latestBuild ?? 0),
    name: gate?.latestVersionName ?? '',
    min: String(gate?.minSupportedBuild ?? 0),
    storeUrl: gate?.storeUrl ?? '',
    message: gate?.message ?? '',
    live: gate?.latestIsLive ?? false,
  };
  const [d, setD] = useState(saved);
  const [confirm, setConfirm] = useState(false);
  const set = (p: Partial<typeof saved>) => setD((x) => ({ ...x, ...p }));
  const label = PLATFORM_LABEL[platform];

  const latest = Number(d.latest || 0);
  const min = Number(d.min || 0);
  const body: PutAppVersionGateRequest = {
    channel,
    latestBuild: latest,
    latestVersionName: d.name.trim() || null,
    latestIsLive: d.live,
    minSupportedBuild: min,
    storeUrl: d.storeUrl.trim() || null,
    message: d.message.trim() || null,
  };
  const forcesUnreleased = min === latest && latest > 0 && !d.live;
  // The API stores 0 while the latest build is not live, so say so before saving.
  const effectiveMin = d.live ? min : 0;
  const badUrl = !PutAppVersionGateRequestSchema.shape.storeUrl.safeParse(body.storeUrl).success;
  const errors = [
    min > latest && 'Minimum build cannot be higher than the latest build.',
    forcesUnreleased && 'You cannot force the latest build until it is live in the store.',
    effectiveMin > 0 && !body.storeUrl && 'Add the store link before you block older builds.',
    badUrl && 'The store link must be a full web address.',
  ].filter((e): e is string => !!e);
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);
  const before = gate?.minSupportedBuild ?? 0;
  const blocksMore = effectiveMin > before;

  if (!canEdit)
    return (
      <Section title={`${label} version gate`}>
        <KV label="Latest build" value={saved.latest} />
        <KV label="Version name" value={saved.name || '—'} />
        <KV label="Minimum supported build" value={saved.min} />
        <KV label="Live in the store" value={saved.live ? 'Yes' : 'No'} />
        <KV label="Store link" value={saved.storeUrl || '—'} />
        <KV label="Message on the update screen" value={saved.message || '—'} />
        <Note>{gate ? `Updated ${ago(gate.updatedAt)}` : 'Not set yet'}</Note>
      </Section>
    );

  return (
    <Section
      title={`${label} version gate`}
      description={gate ? `Updated ${ago(gate.updatedAt)}` : 'Not set yet'}
    >
      <Two>
        <TextField
          label="Latest build"
          value={d.latest}
          onChangeText={(v) => set({ latest: digits(v) })}
          keyboardType="number-pad"
          maxLength={9}
        />
        <TextField
          label="Version name"
          value={d.name}
          onChangeText={(name) => set({ name })}
          placeholder="1.4.0"
          maxLength={40}
          autoCapitalize="none"
        />
      </Two>
      <SwitchRow
        label="Latest build is live in the store"
        value={d.live}
        onChange={(live) => set({ live })}
      />
      <TextField
        label="Minimum supported build"
        value={d.min}
        onChangeText={(v) => set({ min: digits(v) })}
        keyboardType="number-pad"
        maxLength={9}
      />
      <Note>Older builds are blocked until they update.</Note>
      <TextField
        label="Store link"
        value={d.storeUrl}
        onChangeText={(storeUrl) => set({ storeUrl })}
        keyboardType="url"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <TextField
        label="Message on the update screen"
        value={d.message}
        onChangeText={(message) => set({ message })}
        maxLength={300}
        multiline
        multilineHeight={84}
      />
      {errors.map((e) => (
        <Note key={e} tone="danger">
          {e}
        </Note>
      ))}
      {min > 0 && !d.live && !errors.length ? (
        <Note tone="warning">
          The minimum is saved as 0 until the latest build is live in the store.
        </Note>
      ) : null}
      <Button
        label="Save gate"
        size="md"
        variant="ghost"
        disabled={!dirty || errors.length > 0}
        onPress={() => setConfirm(true)}
      />
      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        danger={blocksMore}
        title={`Save ${label} version gate`}
        description={
          blocksMore
            ? `Builds below ${effectiveMin} will be blocked until they update.`
            : before > effectiveMin
              ? `The minimum goes from ${before} to ${effectiveMin}. Takes effect on the next version check.`
              : 'Takes effect on the next version check.'
        }
        confirmLabel="Save gate"
        onConfirm={(reason) =>
          run('gate', () => adminApi().admin.putAppVersion(platform, { ...body, reason }), {
            success: 'Version gate saved',
            invalidate: [GATES],
            rethrow: true,
          })
        }
      />
    </Section>
  );
}
