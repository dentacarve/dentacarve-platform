import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AlertCircle, ChevronRight, ClipboardList, Coins, Eye, Wallet } from 'lucide-react-native';
import { Button, Card, EmptyState, FilterPill, GradientHeader, Text } from '../../components/ui';
import { CaseCard } from '../../components/CaseCard';
import { useCases, useSubscription } from '../../hooks/queries';
import { formatCredits } from '../../lib/paymentState';
import { actionCallouts, summarizeCases, type ActionCallout } from './casesDashboard';
import { useCaseTypeNames } from '../../hooks/useCaseTypeNames';
import { useNow } from '../../hooks/useNow';
import { caseMatchesFilter, type CaseFilter } from '../../lib/format';
import { useAuth } from '../../providers/AuthProvider';
import { alpha, color, palette, radius, spacing } from '../../theme';
import { usePullRefresh } from '../../hooks/usePullRefresh';
import { flipX, useI18n } from '../../i18n';

export function CasesScreen() {
  const nav = useNavigation();
  const { t } = useI18n();
  const { state } = useAuth();
  const { data, isLoading, refetch, error } = useCases();
  const pull = usePullRefresh(refetch);
  const typeName = useCaseTypeNames();
  const now = useNow();
  const [filter, setFilter] = useState<CaseFilter>('active');
  const items = data?.items ?? [];
  const summary = useMemo(() => summarizeCases(items), [items]);
  const callouts = actionCallouts(summary);
  const { data: sub } = useSubscription();
  const counts = { active: summary.active, review: summary.toApprove };
  const visible = useMemo(() => {
    const list = items.filter((c) => caseMatchesFilter(c.status, filter));
    // Previews waiting on the customer float to the top.
    return [...list].sort(
      (a, b) => Number(b.status === 'PREVIEW_READY') - Number(a.status === 'PREVIEW_READY'),
    );
  }, [items, filter]);
  const orgName = state.me?.memberships[0]?.organizationName ?? '';

  return (
    <View style={styles.root}>
      <GradientHeader style={{ gap: spacing[4] }}>
        <View style={styles.titleRow}>
          <Text
            variant="h2"
            weight="700"
            color={color.onDark}
            style={{ fontSize: 30, lineHeight: 36 }}
            accessibilityRole="header"
          >
            {t('cases.list.title')}
          </Text>
          <Text
            variant="caption"
            color={color.onDarkMuted}
            numberOfLines={1}
            style={{ flexShrink: 1, marginStart: spacing[3] }}
          >
            {orgName}
          </Text>
        </View>
        <View style={styles.stats}>
          <Stat label={t('cases.list.statActive')} value={summary.active} />
          <Stat label={t('cases.list.statInDesign')} value={summary.inDesign} />
          <Stat
            label={t('cases.list.statToApprove')}
            value={summary.toApprove}
            highlight={summary.toApprove > 0}
          />
          <Stat label={t('cases.list.statDone')} value={summary.done} />
        </View>
        <View style={styles.filters} accessibilityRole="tablist">
          <FilterPill
            label={t('cases.list.filterActive', { count: counts.active })}
            selected={filter === 'active'}
            onPress={() => setFilter('active')}
          />
          <FilterPill
            label={t('cases.list.filterReview', { count: counts.review })}
            selected={filter === 'review'}
            onPress={() => setFilter('review')}
          />
          <FilterPill
            label={t('cases.list.filterDone')}
            selected={filter === 'done'}
            onPress={() => setFilter('done')}
          />
        </View>
      </GradientHeader>
      <FlatList
        data={visible}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={color.primary}
          />
        }
        ListHeaderComponent={
          <View style={styles.dash}>
            {callouts.map((c) => (
              <Callout
                key={c.key}
                callout={c}
                onPress={() => {
                  if (c.key === 'info') setFilter('active');
                  else setFilter('review');
                }}
              />
            ))}
            <Card
              onPress={() => nav.navigate('Plan')}
              style={styles.planCard}
              accessibilityLabel={t('cases.list.planA11y')}
            >
              <Coins size={20} color={color.primary} />
              <View style={{ flex: 1 }}>
                <Text variant="small" weight="700">
                  {sub ? sub.plan.name : t('cases.list.payPerCase')}
                </Text>
                <Text variant="caption" color={color.inkMuted}>
                  {sub
                    ? t('cases.list.creditsLeft', {
                        credits: formatCredits(sub.creditsBalanceCenti),
                      })
                    : t('cases.list.savePlan')}
                </Text>
              </View>
              <ChevronRight size={18} color={color.inkMuted} style={flipX()} />
            </Card>
          </View>
        }
        renderItem={({ item }) => (
          <CaseCard
            item={item}
            typeName={typeName(item.caseTypeCode)}
            now={now}
            onPress={() => nav.navigate('CaseDetail', { caseId: item.id })}
          />
        )}
        ListEmptyComponent={
          isLoading ? null : (
            <EmptyState
              icon={<ClipboardList size={28} color={color.primary} />}
              title={
                error
                  ? t('cases.list.loadError')
                  : filter === 'review'
                    ? t('cases.list.nothingToApprove')
                    : filter === 'done'
                      ? t('cases.list.noFinished')
                      : t('cases.list.noActive')
              }
              body={error ? t('cases.list.pullRetry') : t('cases.list.emptyBody')}
              action={
                !error ? (
                  <Button
                    label={t('cases.list.newOrder')}
                    onPress={() => nav.navigate('NewOrder')}
                    style={{ marginTop: spacing[3] }}
                  />
                ) : undefined
              }
            />
          )
        }
      />
    </View>
  );
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  const { t } = useI18n();
  return (
    <View
      style={[styles.stat, highlight && styles.statHot]}
      accessible
      accessibilityLabel={t('cases.list.statA11y', { label, value })}
    >
      <Text
        variant="h3"
        weight="700"
        color={highlight ? palette.lime400 : color.onDark}
        tabular
        style={{ fontSize: 22, lineHeight: 26 }}
      >
        {value}
      </Text>
      <Text variant="caption" color={color.onDarkMuted} numberOfLines={1} style={{ fontSize: 11 }}>
        {label}
      </Text>
    </View>
  );
}

