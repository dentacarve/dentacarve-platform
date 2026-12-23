import type { PropsWithChildren } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { color } from '../../theme';

export function Screen({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  return <View style={[styles.root, style]}>{children}</View>;
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: color.bg } });
