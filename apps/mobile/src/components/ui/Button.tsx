import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { Gradient } from './Gradient';
import * as Haptics from 'expo-haptics';
import { alpha, color, gradient, radius, shadow, spacing } from '../../theme';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'ghostOnDark' | 'subtleOnDark';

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
 * Pill buttons from the style board. Primary = lime gradient, ink text, one
 * per view. Secondary = forest 800. Ghost = 1.5 px outline.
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
  const height = size === 'lg' ? 52 : 44;
  const fg =
    variant === 'primary'
      ? color.onAccent
      : variant === 'secondary' || variant === 'ghostOnDark' || variant === 'subtleOnDark'
        ? color.onDark
        : color.ink;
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
        style={[styles.label, size === 'md' ? styles.mdText : undefined]}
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
        variant === 'primary' && shadow.raised,
        variant === 'secondary' && { backgroundColor: color.primary },
        variant === 'ghost' && { borderWidth: 1.5, borderColor: color.primary },
        variant === 'ghostOnDark' && { borderWidth: 1.5, borderColor: alpha(color.onDark, 0.5) },
        variant === 'subtleOnDark' && { backgroundColor: alpha(color.onDark, 0.1) },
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
  base: { borderRadius: radius.pill, overflow: 'visible', minHeight: 44 },
  fill: { borderRadius: radius.pill },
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
