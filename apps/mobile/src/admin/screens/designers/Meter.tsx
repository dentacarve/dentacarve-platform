import { StyleSheet, View } from 'react-native';
import { color, radius } from '../../../theme';

/** Load bar that changes colour as it fills up. */
export function Meter({
  value,
  max,
  tone = 'brand',
  label,
}: {
  value: number;
  max: number;
  tone?: 'brand' | 'warning' | 'danger';
  label: string;
}) {
  const pct = Math.min(100, Math.max(0, (value / Math.max(1, max)) * 100));
  return (
    <View
      style={styles.track}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}
    >
      <View
        style={[
          styles.fill,
          {
            width: `${pct}%`,
            backgroundColor:
              tone === 'danger' ? color.danger : tone === 'warning' ? color.warning : color.accent,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: color.border,
    overflow: 'hidden',
  },
  fill: { height: 8, borderRadius: radius.pill },
});
