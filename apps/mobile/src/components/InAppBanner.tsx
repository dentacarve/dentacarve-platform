import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell } from 'lucide-react-native';
import { color, palette, radius, shadow, spacing } from '../theme';
import { Text } from './ui';

/** Foreground push banner (iOS shows no system banner while the app is open — the earlier app pattern). */
export function InAppBanner({
  title,
  body,
  onPress,
  onDismiss,
}: {
  title: string;
  body: string;
  onPress: () => void;
  onDismiss: () => void;
}) {
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const t = setTimeout(onDismiss, 6000);
    return () => clearTimeout(t);
  }, [onDismiss]);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="alert"
      style={[styles.wrap, shadow.raised, { top: insets.top + spacing[2] }]}
    >
      <View style={styles.icon}>
        <Bell size={18} color={palette.ink} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="small" weight="700" color={color.onDark}>
          {title}
        </Text>
        <Text variant="caption" color={color.onDarkMuted} numberOfLines={2}>
          {body}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    start: spacing[4],
    end: spacing[4],
    flexDirection: 'row',
    gap: spacing[3],
    alignItems: 'center',
    padding: spacing[3],
    borderRadius: radius.card,
    backgroundColor: color.surfaceDarkDeep,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: palette.lime400,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
