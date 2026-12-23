import type { PropsWithChildren } from 'react';
import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import LinearGradient, { type LinearGradientProps } from 'react-native-linear-gradient';

/**
 * Gradient background for a laid-out View. Under the New Architecture
 * react-native-linear-gradient paints (and clips children) inside its padding
 * box, so padded gradients came out inset and cut off. Here the gradient is
 * an absolute-fill layer and layout/padding live on a plain View.
 */
export function Gradient({
  style,
  children,
  pointerEvents,
  ...gradientProps
}: PropsWithChildren<Omit<LinearGradientProps, 'style'> & { style?: StyleProp<ViewStyle> }>) {
  return (
    <View style={[styles.clip, style]} pointerEvents={pointerEvents}>
      <LinearGradient {...gradientProps} style={StyleSheet.absoluteFill} pointerEvents="none" />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ clip: { overflow: 'hidden' } });
