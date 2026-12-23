import { Pressable, StyleSheet, View } from 'react-native';
import { Gradient } from './Gradient';
import { alpha, color, gradient, HIT, radius, spacing } from '../../theme';
import { Text } from './Text';

/** Segmented pills that sit on the dark header (Cases filter, wizard choices). */
export function FilterPill({
  label,
  selected,
  onPress,
  onDark = true,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  onDark?: boolean;
}) {
  const inner = (
    <View style={styles.inner}>
      <Text
        variant="small"
        weight={selected ? '700' : '600'}
        color={selected ? color.onAccent : onDark ? color.onDark : color.ink}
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
          borderColor: onDark ? alpha(color.onDark, 0.3) : color.border,
          backgroundColor: onDark ? alpha(color.onDark, 0.08) : color.surfaceRaised,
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
