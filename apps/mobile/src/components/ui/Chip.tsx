import { StyleSheet, View, type ViewStyle } from 'react-native';
import { CENTER_NUDGE, radius, tones, type Tone } from '../../theme';
import { Text } from './Text';

/** Capsule status chip (12 px bold). Rush = cream. */
export function Chip({
  label,
  tone = 'neutral',
  style,
  bordered,
}: {
  label: string;
  tone?: Tone;
  style?: ViewStyle;
  bordered?: boolean;
}) {
  const t = tones[tone];
  return (
    <View
      accessibilityRole="text"
      style={[
        styles.chip,
        { backgroundColor: t.bg },
        (bordered ?? tone === 'neutral') && { borderWidth: 1, borderColor: t.border },
        style,
      ]}
    >
      <Text variant="chip" style={CENTER_NUDGE} color={t.fg} numberOfLines={1} tabular>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
});
