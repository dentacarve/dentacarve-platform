/** Form pieces shared by the configuration screens (config, case types, tiers, pricing, workflow). */
import { type ReactNode, useEffect, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { isApiError } from '@dd/api-client';
import { Button, Text, TextField, type TextFieldProps } from '../../../components/ui';
import { color, HIT, radius, spacing } from '../../../theme';
import { ConfirmSheet, Note, Sheet } from '../../kit';

/** API errors carry the list of wrong fields in `details`; show them, not only the headline. */
export async function withDetails<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (!isApiError(e) || e.status === 403) throw e;
    const d = e.details as unknown;
    const list = Array.isArray(d) ? d : (d as { errors?: unknown } | null | undefined)?.errors;
    if (!Array.isArray(list)) throw e;
    const lines = (list as { path?: string; message?: string }[])
      .filter((x) => x?.message)
      .map((x) => (x.path ? `${x.path}: ${x.message}` : x.message));
    throw lines.length ? new Error(`${e.message}\n${lines.join('\n')}`) : e;
  }
}

export function confirmDiscard(dirty: boolean, leave: () => void) {
  if (!dirty) return leave();
  Alert.alert('Discard your changes?', 'They are not saved yet.', [
    { text: 'Keep editing', style: 'cancel' },
    { text: 'Discard', style: 'destructive', onPress: leave },
  ]);
}

/** Back button and back swipe ask first while a draft has unsaved edits. */
export function useUnsavedGuard(dirty: boolean) {
  const nav = useNavigation();
  usePreventRemove(dirty, ({ data }) => confirmDiscard(true, () => nav.dispatch(data.action)));
}

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

type BaseField = Omit<TextFieldProps, 'value' | 'onChangeText' | 'onChange'> & { hint?: string };

/**
 * Text box over a parsed value (number, list). It keeps what was typed, so
 * "1." or a trailing comma is not rewritten; it re-reads the value only when
 * something else changed it (discard, reorder).
 */
export function ParsedField<T>({
  value,
  format,
  parse,
  onChange,
  hint,
  ...rest
}: BaseField & {
  value: T;
  format: (v: T) => string;
  parse: (text: string) => T;
  onChange: (v: T) => void;
}) {
  const now = JSON.stringify(value);
  const [text, setText] = useState(() => format(value));
  const [last, setLast] = useState(now);
  if (now !== last) {
    setLast(now);
    setText(format(value));
  }
  return (
    <View style={styles.field}>
      <TextField
        autoCapitalize="none"
        autoCorrect={false}
        {...rest}
        value={text}
        onChangeText={(t) => {
          const v = parse(t);
          setText(t);
          setLast(JSON.stringify(v));
          onChange(v);
        }}
      />
      {hint ? (
        <Text variant="caption" color={color.inkMuted}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** Empty gives null, anything that is not a number gives NaN (so validation refuses it). */
export function NumField({
  value,
  onChange,
  scale = 1,
  min,
  max,
  error,
  ...rest
}: BaseField & {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  /** Stored value = typed value x scale, rounded (hours to minutes, 1.25 to 125). */
  scale?: number;
  min?: number;
  max?: number;
}) {
  const [bad, setBad] = useState(false);
  const signed = min === undefined || min < 0;
  const shown = value !== null && value !== undefined && !Number.isNaN(value) ? value : null;
  const range =
    shown === null
      ? null
      : min !== undefined && shown / scale < min
        ? `At least ${min}`
        : max !== undefined && shown / scale > max
          ? `At most ${max}`
          : null;
  return (
    <ParsedField<number | null | undefined>
      {...rest}
      keyboardType={signed && Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'decimal-pad'}
      value={value}
      format={(v) =>
        v === null || v === undefined || Number.isNaN(v)
          ? ''
          : String(scale === 1 ? v : Number((v / scale).toFixed(4)))
      }
      parse={(t) => {
        const s = t.trim().replace(',', '.');
        if (!s) return null;
        const n = Number(s);
        if (!Number.isFinite(n)) return NaN;
        return scale === 1 ? n : Math.round(n * scale);
      }}
      onChange={(v) => {
        setBad(Number.isNaN(v));
        onChange(v ?? null);
      }}
      error={error ?? (bad && Number.isNaN(value) ? 'Enter a number' : range)}
    />
  );
}

export function FieldHint({ children }: { children: string }) {
  return (
    <Text variant="caption" color={color.inkMuted}>
      {children}
    </Text>
  );
}

export function Box({ children }: { children: ReactNode }) {
  return <View style={styles.box}>{children}</View>;
}

export function Chips({ children }: { children: ReactNode }) {
  return <View style={styles.chips}>{children}</View>;
}

/** One item of a long form: closed it is a single line, open it shows its fields. */
export function Fold({
  title,
  subtitle,
  open,
  onToggle,
  children,
}: {
  title: string;
  subtitle?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const Icon = open ? ChevronUp : ChevronDown;
  return (
    <Box>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={styles.foldHead}
      >
        <View style={styles.flex}>
          <Text variant="body" weight="600">
            {title}
          </Text>
          {subtitle ? <FieldHint>{subtitle}</FieldHint> : null}
        </View>
        <Icon size={18} color={color.inkMuted} />
      </Pressable>
      {open ? children : null}
    </Box>
  );
}

const SHOWN_ISSUES = 4;

/**
 * Edit form in a sheet: checks the form, then asks for the reason and saves.
 * Mount it only while editing. Closing with changes asks first.
 */
export function EditSheet({
  title,
  description,
  dirty,
  readOnly,
  check,
  confirmTitle,
  confirmDescription,
  confirmLabel,
  onSave,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  dirty: boolean;
  readOnly: boolean;
  /** Problems to fix; empty when the form can be saved. */
  check: () => string[];
  confirmTitle: string;
  confirmDescription: string;
  confirmLabel: string;
  onSave: (reason: string) => Promise<unknown>;
  onClose: () => void;
  children: ReactNode;
}) {
  const [issues, setIssues] = useState<string[]>([]);
  const [confirm, setConfirm] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved || confirm) return;
    // iOS cannot dismiss two stacked sheets at once: let the top one go first.
    const t = setTimeout(onClose, 400);
    return () => clearTimeout(t);
  }, [saved, confirm, onClose]);
  return (
    <Sheet
      open
      onClose={() => confirmDiscard(dirty && !saved && !readOnly, onClose)}
      title={title}
      description={description}
      footer={
        readOnly ? undefined : (
          <>
            {issues.slice(0, SHOWN_ISSUES).map((i) => (
              <Note key={i} tone="danger">
                {i}
              </Note>
            ))}
            {issues.length > SHOWN_ISSUES ? (
              <Note tone="danger">{`and ${issues.length - SHOWN_ISSUES} more`}</Note>
            ) : null}
            <Button
              label="Review & save"
              disabled={saved}
              onPress={() => {
                const found = [...new Set(check())];
                setIssues(found);
                if (!found.length) setConfirm(true);
              }}
            />
          </>
        )
      }
    >
      {children}
      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title={confirmTitle}
        description={confirmDescription}
        confirmLabel={confirmLabel}
        onConfirm={async (reason) => {
          await onSave(reason);
          setSaved(true);
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  field: { gap: spacing[1] },
  box: {
    gap: spacing[3],
    padding: spacing[3],
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1] },
  foldHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], minHeight: HIT },
});
