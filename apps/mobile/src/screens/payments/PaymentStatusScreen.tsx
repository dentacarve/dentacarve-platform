import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  ScrollView,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import {
  type RouteProp,
  StackActions,
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { CircleAlert, CircleCheck, Hourglass, Receipt, RotateCcw, X } from 'lucide-react-native';
import { Button, Card, Chip, IconButton, Text } from '../../components/ui';
import { FinalFilesCard, outputFiles } from '../../components/FinalFilesCard';
import { useCase, useInvalidateCase } from '../../hooks/queries';
import { api } from '../../lib/api';
import { formatDateTime, formatPrice } from '../../lib/format';
import { openPayments } from '../../lib/payments';
import { methodLabel } from '../../lib/checkoutLogic';
import { openPdf } from '../../lib/pdf';
import {
  filesUnlocked,
  isTerminalPhase,
  nextPollDelay,
  paymentPhase,
  providerPath,
} from '../../lib/paymentState';
import { color, palette, radius, spacing } from '../../theme';
import type { RootStackParamList } from '../../navigation/types';
import { tDynamic, useI18n } from '../../i18n';

/**
 * Payment status with polling (the earlier app DqrCheckout: poll while waiting, re-check
 * immediately on foreground, a verifying transfer is never "pay again").
 * Success → files unlocked → download / share right here.
 */
export function PaymentStatusScreen() {
  const { params } = useRoute<RouteProp<RootStackParamList, 'PaymentStatus'>>();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  // Light surface screen: dark status-bar text while focused, back to the app-wide
  // light-content (dark gradient headers) when another screen (e.g. PdfViewer) covers it.
  useFocusEffect(
    useCallback(() => {
      StatusBar.setBarStyle('dark-content', true);
      return () => StatusBar.setBarStyle('light-content', true);
    }, []),
  );
  const qc = useQueryClient();
  const invalidate = useInvalidateCase();
  const attempts = useRef(0);
  const [receiptBusy, setReceiptBusy] = useState(false);

  const payment = useQuery({
    queryKey: ['payment', params.paymentId],
    queryFn: async () => {
      attempts.current += 1;
      return api().payments.get(params.paymentId);
    },
    refetchInterval: (q) => {
      const phase = paymentPhase(q.state.data?.status);
      return isTerminalPhase(phase) ? false : nextPollDelay(attempts.current, phase);
    },
  });
  const phase = paymentPhase(payment.data?.status);
  const caseQ = useCase(params.caseId ?? '');
  const c = params.caseId ? caseQ.data : undefined;
  const unlocked = filesUnlocked(c?.status);

  // Foreground → check now (timers were paused in the background / bank app).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') {
        void payment.refetch();
        if (params.caseId) void caseQ.refetch();
      }
    });
    return () => sub.remove();
  }, [payment, caseQ, params.caseId]);

  // Paid: forget the open intent, refresh the case until files release.
  const celebrated = useRef(false);
  useEffect(() => {
    if (phase !== 'paid' || celebrated.current) return;
    celebrated.current = true;
    if (params.subject) openPayments.clear(params.subject);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    if (params.caseId) invalidate(params.caseId);
    void qc.invalidateQueries({ queryKey: ['subscription'] });
    void qc.invalidateQueries({ queryKey: ['credits'] });
    void qc.invalidateQueries({ queryKey: ['invoices'] });
  }, [phase, params.subject, params.caseId, invalidate, qc]);

  // The case moves PAID → FILES_RELEASED a moment after capture; poll it briskly until then.
  useEffect(() => {
    if (phase !== 'paid' || !params.caseId || unlocked) return;
    const id = setInterval(() => void caseQ.refetch(), 2_500);
    return () => clearInterval(id);
  }, [phase, params.caseId, unlocked, caseQ]);

  async function receipt() {
    setReceiptBusy(true);
    try {
      await openPdf(nav, {
        kind: 'receipt',
        id: params.paymentId,
        title: t('payments.status.receiptTitle'),
        fileName: `receipt-${params.paymentId.slice(-8)}.pdf`,
      });
    } catch (e) {
      Alert.alert(
        t('payments.status.receiptUnavailable'),
        e instanceof Error ? e.message : t('payments.pay.tryAgain'),
      );
    } finally {
      setReceiptBusy(false);
    }
  }

  const p = payment.data;
  const amount = p ? formatPrice(p.amountMinor, p.currency) : '';
  const ref = (p?.clientPayload as { reference?: string } | undefined)?.reference;
  const outputs = c ? outputFiles(c) : [];

  const view = (() => {
    if (!p)
      return {
        Icon: Hourglass,
        tint: color.inkMuted,
        title: t('payments.status.checking'),
        body: '',
      };
    switch (phase) {
      case 'paid':
        return {
          Icon: CircleCheck,
          tint: color.successIcon,
          title: t('payments.status.receivedTitle'),
          body: params.caseId
            ? unlocked
              ? t('payments.status.filesUnlockedBody')
              : t('payments.status.unlocking')
            : t('payments.status.receivedBody', { amount }),
        };
      case 'verifying':
        return {
          Icon: Hourglass,
          tint: color.warningIcon,
          title: t('common.pay.verifyingTransfer'),
          body: t('payments.status.verifyingBody'),
        };
      case 'failed':
        return {
          Icon: CircleAlert,
          tint: color.danger,
          title: t('payments.status.failedTitle'),
          body: t('payments.status.failedBody'),
        };
      case 'refunded':
        return {
          Icon: RotateCcw,
          tint: color.inkMuted,
          title: t('payments.status.refundedTitle'),
          body: t('payments.status.refundedBody'),
        };
      default:
        return {
          Icon: Hourglass,
          tint: color.warningIcon,
          title: t('payments.status.waitingTitle'),
          body:
            providerPath(p.provider) === 'bank'
              ? t('payments.status.waitingBank')
              : t('payments.status.waitingProvider'),
        };
    }
  })();

  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing[2] }]}>
      <View style={styles.head}>
        <Text variant="h2" accessibilityRole="header">
          {t('payments.pay.title')}
        </Text>
        <IconButton
          icon={<X size={20} color={color.ink} />}
          label={t('common.actions.close')}
          onPress={() => nav.goBack()}
          onDark={false}
        />
      </View>
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + spacing[8] }]}
      >
        <View style={styles.hero} accessibilityLiveRegion="polite">
          <view.Icon size={72} color={view.tint} strokeWidth={1.5} />
          <Text variant="h2" align="center">
            {view.title}
          </Text>
          {view.body ? (
            <Text variant="body" color={color.inkMuted} align="center">
              {view.body}
            </Text>
          ) : null}
          {phase === 'awaiting' ||
          phase === 'verifying' ||
          (phase === 'paid' && params.caseId && !unlocked) ? (
            <ActivityIndicator color={color.primary} />
          ) : null}
        </View>

        {p ? (
          <Card style={{ gap: spacing[2] }}>
            <Row label={t('payments.status.amount')} value={amount} />
            {c ? <Row label={t('payments.status.case')} value={c.reference} /> : null}
            <Row label={t('payments.status.method')} value={methodLabel(p)} />
            {ref ? <Row label={t('payments.status.reference')} value={ref} /> : null}
            <Row label={t('payments.status.started')} value={formatDateTime(p.createdAt)} />
            {p.confirmedAt ? (
              <Row label={t('payments.status.confirmed')} value={formatDateTime(p.confirmedAt)} />
            ) : null}
            <View style={styles.statusRow}>
              <Text variant="small" color={color.inkMuted}>
                {t('payments.status.status')}
              </Text>
              <Chip
                label={
                  tDynamic(`payments.paymentStatus.${p.status}`) ??
                  p.status.charAt(0) + p.status.slice(1).toLowerCase()
                }
                tone={
                  phase === 'paid'
                    ? 'success'
                    : phase === 'failed'
                      ? 'danger'
                      : phase === 'verifying'
                        ? 'warning'
                        : 'neutral'
                }
              />
            </View>
          </Card>
        ) : null}

        {phase === 'paid' && unlocked && outputs.length ? (
          <FinalFilesCard files={outputs} title={t('payments.status.filesUnlockedTitle')} />
        ) : null}

        {phase === 'paid' ? (
          <Button
            label={t('payments.status.receiptButton')}
            variant="ghost"
            size="md"
            icon={<Receipt size={18} color={color.primary} />}
            loading={receiptBusy}
            onPress={receipt}
          />
        ) : null}
        {phase === 'awaiting' && p && providerPath(p.provider) === 'bank' ? (
          <Button
            label={t('payments.status.enterReference')}
            onPress={() =>
              nav.dispatch(
                StackActions.replace('BankTransfer', {
                  paymentId: p.id,
                  subject: params.subject ?? params.caseId ?? p.id,
                  caseId: params.caseId,
                }),
              )
            }
          />
        ) : null}
        {phase === 'failed' && params.caseId ? (
          <Button
            label={t('common.actions.retry')}
            onPress={() =>
              nav.dispatch(StackActions.replace('Payment', { caseId: params.caseId! }))
            }
          />
        ) : null}
        <Button
          label={
            phase === 'paid' && params.caseId
              ? t('common.pay.backToCase')
              : t('common.actions.done')
          }
          variant={phase === 'paid' || phase === 'verifying' ? 'secondary' : 'ghost'}
          onPress={() => nav.goBack()}
        />
      </ScrollView>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statusRow}>
      <Text variant="small" color={color.inkMuted}>
        {label}
      </Text>
      <Text
        variant="small"
        weight="600"
        tabular
        selectable
        numberOfLines={1}
        style={{ flexShrink: 1 }}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing[5],
  },
  body: { padding: spacing[5], gap: spacing[4] },
  hero: {
    alignItems: 'center',
    gap: spacing[3],
    paddingVertical: spacing[4],
    paddingHorizontal: spacing[2],
    borderRadius: radius.cardLg,
    backgroundColor: palette.card,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing[3],
    minHeight: 28,
  },
});
