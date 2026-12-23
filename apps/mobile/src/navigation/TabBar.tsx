import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Bell, CirclePlus, House, List, UserRound } from 'lucide-react-native';
import { alpha, color, palette, spacing } from '../theme';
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

/** Dark forest tab bar with the lime active capsule (mockups' bottom nav). */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const unread = useUnreadBadge();
  const { t } = useI18n();
  return (
    <View
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing[3]) }]}
      accessibilityRole="tablist"
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const name = route.name as keyof typeof ICONS;
        const Icon = ICONS[name];
        const tint = focused ? palette.lime400 : color.onDarkMuted;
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
            style={styles.item}
          >
            <View
              style={[styles.capsule, focused && { backgroundColor: alpha(palette.lime400, 0.16) }]}
            >
              <Icon size={22} color={tint} strokeWidth={2} />
              {badge ? <View style={styles.dot} /> : null}
            </View>
            <Text
              variant="caption"
              weight={focused ? '700' : '500'}
              color={tint}
              style={styles.label}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: color.surfaceDarkDeep,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: spacing[2] + 2,
    paddingHorizontal: spacing[2],
  },
  item: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 6, minHeight: 52 },
  capsule: {
    width: 52,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 12 },
  dot: {
    position: 'absolute',
    top: 3,
    end: 12,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.lime400,
    borderWidth: 1.5,
    borderColor: color.surfaceDarkDeep,
  },
});
