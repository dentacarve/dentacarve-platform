import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { Gradient } from './Gradient';
import * as Haptics from 'expo-haptics';
import { CENTER_NUDGE, color, gradient, radius, spacing } from '../../theme';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'warm' | 'ghost';

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: 'md' | 'lg';
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: ViewStyle;
  accessibilityHint?: string;
  testID?: string;
}

/**
 * Rounded buttons. Primary = teal, one per view. Warm = mustard second
 * action. Secondary = deep teal. Ghost = 1.5 px teal outline.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  loading,
  disabled,
  icon,
  style,
  accessibilityHint,
  testID,
}: ButtonProps) {
  // The ghost outline adds 1.5 px on each side.
  const height = (size === 'lg' ? 52 : 44) - (variant === 'ghost' ? 3 : 0);
  const fg =
    variant === 'primary'
      ? color.onAccent
      : variant === 'secondary'
        ? color.onPrimary
        : variant === 'warm'
          ? color.onWarm
          : color.link;
  const inactive = disabled || loading;
  const content = (
    <View style={[styles.inner, { minHeight: height }]}>
      {loading ? <ActivityIndicator color={fg} /> : icon}
      {/* No adjustsFontSizeToFit: on iOS (Fabric) it ignored minimumFontScale
          and shrank some labels to ~5 px. Long labels (ru/fr) wrap instead. */}
      <Text
        variant="body"
        weight="700"
        color={fg}
        numberOfLines={2}
        style={[styles.label, CENTER_NUDGE, size === 'md' ? styles.mdText : undefined]}
      >
        {label}
      </Text>
    </View>
  );
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.base,
        variant === 'secondary' && { backgroundColor: color.primary },
        variant === 'ghost' && { borderWidth: 1.5, borderColor: color.accent },
        variant === 'warm' && { backgroundColor: color.warm },
        {
          opacity: inactive ? 0.5 : pressed ? 0.88 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        style,
      ]}
    >
      {variant === 'primary' ? (
        <Gradient {...gradient.button} style={styles.fill}>
          {content}
        </Gradient>
      ) : (
        content
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.button, overflow: 'visible', minHeight: 44 },
  fill: { borderRadius: radius.button },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing[2],
    paddingHorizontal: spacing[5],
    paddingVertical: spacing[1],
  },
  label: { flexShrink: 1, textAlign: 'center' },
  mdText: { fontSize: 15 },
});
