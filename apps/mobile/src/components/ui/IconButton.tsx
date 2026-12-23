import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { alpha, color, HIT, radius } from '../../theme';

export function IconButton({
  icon,
  onPress,
  label,
  onHeader = true,
}: {
  icon: ReactNode;
  onPress: () => void;
  label: string;
  onHeader?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: onHeader
            ? alpha(color.surfaceRaised, pressed ? 0.6 : 0.85)
            : pressed
              ? color.border
              : color.surfaceRaised,
        },
        !onHeader && { borderWidth: 1, borderColor: color.border },
      ]}
    >
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: HIT,
    height: HIT,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
