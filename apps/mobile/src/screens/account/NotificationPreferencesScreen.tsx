import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Mail, MessageCircle } from 'lucide-react-native';
import type { NotificationPreferences } from '@dd/shared';
import { DetailHeader } from '../../components/DetailHeader';
import { Card, Text } from '../../components/ui';
import { api, isApiError } from '../../lib/api';
import { applyPrefChange, canEnableWhatsApp, whatsappConsentCopy } from '../../lib/checkoutLogic';
import { color, HIT, palette, spacing } from '../../theme';
import { useI18n } from '../../i18n';

type Channel = 'push' | 'email' | 'whatsapp';
const KEY = ['notification-preferences'];

/**
 * Phase 4: per-channel notification preferences. WhatsApp is opt-in and each
 * change is recorded as a consent on the server (append-only).
 */
export function NotificationPreferencesScreen() {
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const qc = useQueryClient();
  const prefs = useQuery({ queryKey: KEY, queryFn: () => api().me.notificationPreferences() });

  const update = useMutation({
    mutationFn: (change: Partial<Record<Channel, boolean>>) =>
      api().me.updateNotificationPreferences({
        ...change,
        source: Platform.OS === 'ios' ? 'ios' : 'android',
      }),
    onMutate: async (change) => {
      await qc.cancelQueries({ queryKey: KEY });
      const prev = qc.getQueryData<NotificationPreferences>(KEY);
      if (prev) qc.setQueryData(KEY, applyPrefChange(prev, change));
      return { prev };
    },
    onError: (e, _c, ctx) => {
      if (ctx?.prev) qc.setQueryData(KEY, ctx.prev);
      Alert.alert(
        t('account.common.saveFailed'),
        isApiError(e) ? e.message : t('payments.pay.tryAgain'),
      );
    },
    onSuccess: (next) => qc.setQueryData(KEY, next),
  });

  const p = prefs.data;

  return (
    <View style={styles.root}>
      <DetailHeader
        title={t('account.notifications.title')}
        subtitle={t('account.notifications.subtitle')}
      />
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + spacing[8] }]}
      >
        {prefs.isLoading ? (
          <ActivityIndicator color={color.primary} style={{ marginTop: spacing[6] }} />
        ) : null}
        {prefs.isError ? (
          <Text variant="small" color={color.danger}>
            {t('account.notifications.loadFailed')}
          </Text>
        ) : null}
        {p ? (
          <Card style={styles.group}>
            <PrefRow
              icon={<Bell size={20} color={color.primary} />}
              title={t('account.notifications.push')}
              detail={t('account.notifications.pushDetail')}
              value={p.push}
              onChange={(v) => update.mutate({ push: v })}
            />
            <PrefRow
              icon={<Mail size={20} color={color.primary} />}
              title={t('account.notifications.email')}
              detail={t('account.notifications.emailDetail')}
              value={p.email}
              onChange={(v) => update.mutate({ email: v })}
            />
            <PrefRow
              icon={
                <MessageCircle
                  size={20}
                  color={canEnableWhatsApp(p) ? color.primary : color.inkMuted}
                />
              }
              title="WhatsApp"
              detail={whatsappConsentCopy(p)}
              value={p.whatsapp}
              disabled={!canEnableWhatsApp(p) && !p.whatsapp}
              onChange={(v) => update.mutate({ whatsapp: v })}
            />
          </Card>
        ) : null}
        <Text variant="caption" color={color.inkMuted} style={{ paddingHorizontal: 4 }}>
          {t('account.notifications.securityNote')}
        </Text>
      </ScrollView>
    </View>
  );
}

function PrefRow({
  icon,
  title,
  detail,
  value,
  disabled,
  onChange,
}: {
  icon: React.ReactNode;
  title: string;
  detail: string;
  value: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      {icon}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="body" weight="600" color={disabled ? color.inkMuted : color.ink}>
          {title}
        </Text>
        <Text variant="caption" color={color.inkMuted}>
          {detail}
        </Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: palette.lime500, false: color.border }}
        thumbColor={color.surfaceRaised}
        accessibilityLabel={title}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  body: { paddingHorizontal: spacing[4], gap: spacing[3], paddingTop: spacing[2] },
  group: { paddingVertical: spacing[1] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    minHeight: HIT + 12,
    paddingVertical: spacing[2],
  },
});
