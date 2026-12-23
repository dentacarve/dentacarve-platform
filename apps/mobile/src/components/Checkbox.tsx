import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { Text } from './ui';
import { color, HIT, palette, radius, spacing } from '../theme';

/** Square checkbox with a label (consent, "I understand"). The whole row is the hit target. */
export function Checkbox({
  checked,
  onChange,
  label,
  children,
  testID,
  error,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  /** Rich label (links); used instead of `label` when given. */
  children?: ReactNode;
  testID?: string;
  error?: boolean;
}) {
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      style={styles.row}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      hitSlop={4}
      testID={testID}
    >
      <View style={[styles.box, checked && styles.boxOn, error && !checked && styles.boxError]}>
        {checked ? <Check size={16} color={palette.ink} strokeWidth={3} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        {children ?? (
          <Text variant="small" color={color.ink}>
            {label}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing[3],
    minHeight: HIT - 8,
    paddingVertical: 4,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: radius.sm - 2,
    borderWidth: 1.5,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  boxOn: { backgroundColor: palette.lime400, borderColor: palette.lime500 },
  boxError: { borderColor: color.danger },
});
