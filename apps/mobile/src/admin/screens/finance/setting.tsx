import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react-native';
import { SETTINGS, type SettingDto, type SettingKey, type SettingValue } from '@dd/shared';
import { Button, Chip, IconButton, Text } from '../../../components/ui';
import { color, spacing } from '../../../theme';
import { ago, titleCase } from '../../format';
import { Actions, ConfirmSheet, Note, useAction } from '../../kit';
import { adminApi } from '../../session';
import { useAdminNav } from '../../useAdminNav';

const globalOf = (s: SettingDto | undefined) => s?.overrides.find((o) => o.scopeType === 'GLOBAL');

/** One setting's global value (or its built-in default), checked by the shared schema. */
export function useGlobalSetting<K extends SettingKey>(key: K) {
  const q = useQuery({
    queryKey: ['admin', 'setting', key],
    queryFn: () => adminApi().admin.setting(key),
  });
  const global = globalOf(q.data);
  const parsed = q.data
    ? SETTINGS[key].schema.safeParse(global ? global.value : q.data.default)
    : null;
  return {
    q,
    setting: q.data,
    global,
    /** False = the saved value no longer fits the schema and the default is shown instead. */
    readable: parsed?.success ?? true,
    value: (parsed?.success ? parsed.data : SETTINGS[key].default) as SettingValue<K>,
    scoped: q.data?.overrides.filter((o) => o.scopeType !== 'GLOBAL') ?? [],
  };
}
export type GlobalSetting<K extends SettingKey> = ReturnType<typeof useGlobalSetting<K>>;

/** What is wrong with a draft, one line each (empty = valid). */
export function issuesOf(key: SettingKey, value: unknown): string[] {
  const r = SETTINGS[key].schema.safeParse(value);
  return r.success
    ? []
    : r.error.issues.map((i) => `${i.path.length ? `${i.path.join('.')}: ` : ''}${i.message}`);
}

export function SettingMeta<K extends SettingKey>({ info }: { info: GlobalSetting<K> }) {
  const nav = useAdminNav();
  const { setting, global, scoped } = info;
  if (!setting) return null;
  return (
    <View style={styles.meta}>
      {setting.sensitive ? <Chip label="Sensitive: super admins only" tone="warning" /> : null}
      <Note>
        {`${setting.key} · ${
          global
            ? `Global v${global.version}, changed ${ago(global.updatedAt)}`
            : 'using the built-in default'
        }`}
      </Note>
      {!info.readable ? (
        <Note tone="danger">
          The saved value could not be read, so the built-in default is shown. Saving replaces it.
        </Note>
      ) : null}
      {scoped.length ? (
        <>
          <Note>
            {`${scoped.length} scoped override${scoped.length === 1 ? '' : 's'} (${scoped
              .map((o) => `${titleCase(o.scopeType).toLowerCase()} ${o.scopeId}`)
              .join(', ')}) win for those customers.`}
          </Note>
          <Actions>
            <Button
              label="Edit in Config centre"
              size="md"
              variant="ghost"
              onPress={() => nav.navigate('Config')}
            />
          </Actions>
        </>
      ) : null}
    </View>
  );
}

/** Discard / Save for the page footer. Saving asks for a reason and is audited. */
export function SettingSave<K extends SettingKey>({
  settingKey,
  info,
  value,
  dirty,
  errors,
  onDiscard,
  label,
  review,
}: {
  settingKey: K;
  info: GlobalSetting<K>;
  value: unknown;
  dirty: boolean;
  errors: string[];
  onDiscard: () => void;
  label: string;
  /** The new value in plain words, read once more before saving. */
  review: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { run } = useAction();
  return (
    <>
      {dirty && errors.length ? (
        <View accessibilityLiveRegion="polite">
          {errors.slice(0, 6).map((e) => (
            <Note key={e} tone="danger">
              {e}
            </Note>
          ))}
        </View>
      ) : null}
      <View style={styles.save}>
        <Button
          label="Discard"
          size="md"
          variant="ghost"
          disabled={!dirty}
          onPress={onDiscard}
          style={styles.flex}
        />
        <Button
          label={label}
          size="md"
          disabled={!dirty || errors.length > 0}
          onPress={() => setOpen(true)}
          style={styles.flex}
        />
      </View>
      <ConfirmSheet
        open={open}
        onClose={() => setOpen(false)}
        title={label}
        description="Global value. Takes effect immediately and is written to the audit log with your reason."
        confirmLabel="Save setting"
        onConfirm={(reason) =>
          run(
            'save',
            async () => {
              const parsed: unknown = SETTINGS[settingKey].schema.parse(value);
              const now = globalOf(await adminApi().admin.setting(settingKey));
              if (now?.version !== info.global?.version)
                throw new Error(
                  'Someone else changed this setting. Close this, pull down to refresh, then make your change again.',
                );
              await adminApi().admin.putSetting(settingKey, {
                scopeType: 'GLOBAL',
                scopeId: '*',
                value: parsed,
                reason,
              });
            },
            {
              success: 'Saved (audited)',
              invalidate: [
                ['admin', 'setting', settingKey],
                ['admin', 'settings'],
              ],
              rethrow: true,
            },
          )
        }
      >
        {review}
      </ConfirmSheet>
    </>
  );
}

export function moveItem<T>(list: readonly T[], i: number, d: -1 | 1): T[] {
  const out = [...list];
  const j = i + d;
  if (j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
}

/** Heading of an ordered item: its number, and up / down / remove. */
export function OrderHead({
  index,
  count,
  name,
  editable,
  onMove,
  onRemove,
}: {
  index: number;
  count: number;
  name: string;
  editable: boolean;
  onMove: (d: -1 | 1) => void;
  onRemove: () => void;
}) {
  return (
    <View style={styles.order}>
      <Text variant="h3" weight="600" style={styles.flex}>
        {name}
      </Text>
      {editable ? (
        <>
          {index > 0 ? (
            <IconButton
              onHeader={false}
              label={`Move ${name} up`}
              icon={<ArrowUp size={18} color={color.primary} />}
              onPress={() => onMove(-1)}
            />
          ) : null}
          {index < count - 1 ? (
            <IconButton
              onHeader={false}
              label={`Move ${name} down`}
              icon={<ArrowDown size={18} color={color.primary} />}
              onPress={() => onMove(1)}
            />
          ) : null}
          <IconButton
            onHeader={false}
            label={`Remove ${name}`}
            icon={<Trash2 size={18} color={color.danger} />}
            onPress={onRemove}
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  meta: { gap: spacing[2] },
  save: { flexDirection: 'row', gap: spacing[3] },
  order: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
});
