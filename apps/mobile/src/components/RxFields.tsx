import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useQueries } from '@tanstack/react-query';
import type { RxField, RxForm, RxIssue } from '@dd/shared';
import { Text, TextField } from './ui';
import { api } from '../lib/api';
import { color, radius, spacing } from '../theme';
import {
  optionsFor,
  type RxOption,
  type RxValue,
  visibleRxFields,
} from '../screens/order/orderLogic';
import { useI18n } from '../i18n';

/**
 * Live options for the form's reference lists (MATERIAL, MANUFACTURING_METHOD…),
 * so admin edits show up in the app. Until loaded (or if refused) the seed lists
 * are used — see optionsFor.
 */
export function useRxOptions(form: RxForm | null): Record<string, RxOption[]> {
  const lists = [
    ...new Set((form?.fields ?? []).map((f) => f.optionsList).filter((x): x is string => !!x)),
  ];
  const results = useQueries({
    queries: lists.map((code) => ({
      queryKey: ['reference-list', code],
      queryFn: () => api().orgs.referenceList(code),
      staleTime: 10 * 60_000,
    })),
  });
  const out: Record<string, RxOption[]> = {};
  lists.forEach((code, i) => {
    const data = results[i]?.data;
    if (data?.length) out[code] = data.map((d) => ({ value: d.code, label: d.label }));
  });
  return out;
}

/** Renders a case type's Rx form (the form is data; this UI is generic, like the web's). */
export function RxFields({
  form,
  value,
  onChange,
  issues,
  options,
}: {
  form: RxForm;
  value: RxValue;
  onChange: (v: RxValue) => void;
  issues: RxIssue[];
  options: Record<string, RxOption[]>;
}) {
  const set = (k: string, v: unknown) => onChange({ ...value, [k]: v });
  return (
    <View style={{ gap: spacing[5] }}>
      {visibleRxFields(form, value).map((f) => (
        <RxFieldRow
          key={f.key}
          field={f}
          value={value[f.key]}
          set={(v) => set(f.key, v)}
          options={optionsFor(f, options)}
          error={issues.find((i) => i.field === f.key)?.message ?? null}
        />
      ))}
    </View>
  );
}

function RxFieldRow({
  field: f,
  value: v,
  set,
  options,
  error,
}: {
  field: RxField;
  value: unknown;
  set: (v: unknown) => void;
  options: RxOption[];
  error: string | null;
}) {
  const { t } = useI18n();
  const label = `${f.label}${f.unit ? ` (${f.unit})` : ''}${f.required ? ' *' : ''}`;

  if (f.type === 'text' || f.type === 'textarea')
    return (
      <TextField
        label={label}
        value={typeof v === 'string' ? v : ''}
        onChangeText={(t) => set(t)}
        multiline={f.type === 'textarea'}
        maxLength={f.type === 'textarea' ? 4000 : 200}
        placeholder={f.help}
        error={error}
      />
    );
  if (f.type === 'number')
    return <NumberField label={label} field={f} value={v} set={set} error={error} />;

  const choices: RxOption[] =
    f.type === 'boolean'
      ? [
          { value: 'true', label: t('order.rx.yes') },
          { value: 'false', label: t('order.rx.no') },
        ]
      : options;
  const isOn = (o: RxOption) =>
    f.type === 'boolean'
      ? String(v) === o.value
      : f.type === 'multiselect'
        ? Array.isArray(v) && v.includes(o.value)
        : v === o.value;
  const press = (o: RxOption) => {
    if (f.type === 'boolean') return set(o.value === 'true');
    if (f.type === 'multiselect') {
      const cur = Array.isArray(v) ? (v as string[]) : [];
      return set(cur.includes(o.value) ? cur.filter((x) => x !== o.value) : [...cur, o.value]);
    }
    // Optional single choices can be cleared by tapping again.
    return set(v === o.value && !f.required ? undefined : o.value);
  };
  return (
    <View style={{ gap: spacing[2] }}>
      <Text variant="label" color={color.inkMuted}>
        {label}
      </Text>
      {f.help ? (
        <Text variant="small" color={color.inkMuted}>
          {f.help}
        </Text>
      ) : null}
      <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={f.label}>
        {choices.map((o) => {
          const on = isOn(o);
          return (
            <Pressable
              key={o.value}
              onPress={() => press(o)}
              accessibilityRole={f.type === 'multiselect' ? 'checkbox' : 'radio'}
              accessibilityState={{ checked: on }}
              style={[styles.choice, on && styles.choiceOn, !!error && !on && styles.choiceErr]}
            >
              <Text variant="small" weight="600" color={on ? color.onDark : color.ink}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <Text variant="small" color={color.danger}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** Keeps the typed text (so "0." can become "0.5") and reports a number upward. */
function NumberField({
  label,
  field: f,
  value: v,
  set,
  error,
}: {
  label: string;
  field: RxField;
  value: unknown;
  set: (v: unknown) => void;
  error: string | null;
}) {
  const [text, setText] = useState(typeof v === 'number' ? String(v) : '');
  useEffect(() => {
    if (typeof v === 'number' && Number(text) !== v) setText(String(v));
    // only resync when the value changes from outside
  }, [v]);
  return (
    <TextField
      label={label}
      value={text}
      onChangeText={(t) => {
        const clean = t.replace(',', '.');
        setText(clean);
        const n = Number(clean);
        set(clean.trim() === '' || Number.isNaN(n) ? undefined : n);
      }}
      keyboardType="decimal-pad"
      placeholder={
        f.min !== undefined && f.max !== undefined ? `${f.min}–${f.max}` : (f.help ?? undefined)
      }
      error={error}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  choice: {
    minHeight: 44,
    paddingHorizontal: spacing[4],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceOn: { backgroundColor: color.primary, borderColor: color.primary },
  choiceErr: { borderColor: color.danger },
});
