import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/ui';
import {
  LOWER_ROW_LEFT,
  LOWER_ROW_RIGHT,
  UPPER_ROW_LEFT,
  UPPER_ROW_RIGHT,
} from '../../../components/ToothChart';
import { color, radius, spacing } from '../../../theme';

const ARCHES = [
  { name: 'Upper', rows: [UPPER_ROW_RIGHT, UPPER_ROW_LEFT] },
  { name: 'Lower', rows: [LOWER_ROW_RIGHT, LOWER_ROW_LEFT] },
];

/** Read-only tooth chart. The order form's chart is made of checkboxes, so it cannot be used here. */
export function TeethView({ selected }: { selected: number[] }) {
  return (
    <View
      style={styles.chart}
      accessible
      accessibilityLabel={selected.length ? `Teeth ${selected.join(', ')}` : 'No teeth selected'}
    >
      {ARCHES.map((a) => (
        <View key={a.name} style={styles.arch}>
          <Text variant="caption" color={color.inkMuted}>
            {a.name}
          </Text>
          {a.rows.map((row) => (
            <View key={row[0]} style={styles.row}>
              {row.map((n) => {
                const on = selected.includes(n);
                return (
                  <View key={n} style={[styles.tooth, on && styles.on]}>
                    <Text
                      variant="caption"
                      weight={on ? '700' : '500'}
                      color={on ? color.onAccent : color.ink}
                      tabular
                    >
                      {n}
                    </Text>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: spacing[3], direction: 'ltr' },
  arch: { gap: spacing[1] },
  row: { flexDirection: 'row', gap: spacing[1] },
  tooth: {
    flex: 1,
    minHeight: 34,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  on: { backgroundColor: color.accent, borderColor: color.accent },
});
