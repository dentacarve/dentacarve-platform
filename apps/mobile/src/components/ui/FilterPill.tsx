import { Pressable, StyleSheet, View } from 'react-native';
import { Gradient } from './Gradient';
import { CENTER_NUDGE, color, gradient, HIT, radius, spacing } from '../../theme';
import { Text } from './Text';

/** Segmented pills that sit on the mint header (Cases filter, wizard choices). */
export function FilterPill({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const inner = (
    <View style={styles.inner}>
      <Text
        style={CENTER_NUDGE}
        variant="small"
        weight={selected ? '700' : '600'}
        color={selected ? color.onAccent : color.primary}
      >
        {label}
      </Text>
    </View>
  );
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.pill,
        !selected && {
          borderWidth: 1,
          borderColor: color.border,
          backgroundColor: color.surfaceRaised,
        },
      ]}
    >
      {selected ? (
        <Gradient {...gradient.button} style={styles.fill}>
          {inner}
        </Gradient>
      ) : (
        inner
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: radius.pill, minHeight: HIT, justifyContent: 'center' },
  fill: { borderRadius: radius.pill, minHeight: HIT, justifyContent: 'center' },
  inner: {
    paddingHorizontal: spacing[4],
    minHeight: HIT,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
