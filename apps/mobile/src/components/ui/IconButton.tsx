import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { alpha, color, HIT, radius } from '../../theme';

export function IconButton({
  icon,
  onPress,
  label,
  onDark = true,
}: {
  icon: ReactNode;
  onPress: () => void;
  label: string;
  onDark?: boolean;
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
          backgroundColor: onDark
            ? alpha(color.onDark, pressed ? 0.18 : 0.1)
            : pressed
              ? color.border
              : color.surfaceRaised,
        },
        !onDark && { borderWidth: 1, borderColor: color.border },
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
