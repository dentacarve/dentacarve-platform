import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextField, type TextFieldProps } from '../../../components/ui';
import { color, spacing } from '../../../theme';
import { type Option, SelectField } from '../../kit';

/** Small help text under a field. */
export function Hinted({ hint, children }: { hint?: string; children: ReactNode }) {
  return (
    <View style={styles.hinted}>
      {children}
      {hint ? (
        <Text variant="caption" color={color.inkMuted}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const clean = (t: string, decimals: number) => {
  const s = t.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const [whole = '', ...rest] = s.split('.');
  return decimals && rest.length ? `${whole}.${rest.join('').slice(0, decimals)}` : whole;
};
const parse = (t: string) => (t === '' ? null : Number(t));
const show = (v: number | null) => (v === null || !Number.isFinite(v) ? '' : String(v));

/**
 * Number input, zero or more. Empty = null; callers that need a number store NaN,
 * so saving stays blocked until it is filled in.
 */
export function NumberField({
  label,
  hint,
  error,
  value,
  decimals = 0,
  onChange,
  ...rest
}: {
  label: string;
  hint?: string;
  error?: string | null;
  value: number | null;
  /** Digits allowed after the point. */
  decimals?: number;
  onChange: (v: number | null) => void;
} & Pick<TextFieldProps, 'editable' | 'placeholder'>) {
  // The typed text is kept so "1." or "0.0" is not rewritten while typing.
  const [text, setText] = useState(() => show(value));
  const [seen, setSeen] = useState(value);
  if (!Object.is(value, seen)) {
    setSeen(value);
    if (!Object.is(parse(text), value)) setText(show(value));
  }
  return (
    <Hinted hint={hint}>
      <TextField
        label={label}
        error={error}
        value={text}
        keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
        onChangeText={(t) => {
          const next = clean(t, decimals);
          setText(next);
          onChange(parse(next));
        }}
        {...rest}
      />
    </Hinted>
  );
}

/** Whole number inside min..max, or a message to show under the field. */
export const rangeError = (v: number, min: number, max: number) =>
  Number.isInteger(v) && v >= min && v <= max ? null : `${min} to ${max}`;

/** Select over catalogue codes. Keeps showing the saved code when it is not in the list. */
export function CodeSelect({
  label,
  value,
  rows,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  rows: readonly { code: string; name: string }[] | undefined;
  onChange: (code: string) => void;
  disabled?: boolean;
}) {
  const options: Option[] = (rows ?? []).map((r) => ({ value: r.code, label: r.name }));
  if (value && !options.some((o) => o.value === value)) options.unshift({ value, label: value });
  return (
    <SelectField
      label={label}
      value={value}
      options={options}
      onChange={onChange}
      disabled={disabled}
    />
  );
}

/** One item per line. Keeps the raw text so a new line is not eaten while typing. */
export function LinesField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: readonly string[];
  onChange: (v: string[]) => void;
}) {
  const [text, setText] = useState(() => value.join('\n'));
  return (
    <Hinted hint={hint}>
      <TextField
        label={label}
        value={text}
        multiline
        onChangeText={(t) => {
          setText(t);
          onChange(
            t
              .split('\n')
              .map((x) => x.trim())
              .filter(Boolean),
          );
        }}
      />
    </Hinted>
  );
}

const styles = StyleSheet.create({ hinted: { gap: spacing[1] } });
