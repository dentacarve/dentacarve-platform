import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { Gradient } from './Gradient';
import { color, gradient, radius, spacing } from '../../theme';

export function Card({
  children,
  style,
  onPress,
  dark,
  tone,
  accessibilityLabel,
  accessibilityHint,
}: PropsWithChildren<{
  style?: ViewStyle;
  onPress?: () => void;
  dark?: boolean;
  /** Cream card for totals. */
  tone?: 'warm';
  accessibilityLabel?: string;
  accessibilityHint?: string;
}>) {
  const body = dark ? (
    <Gradient {...gradient.darkCard} style={[styles.base, styles.pad, style]}>
      {children}
    </Gradient>
  ) : (
    <View style={[styles.base, styles.pad, tone === 'warm' ? styles.warm : styles.light, style]}>
      {children}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => ({
        opacity: pressed ? 0.9 : 1,
        transform: [{ scale: pressed ? 0.99 : 1 }],
      })}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.cardLg },
  pad: { padding: spacing[4] },
  light: { backgroundColor: color.surface },
  warm: { backgroundColor: color.warmSoft },
});
