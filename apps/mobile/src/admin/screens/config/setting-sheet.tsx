import { useState } from 'react';
import { View } from 'react-native';
import type { ScopeType, SettingDto } from '@dd/shared';
import { Button, Chip, Text, TextField } from '../../../components/ui';
import { spacing } from '../../../theme';
import { useCan } from '../../AdminAuthProvider';
import { ago, titleCase } from '../../format';
import { Actions, ConfirmSheet, KV, Note, SelectField, Sheet, useAction } from '../../kit';
import { adminApi } from '../../session';
import { Box, confirmDiscard, FieldHint, withDetails } from './shared';
import { hasBadNumber, isTyped, type Schema, TypedEditor } from './typed-editor';

export const SETTINGS_KEY = ['admin', 'settings'];

const SCOPE_HINT: Record<string, string> = {
  COUNTRY: 'Country code, e.g. IN',
  PLAN: 'Plan code, e.g. LAB_100',
  ORGANIZATION: 'Organisation id',
  ROLE: 'Role code, e.g. DESIGNER',
  USER: 'User id',
};
const pretty = (v: unknown) => JSON.stringify(v, null, 2) ?? '';

/** One setting: pick the scope, change the value, save with a reason. Mount with key = setting key. */
export function SettingSheet({ setting, onClose }: { setting: SettingDto; onClose: () => void }) {
  const { run } = useAction();
  const canEdit = useCan(
    setting.sensitive ? 'config.security.edit' : ['config.edit', 'config.security.edit'],
  );
  const [scopeType, setScopeType] = useState<ScopeType>(setting.scopes[0] ?? 'GLOBAL');
  const [scopeId, setScopeId] = useState('');
  const sid = scopeType === 'GLOBAL' ? '*' : scopeId.trim();
  const overrideFor = (st: ScopeType, id: string) =>
    setting.overrides.find((o) => o.scopeType === st && o.scopeId === id);
  const baseFor = (st: ScopeType, id: string) => {
    const o = overrideFor(st, id);
    return o ? o.value : (setting.effective ?? setting.default);
  };
  const override = overrideFor(scopeType, sid);
  const base = baseFor(scopeType, sid);

  const [draft, setDraft] = useState<unknown>(base);
  const [text, setText] = useState(() => pretty(base));
  const [confirm, setConfirm] = useState<'save' | 'reset' | null>(null);
  const schema = setting.jsonSchema as Schema;
  const typed = isTyped(schema);
  let value: unknown = draft;
  let jsonError: string | null = null;
  if (!typed) {
    try {
      value = JSON.parse(text);
    } catch (e) {
      value = undefined;
      jsonError = (e as Error).message;
    }
  }
  const dirty = JSON.stringify(value) !== JSON.stringify(base);
  const resetTo = (v: unknown) => {
    setDraft(v);
    setText(pretty(v));
  };
  // iOS types curly quotes, which JSON refuses. Keep them only if the value already has some.
  const keepCurly = /[“”]/.test(JSON.stringify(base) ?? '');
  const scopeText = `Scope ${titleCase(scopeType)}${scopeType === 'GLOBAL' ? '' : ` · ${sid}`}`;

  return (
    <Sheet
      open
      onClose={() => confirmDiscard(canEdit && dirty, onClose)}
      title={setting.key}
      description={setting.description}
      footer={
        canEdit ? (
          <Button
            label="Save"
            disabled={!dirty || !!jsonError || value === undefined || hasBadNumber(value) || !sid}
            onPress={() => setConfirm('save')}
          />
        ) : undefined
      }
    >
      {setting.sensitive ? <Chip label="Sensitive" tone="warning" /> : null}
      {!canEdit ? (
        <Note>
          {setting.sensitive
            ? 'View only. Changing this setting needs the security permission.'
            : 'View only.'}
        </Note>
      ) : null}
      <SelectField<ScopeType>
        label="Scope"
        value={scopeType}
        options={setting.scopes.map((s) => ({ value: s, label: titleCase(s) }))}
        onChange={(st) => {
          setScopeType(st);
          resetTo(baseFor(st, st === 'GLOBAL' ? '*' : scopeId.trim()));
        }}
      />
      {scopeType !== 'GLOBAL' ? (
        <TextField
          label="Scope id"
          placeholder={SCOPE_HINT[scopeType]}
          value={scopeId}
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={(id) => {
            setScopeId(id);
            if (!dirty) resetTo(baseFor(scopeType, id.trim()));
          }}
        />
      ) : null}
      <View pointerEvents={canEdit ? 'auto' : 'none'} style={{ gap: spacing[3] }}>
        {typed ? (
          <TypedEditor
            key={`${scopeType}:${override?.scopeId ?? ''}`}
            schema={schema}
            value={draft}
            onChange={setDraft}
          />
        ) : (
          <TextField
            label="JSON value"
            multiline
            multilineHeight={200}
            value={text}
            error={jsonError}
            editable={canEdit}
            autoCapitalize="none"
            autoCorrect={false}
            spellCheck={false}
            onChangeText={(t) => setText(keepCurly ? t : t.replace(/[“”]/g, '"'))}
          />
        )}
      </View>
      <FieldHint>
        {override
          ? `Override v${override.version} · updated ${ago(override.updatedAt)}`
          : 'Using the default for this scope.'}
      </FieldHint>
      {canEdit && (dirty || override) ? (
        <Actions>
          {dirty ? (
            <Button label="Discard" variant="ghost" size="md" onPress={() => resetTo(base)} />
          ) : null}
          {override ? (
            <Button
              label="Reset to default"
              variant="ghost"
              size="md"
              onPress={() => setConfirm('reset')}
            />
          ) : null}
        </Actions>
      ) : null}
      {setting.overrides.length ? (
        <Box>
          <Text variant="body" weight="700">
            All overrides
          </Text>
          {setting.overrides.map((o) => (
            <KV
              key={`${o.scopeType}:${o.scopeId}`}
              label={`${titleCase(o.scopeType)} ${o.scopeId}`}
              value={JSON.stringify(o.value)}
            />
          ))}
        </Box>
      ) : null}

      <ConfirmSheet
        open={confirm === 'save'}
        onClose={() => setConfirm(null)}
        title={`Save ${setting.key}`}
        description={`${scopeText}. Takes effect immediately.`}
        confirmLabel="Save setting"
        onConfirm={(reason) =>
          run(
            'save',
            async () => {
              const r = await withDetails(() =>
                adminApi().admin.putSetting(setting.key, {
                  scopeType,
                  scopeId: sid,
                  value,
                  reason,
                }),
              );
              const now = r.overrides.find((o) => o.scopeType === scopeType && o.scopeId === sid);
              if (now) resetTo(now.value);
            },
            { success: 'Setting saved', invalidate: [SETTINGS_KEY], rethrow: true },
          )
        }
      >
        <Box>
          <Text variant="small" selectable>
            {pretty(value)}
          </Text>
        </Box>
      </ConfirmSheet>
      <ConfirmSheet
        open={confirm === 'reset'}
        onClose={() => setConfirm(null)}
        danger
        title={`Reset ${setting.key}`}
        description="Removes this override. The scope falls back to the next level (or the default)."
        confirmLabel="Reset"
        onConfirm={() =>
          run(
            'reset',
            async () => {
              await withDetails(() => adminApi().admin.resetSetting(setting.key, scopeType, sid));
              const now = await adminApi().admin.setting(setting.key);
              resetTo(now.effective ?? now.default);
            },
            { success: 'Override removed', invalidate: [SETTINGS_KEY], rethrow: true },
          )
        }
      />
    </Sheet>
  );
}
