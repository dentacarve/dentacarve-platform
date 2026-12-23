import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { FileText } from 'lucide-react-native';
import { recentMonths, statementMonthLabel } from '@dd/shared';
import { Button, Card, FilterPill, Text } from '../../components/ui';
import { DetailHeader } from '../../components/DetailHeader';
import { usePullRefresh } from '../../hooks/usePullRefresh';
import { api, isApiError } from '../../lib/api';
import { formatPrice } from '../../lib/format';
import { formatCredits } from '../../lib/paymentState';
import { openPdf } from '../../lib/pdf';
import { color, spacing } from '../../theme';
import { formatDateIntl, getLocale, useI18n } from '../../i18n';

const MONTHS = recentMonths(12);

/** "Dec 2026" in English (shared helper), the locale's short month + year otherwise. */
function monthLabel(m: string): string {
  if (getLocale() === 'en') return statementMonthLabel(m);
  return formatDateIntl(new Date(`${m}-01T00:00:00Z`), {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Account → Monthly statements: cases, spend and credits for one UTC month, with the branded PDF. */
export function StatementsScreen() {
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const [month, setMonth] = useState(MONTHS[0]!);
  const [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ['statement', month],
    queryFn: () => api().statements.monthly(month),
  });
  const pull = usePullRefresh(q.refetch);
  const st = q.data;

  async function pdf() {
    setBusy(true);
    try {
      const title = t('account.statements.pdfTitle', { month: monthLabel(month) });
      await openPdf(nav, {
        kind: 'statement',
        id: month,
        title,
        fileName: `dentacarve-statement-${month}`,
      });
    } catch (e) {
      Alert.alert(
        t('account.invoices.pdfUnavailable'),
        isApiError(e) || e instanceof Error ? e.message : t('payments.pay.tryAgain'),
      );
    } finally {
      setBusy(false);
    }
  }

  const c = st?.credits;
  return (
    <View style={styles.root}>
      <DetailHeader
        title={t('account.statements.title')}
        subtitle={t('account.statements.subtitle')}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.months}
        style={{ flexGrow: 0 }}
        accessibilityRole="tablist"
      >
        {MONTHS.map((m) => (
          <FilterPill
            key={m}
            label={monthLabel(m)}
            selected={m === month}
            onPress={() => setMonth(m)}
            onDark={false}
          />
        ))}
      </ScrollView>
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + spacing[8] }]}
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={color.primary}
          />
        }
      >
        {q.isLoading ? (
          <ActivityIndicator color={color.primary} style={{ marginTop: spacing[6] }} />
        ) : q.isError ? (
          <Card>
            <Text variant="body">
              {isApiError(q.error) ? q.error.message : t('account.statements.loadFailed')}
            </Text>
          </Card>
        ) : st && c ? (
          <>
            <View style={styles.kpis}>
              <Kpi
                label={t('account.statements.casesSent')}
                value={String(st.summary.casesSubmitted)}
                hint={t('account.statements.delivered', { count: st.summary.casesCompleted })}
              />
              <Kpi
                label={t('account.statements.paid')}
                value={
                  st.spend.length
                    ? st.spend.map((s) => formatPrice(s.netMinor, s.currency)).join('\n')
                    : '—'
                }
              />
              <Kpi label={t('account.statements.creditsUsed')} value={formatCredits(c.usedCenti)} />
              <Kpi
                label={t('account.statements.creditBalance')}
                value={formatCredits(c.closingCenti)}
                hint={t('account.statements.endOfMonth')}
              />
            </View>

            <Card style={{ gap: spacing[2] }}>
              <Text variant="h3">{t('account.statements.cases')}</Text>
              {st.cases.length === 0 ? (
                <Text variant="small" color={color.inkMuted}>
                  {t('account.statements.noCases')}
                </Text>
              ) : (
                st.cases.map((x) => (
                  <View
                    key={x.id}
                    style={styles.line}
                    accessible
                    accessibilityLabel={`${x.reference}, ${x.caseType}, ${formatPrice(x.amountMinor, x.currency)}`}
                  >
                    <View style={{ flex: 1 }}>
                      <Text variant="small" weight="700">
                        {x.reference}
                      </Text>
                      <Text variant="caption" color={color.inkMuted}>
                        {x.caseType} · {x.tier}
                      </Text>
                    </View>
                    <Text variant="small" tabular>
                      {x.creditsCenti
                        ? t('account.statements.creditsShort', {
                            credits: formatCredits(x.creditsCenti),
                          })
                        : formatPrice(x.amountMinor, x.currency)}
                    </Text>
                  </View>
                ))
              )}
            </Card>

            <Card style={{ gap: spacing[2] }}>
              <Text variant="h3">{t('account.statements.credits')}</Text>
              {(
                [
                  [t('account.statements.opening'), c.openingCenti],
                  [t('account.statements.granted'), c.grantedCenti],
                  [t('account.statements.usedOnCases'), -c.usedCenti],
                  [t('account.statements.refunded'), c.refundedCenti],
                  [t('account.statements.expired'), -c.expiredCenti],
                  [t('account.statements.adjustments'), c.adjustedCenti],
                  [t('account.statements.closing'), c.closingCenti],
                ] as const
              ).map(([label, v]) => (
                <View key={label} style={styles.line}>
                  <Text variant="small">{label}</Text>
                  <Text variant="small" tabular weight="600">
                    {formatCredits(v)}
                  </Text>
                </View>
              ))}
            </Card>

            {st.outstanding.length ? (
              <Card>
                <Text variant="small">
                  {t('account.statements.outstanding')}{' '}
                  {st.outstanding.map((o) => formatPrice(o.amountMinor, o.currency)).join(' · ')}
                </Text>
              </Card>
            ) : null}

            <Button
              label={t('account.statements.downloadPdf')}
              icon={<FileText size={18} color={color.onAccent} />}
              loading={busy}
              onPress={pdf}
              testID="statement-pdf"
            />
            <Text variant="caption" color={color.inkMuted} align="center">
              {t('account.statements.footnote')}
            </Text>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card style={styles.kpi}>
      <Text variant="caption" color={color.inkMuted}>
        {label}
      </Text>
      <Text variant="h3" tabular>
        {value}
      </Text>
      {hint ? (
        <Text variant="caption" color={color.inkMuted}>
          {hint}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  months: { paddingHorizontal: spacing[4], paddingVertical: spacing[3], gap: spacing[2] },
  body: { paddingHorizontal: spacing[4], gap: spacing[3] },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] },
  kpi: { flexBasis: '47%', flexGrow: 1, gap: 2 },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing[3],
    paddingVertical: 4,
  },
});
