import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WifiOff } from 'lucide-react-native';
import { subscribeConnectivity } from '../lib/api';
import { color, radius, spacing } from '../theme';
import { Text } from './ui';
import { useI18n } from '../i18n';

/** Reactive offline pill (the earlier app src/components/OfflineBanner.tsx idea). */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  useEffect(() => subscribeConnectivity((online) => setOffline(!online)), []);
  if (!offline) return null;
  return (
    <View
      style={[styles.wrap, { top: insets.top + 4 }]}
      pointerEvents="none"
      accessibilityLiveRegion="polite"
    >
      <WifiOff size={16} color={color.warning} />
      <Text variant="caption" weight="600" color={color.warning}>
        {t('app.offline')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    gap: spacing[2],
    alignItems: 'center',
    backgroundColor: color.warningBg,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[2],
    borderRadius: radius.pill,
  },
});
