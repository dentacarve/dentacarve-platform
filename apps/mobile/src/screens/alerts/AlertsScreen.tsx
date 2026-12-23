import { RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  AlertCircle,
  BellOff,
  CalendarDays,
  Check,
  Download,
  Eye,
  Hourglass,
  Inbox,
  Receipt,
  RotateCcw,
} from 'lucide-react-native';
import type { NotificationDto } from '@dd/shared';
import { Button, Card, EmptyState, GradientHeader, Text } from '../../components/ui';
import { useMarkRead, useNotifications } from '../../hooks/queries';
import { formatAlertTime, groupByDay } from '../../lib/format';
import { color, palette, spacing, tones, type Tone } from '../../theme';
import { usePullRefresh } from '../../hooks/usePullRefresh';
import { useI18n } from '../../i18n';

function visual(eventCode: string): { Icon: typeof Eye; tone: Tone } {
  // API event codes are UPPER_SNAKE (PREVIEW_READY, PAYMENT_RECEIVED, …); the mock uses
  // lower-case — normalise so both map to the same icon.
  const c = eventCode.toLowerCase();
  if (c.includes('covered_by_credits')) return { Icon: Check, tone: 'success' };
  if (c.includes('preview')) return { Icon: Eye, tone: 'review' };
  if (
    c.includes('rejected') ||
    c.includes('hold') ||
    c.includes('fail') ||
    c.includes('breach') ||
    c.includes('cancel')
  )
    return { Icon: AlertCircle, tone: 'danger' };
  if (c.includes('at_risk')) return { Icon: AlertCircle, tone: 'warning' };
  if (c.includes('bank_transfer') || c.includes('payment_due'))
    return { Icon: Hourglass, tone: 'warning' };
  if (c.includes('payment')) return { Icon: Check, tone: 'success' };
  if (c.includes('invoice')) return { Icon: Receipt, tone: 'success' };
  if (c.includes('files') || c.includes('released')) return { Icon: Download, tone: 'review' };
  if (c.includes('revision')) return { Icon: RotateCcw, tone: 'review' };
  if (
    c.includes('plan') ||
    c.includes('subscription') ||
    c.includes('renew') ||
    c.includes('credit')
  )
    return { Icon: CalendarDays, tone: 'warning' };
  return { Icon: Inbox, tone: 'neutral' };
}

/** Inbox (Alerts.dc.html): Today / Earlier, unread dot, mark all read. */
export function AlertsScreen() {
  const nav = useNavigation();
  const { t } = useI18n();
  const { data, refetch, isLoading } = useNotifications();
  const pull = usePullRefresh(refetch);
  const markRead = useMarkRead();
  const sections = groupByDay(data?.items ?? []);
  const unread = (data?.items ?? []).some((n) => !n.readAt);

  function open(n: NotificationDto) {
    if (!n.readAt) markRead.mutate({ ids: [n.id] });
    if (n.caseId) nav.navigate('CaseDetail', { caseId: n.caseId });
  }

  return (
    <View style={styles.root}>
      <GradientHeader>
        <View style={styles.head}>
          <Text
            variant="h2"
            weight="700"
            color={color.onDark}
            style={{ fontSize: 30, lineHeight: 36 }}
            accessibilityRole="header"
          >
            {t('alerts.title')}
          </Text>
          {unread ? (
            <Button
              label={t('alerts.markAllRead')}
              variant="subtleOnDark"
              size="md"
              onPress={() => markRead.mutate({ all: true })}
            />
          ) : null}
        </View>
      </GradientHeader>
      <SectionList
        sections={sections}
        keyExtractor={(n) => n.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={color.primary}
          />
        }
        renderSectionHeader={({ section }) => (
          <Text variant="caption" weight="600" color={color.inkMuted} style={styles.section}>
            {section.title}
          </Text>
        )}
        renderItem={({ item }) => {
          const { Icon, tone } = visual(item.eventCode);
          const tn = tones[tone];
          return (
            <Card
              onPress={() => open(item)}
              style={styles.item}
              accessibilityLabel={`${item.readAt ? '' : t('alerts.unreadPrefix')}${item.title}. ${item.body}. ${formatAlertTime(item.createdAt)}`}
            >
              <View style={[styles.icon, { backgroundColor: tn.bg }]}>
                <Icon size={20} color={tone === 'review' ? palette.forest700 : tn.fg} />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <View style={styles.titleRow}>
                  <Text variant="body" weight="700" style={{ fontSize: 15 }} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text variant="caption" color={color.inkMuted} style={{ fontSize: 12 }}>
                    {formatAlertTime(item.createdAt)}
                  </Text>
                </View>
                <Text variant="small" weight="400" color={color.inkMuted}>
                  {item.body}
                </Text>
              </View>
              {!item.readAt ? (
                <View style={styles.unread} accessibilityLabel={t('alerts.unread')} />
              ) : (
                <View style={{ width: 8 }} />
              )}
            </Card>
          );
        }}
        ListEmptyComponent={
          isLoading ? null : (
            <EmptyState
              icon={<BellOff size={28} color={color.primary} />}
              title={t('alerts.emptyTitle')}
              body={t('alerts.emptyBody')}
            />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  list: { paddingHorizontal: spacing[4], paddingBottom: spacing[6], gap: 10 },
  section: { paddingHorizontal: 4, paddingTop: spacing[1] },
  item: { flexDirection: 'row', gap: spacing[3], padding: 14 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing[2] },
  unread: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: color.successIcon,
    marginTop: 6,
  },
});
