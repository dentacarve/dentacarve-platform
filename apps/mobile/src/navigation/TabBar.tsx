import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Bell, CirclePlus, House, List, UserRound } from 'lucide-react-native';
import { CENTER_NUDGE, color, radius, spacing } from '../theme';
import { Text } from '../components/ui';
import { qk } from '../hooks/queries';
import { api } from '../lib/api';
import { useAuth } from '../providers/AuthProvider';
import { useI18n } from '../i18n';

const ICONS = {
  Home: House,
  Cases: List,
  New: CirclePlus,
  Alerts: Bell,
  Account: UserRound,
} as const;

/** Unread alerts badge; never polls for guests (no session → the API would 401). */
function useUnreadBadge(): number {
  const { state } = useAuth();
  const q = useQuery({
    queryKey: qk.unread,
    queryFn: () => api().notifications.unreadCount(),
    refetchInterval: 20_000,
    enabled: state.status === 'signedIn',
  });
  return state.status === 'signedIn' ? (q.data?.count ?? 0) : 0;
}

/** Floating deep teal bar; the active tab opens into a mint pill with its label. */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const unread = useUnreadBadge();
  const { t } = useI18n();
  return (
    <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom - 8, spacing[3]) }]}>
      <View style={styles.bar} accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const name = route.name as keyof typeof ICONS;
          const Icon = ICONS[name];
          const tint = focused ? color.primary : color.onDarkMuted;
          const badge = name === 'Alerts' && unread > 0;
          const label = t(`common.tabs.${name}`);
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={
                badge ? t('common.tabs.unreadA11y', { tab: label, count: unread }) : label
              }
              onPress={() => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
              }}
              style={[styles.item, focused && styles.itemOn]}
            >
              <View>
                <Icon size={22} color={tint} strokeWidth={2} />
                {badge ? <View style={styles.dot} /> : null}
              </View>
              {focused ? (
                <Text
                  variant="small"
                  weight="700"
                  color={tint}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                  style={[styles.label, CENTER_NUDGE]}
                >
                  {label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: { backgroundColor: color.bg, paddingHorizontal: spacing[3], paddingTop: spacing[2] },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 64,
    borderRadius: radius.sheet,
    backgroundColor: color.surfaceDark,
    paddingHorizontal: spacing[2],
  },
  item: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 48,
    minWidth: 48,
    borderRadius: radius.pill,
  },
  itemOn: { flexShrink: 1, backgroundColor: color.hero, paddingHorizontal: spacing[3] },
  label: { flexShrink: 1 },
  dot: {
    position: 'absolute',
    top: -2,
    end: -3,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: color.warm,
    borderWidth: 1.5,
    borderColor: color.surfaceDark,
  },
});
