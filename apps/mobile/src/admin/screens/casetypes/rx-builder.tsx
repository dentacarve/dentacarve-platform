import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ArrowDown, ArrowUp } from 'lucide-react-native';
import type { RxField, RxForm } from '@dd/shared';
import { Button, IconButton, Text, TextField } from '../../../components/ui';
import { color, radius, spacing } from '../../../theme';
import { Note, SelectField, SwitchRow, Two } from '../../kit';
import { Box, FieldHint, Fold, NumField, ParsedField } from '../config/shared';

const TYPES: { value: RxField['type']; label: string }[] = [
  { value: 'select', label: 'Choose one' },
  { value: 'multiselect', label: 'Choose several' },
  { value: 'text', label: 'Short text' },
  { value: 'textarea', label: 'Long text' },
  { value: 'number', label: 'Number' },
  { value: 'boolean', label: 'Yes / no' },
  { value: 'shade', label: 'Shade' },
];
const typeLabel = (t: RxField['type']) => TYPES.find((x) => x.value === t)?.label ?? t;
const hasOptions = (f: RxField) => f.type === 'select' || f.type === 'multiselect';

/** Rx form fields are data: saving a changed form makes a new version, old cases keep theirs. */
export function RxBuilder({
  form,
  onChange,
  readOnly,
}: {
  form: RxForm;
  onChange: (f: RxForm) => void;
  readOnly: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const setFields = (fields: RxField[]) => onChange({ ...form, fields });
  const set = (i: number, patch: Partial<RxField>) =>
    setFields(form.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const move = (i: number, d: -1 | 1) => {
    const to = i + d;
    const field = form.fields[i];
    if (!field || to < 0 || to >= form.fields.length) return;
    const next = form.fields.filter((_, j) => j !== i);
    next.splice(to, 0, field);
    setFields(next);
    setOpen(to);
  };
  return (
    <>
      {form.fields.length ? null : <Note>No fields yet.</Note>}
      {form.fields.map((f, i) => (
        <Fold
          key={i}
          title={f.label || f.key || 'Field'}
          subtitle={`${typeLabel(f.type)}${f.required ? ' · required' : ''}`}
          open={open === i}
          onToggle={() => setOpen(open === i ? null : i)}
        >
          <View pointerEvents={readOnly ? 'none' : 'auto'} style={styles.fields}>
            <TextField label="Label" value={f.label} onChangeText={(label) => set(i, { label })} />
            <TextField
              label="Key"
              value={f.key}
              autoCapitalize="none"
              autoCorrect={false}
              onChangeText={(t) => set(i, { key: t.replace(/[^a-zA-Z0-9_]/g, '') })}
            />
            <SelectField<RxField['type']>
              label="Type"
              value={f.type}
              options={TYPES}
              onChange={(type) => set(i, { type })}
            />
            {hasOptions(f) ? (
              <>
                <ParsedField
                  label="Options, one per line"
                  hint="value | Label"
                  multiline
                  value={f.options ?? []}
                  format={(v) => v.map((o) => `${o.value} | ${o.label}`).join('\n')}
                  parse={(text) =>
                    text
                      .split('\n')
                      .filter((l) => l.trim())
                      .map((l) => {
                        const [v = '', ...rest] = l.split('|');
                        return { value: v.trim(), label: (rest.join('|') || v).trim() };
                      })
                  }
                  onChange={(options) => set(i, { options })}
                />
                {f.optionsList ? <FieldHint>{`From list: ${f.optionsList}`}</FieldHint> : null}
              </>
            ) : null}
            {f.type === 'number' ? (
              <>
                <Two>
                  <NumField
                    label="Min"
                    value={f.min}
                    onChange={(v) => set(i, { min: v ?? undefined })}
                  />
                  <NumField
                    label="Max"
                    value={f.max}
                    onChange={(v) => set(i, { max: v ?? undefined })}
                  />
                </Two>
                <TextField
                  label="Unit"
                  value={f.unit ?? ''}
                  autoCapitalize="none"
                  onChangeText={(t) => set(i, { unit: t || undefined })}
                />
              </>
            ) : null}
            <SwitchRow
              label="Required"
              value={!!f.required}
              onChange={(required) => set(i, { required })}
            />
            {readOnly ? null : (
              <View style={styles.tools}>
                <View style={[styles.tools, i === 0 && styles.off]}>
                  <IconButton
                    onHeader={false}
                    label="Move up"
                    icon={<ArrowUp size={18} color={color.primary} />}
                    onPress={() => move(i, -1)}
                  />
                </View>
                <View style={[styles.tools, i === form.fields.length - 1 && styles.off]}>
                  <IconButton
                    onHeader={false}
                    label="Move down"
                    icon={<ArrowDown size={18} color={color.primary} />}
                    onPress={() => move(i, 1)}
                  />
                </View>
                <Button
                  label="Remove field"
                  variant="ghost"
                  size="md"
                  onPress={() => {
                    setFields(form.fields.filter((_, j) => j !== i));
                    setOpen(null);
                  }}
                />
              </View>
            )}
          </View>
        </Fold>
      ))}
      {readOnly ? null : (
        <Button
          label="Add field"
          variant="ghost"
          size="md"
          onPress={() => {
            setOpen(form.fields.length);
            setFields([
              ...form.fields,
              {
                key: `field${form.fields.length + 1}`,
                label: 'New field',
                type: 'text',
                required: false,
              },
            ]);
          }}
        />
      )}
      {form.fields.length ? (
        <Box>
          <Text variant="body" weight="700">
            Preview (what the customer sees)
          </Text>
          {form.fields.map((f, i) => (
            <View key={i} style={styles.preview}>
              <Text variant="small" weight="600">
                {f.label}
                {f.required ? (
                  <Text variant="small" color={color.danger}>
                    {' *'}
                  </Text>
                ) : null}
              </Text>
              <View style={[styles.sample, f.type === 'textarea' && styles.tall]}>
                <Text variant="small" color={color.inkMuted}>
                  {sample(f)}
                </Text>
              </View>
            </View>
          ))}
        </Box>
      ) : null}
    </>
  );
}

function sample(f: RxField): string {
  if (hasOptions(f))
    return [
      ...(f.options ?? []).map((o) => o.label),
      ...(f.optionsList ? [`From list: ${f.optionsList}`] : []),
    ].join(' · ');
  if (f.type === 'boolean') return 'Yes / no';
  if (f.type === 'shade') return 'A2';
  return f.unit ?? '';
}

const styles = StyleSheet.create({
  fields: { gap: spacing[3] },
  tools: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  off: { opacity: 0.4 },
  preview: { gap: spacing[1] },
  sample: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: spacing[3],
    paddingVertical: spacing[2],
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
  },
  tall: { minHeight: 64 },
});
