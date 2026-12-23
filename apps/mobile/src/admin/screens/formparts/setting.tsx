import { useState } from 'react';
import { View } from 'react-native';
import { SETTINGS, type SettingKey, type SettingValue } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip } from '../../../components/ui';
import { spacing } from '../../../theme';
import { useCan } from '../../AdminAuthProvider';
import { ago, titleCase } from '../../format';
import { Actions, ConfirmSheet, Note, useAction } from '../../kit';
import { adminApi } from '../../session';

const SETTINGS_KEY = ['admin', 'settings'];

/** Zod issues as "path: message" lines (empty = valid). */
function issuesOf(key: SettingKey, value: unknown): string[] {
  const r = SETTINGS[key].schema.safeParse(value);
  return r.success
    ? []
    : r.error.issues.map((i) => `${i.path.length ? `${i.path.join('.')}: ` : ''}${i.message}`);
}

/**
 * The everywhere ("GLOBAL") value of one setting with an unsaved draft on top.
 * The draft is dropped when somebody else changes the saved value meanwhile.
 */
export function useSettingDraft<K extends SettingKey>(key: K) {
  const q = useQuery({
    queryKey: [...SETTINGS_KEY, 'global'],
    queryFn: () => adminApi().admin.settings(),
  });
  const setting = q.data?.find((s) => s.key === key);
  const global = setting?.overrides.find((o) => o.scopeType === 'GLOBAL');
  const parsed = setting
    ? SETTINGS[key].schema.safeParse(global ? global.value : setting.default)
    : null;
  const saved = (parsed?.success ? parsed.data : SETTINGS[key].default) as SettingValue<K>;
  const base = JSON.stringify(saved);
  const [draft, setDraft] = useState<{ base: string; value: SettingValue<K> } | null>(null);
  const value = draft?.base === base ? draft.value : saved;
  const canEdit = useCan(
    setting?.sensitive ? 'config.security.edit' : ['config.edit', 'config.security.edit'],
  );
  return {
    key,
    q,
    setting,
    global,
    scoped: setting?.overrides.filter((o) => o.scopeType !== 'GLOBAL') ?? [],
    saved,
    value,
    canEdit,
    dirty: JSON.stringify(value) !== base,
    update: (fn: (v: SettingValue<K>) => SettingValue<K>) =>
      setDraft((d) => ({ base, value: fn(d?.base === base ? d.value : saved) })),
    discard: () => setDraft(null),
  };
}

/** What the save bar and the info lines need, whatever the setting. */
interface SettingInfo {
  key: SettingKey;
  setting?: { key: string; sensitive: boolean };
  global?: { version: number; updatedAt: string };
  scoped: { scopeType: string; scopeId: string }[];
  saved: unknown;
  value: unknown;
  canEdit: boolean;
  dirty: boolean;
  discard: () => void;
}

const words = (k: string) =>
  titleCase(k.replace(/([a-z])([A-Z])/g, '$1_$2')).replace(/^(.)(.*)$/, (_, a: string, b: string) =>
    a.concat(b.toLowerCase()),
  );

function changedParts(a: unknown, b: unknown): string[] {
  const x = (a ?? {}) as Record<string, unknown>;
  const y = (b ?? {}) as Record<string, unknown>;
  return [...new Set([...Object.keys(x), ...Object.keys(y)])]
    .filter((k) => JSON.stringify(x[k]) !== JSON.stringify(y[k]))
    .map(words);
}

/** Footer with Discard and Save. Shown only to people who may save. */
export function SettingSaveBar({ info, label }: { info: SettingInfo; label: string }) {
  const { run } = useAction();
  const [open, setOpen] = useState(false);
  const errors = info.dirty ? issuesOf(info.key, info.value) : [];
  if (!info.canEdit) return <Note>You can look at this, but not change it.</Note>;
  return (
    <>
      {errors.length ? <Note tone="danger">{errors.slice(0, 6).join('\n')}</Note> : null}
      <Button
        label={label}
        disabled={!info.dirty || errors.length > 0}
        onPress={() => setOpen(true)}
      />
      {info.dirty ? (
        <Button label="Discard changes" size="md" variant="ghost" onPress={info.discard} />
      ) : null}
      <ConfirmSheet
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        description="Used for everyone. Takes effect immediately and is written to the audit log with your reason."
        confirmLabel="Save setting"
        onConfirm={async (reason) => {
          const value: unknown = SETTINGS[info.key].schema.parse(info.value);
          await run(
            'save',
            () =>
              adminApi().admin.putSetting(info.key, {
                scopeType: 'GLOBAL',
                scopeId: '*',
                value,
                reason,
              }),
            { success: 'Saved', invalidate: [SETTINGS_KEY], rethrow: true },
          );
          info.discard();
        }}
      >
        <Note>{`Changed: ${changedParts(info.saved, info.value).join(', ')}`}</Note>
      </ConfirmSheet>
    </>
  );
}

/** Sensitive flag, last change, and customer or country values that win over this one. */
export function SettingMeta({
  info,
  onOpenConfig,
}: {
  info: SettingInfo;
  onOpenConfig: () => void;
}) {
  if (!info.setting) return null;
  const n = info.scoped.length;
  return (
    <View style={{ gap: spacing[2] }}>
      {info.setting.sensitive ? <Chip label="Sensitive: super admins only" tone="warning" /> : null}
      <Note>
        {`${info.setting.key}\n${
          info.global
            ? `Version ${info.global.version}, changed ${ago(info.global.updatedAt)}`
            : 'Using the built-in default'
        }`}
      </Note>
      {n ? (
        <>
          <Note>
            {`${n} separate ${n === 1 ? 'value wins' : 'values win'} for: ${info.scoped
              .map((o) => `${titleCase(o.scopeType).toLowerCase()} ${o.scopeId}`)
              .join(', ')}`}
          </Note>
          <Actions>
            <Button label="Open Config centre" size="md" variant="ghost" onPress={onOpenConfig} />
          </Actions>
        </>
      ) : null}
    </View>
  );
}
