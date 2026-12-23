import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { color, radius, spacing } from '../../theme';
import { Text } from './Text';

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.wrap}>
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text variant="h3" align="center">
        {title}
      </Text>
      {body ? (
        <Text variant="small" color={color.inkMuted} align="center">
          {body}
        </Text>
      ) : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: spacing[2], padding: spacing[8] },
  icon: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    backgroundColor: color.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing[2],
  },
});
