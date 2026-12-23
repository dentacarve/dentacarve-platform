import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, radius, spacing } from '../../theme';

/** Flat mint header band with rounded bottom corners. Text on it: color.onHero / onHeroMuted. */
export function GradientHeader({
  children,
  style,
  bottomPad = spacing[5],
}: PropsWithChildren<{ style?: ViewStyle; bottomPad?: number }>) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.band,
        { paddingTop: insets.top + spacing[3], paddingBottom: bottomPad },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    backgroundColor: color.hero,
    borderBottomLeftRadius: radius.sheet,
    borderBottomRightRadius: radius.sheet,
    paddingHorizontal: spacing[5],
    marginBottom: spacing[4],
  },
});