const CALLOUT_ICON = { approve: Eye, pay: Wallet, info: AlertCircle } as const;

function Callout({ callout, onPress }: { callout: ActionCallout; onPress: () => void }) {
  const Icon = CALLOUT_ICON[callout.key];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.callout, { opacity: pressed ? 0.9 : 1 }]}
    >
      <View style={styles.calloutIcon}>
        <Icon size={18} color={palette.forest800} />
      </View>
      <Text variant="small" weight="700" style={{ flex: 1 }}>
        {callout.text}
      </Text>
      <ChevronRight size={18} color={palette.forest800} style={flipX()} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: spacing[2] },
  stat: {
    flex: 1,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[2],
    borderRadius: radius.card,
    backgroundColor: alpha(color.onDark, 0.08),
    borderWidth: 1,
    borderColor: alpha(color.onDark, 0.14),
  },
  statHot: { borderColor: alpha(palette.lime400, 0.6) },
  dash: { gap: 10, marginBottom: spacing[1] },
  planCard: { flexDirection: 'row', alignItems: 'center', gap: spacing[3], paddingVertical: 12 },
  callout: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    padding: 12,
    borderRadius: radius.cardLg,
    backgroundColor: color.accentSoft,
  },
  calloutIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: alpha(palette.lime400, 0.5),
    alignItems: 'center',
    justifyContent: 'center',
  },
  root: { flex: 1, backgroundColor: color.bg },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  filters: { flexDirection: 'row', gap: spacing[2], flexWrap: 'wrap' },
  list: {
    paddingHorizontal: spacing[4],
    paddingTop: spacing[1],
    paddingBottom: spacing[6],
    gap: 10,
  },
});
