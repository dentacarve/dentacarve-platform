import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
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
import * as Haptics from 'expo-haptics';
import { CircleCheck, CreditCard, Hourglass, Landmark, Sparkles, X } from 'lucide-react-native';
import type { PaymentDto } from '@dd/shared';
import { Button, Card, Chip, IconButton, Text } from '../../components/ui';
import {
  RazorpayWebCheckout,
  type RazorpayCheckoutOptions,
} from '../../components/payment/RazorpayWebCheckout';
import { StripeWebCheckout, type StripeExit } from '../../components/payment/StripeWebCheckout';
import { useQuery } from '@tanstack/react-query';
import { stripeCheckoutOf, type StripeCheckout } from '../../lib/checkoutLogic';
import { useCase, useInvalidateCase } from '../../hooks/queries';
import { api, isApiError } from '../../lib/api';
import { formatPrice, paySheetCopy } from '../../lib/format';
import { t as tr, useI18n } from '../../i18n';
import { openPayments, razorpayOptionsFor, settleCheckout, settleStripe } from '../../lib/payments';
import {
  payOptions,
  paymentPhase,
  providerPath,
  type CheckoutOutcome,
  type PayMethodKey,
} from '../../lib/paymentState';
import { useAuth } from '../../providers/AuthProvider';
import { color, HIT, palette, radius, spacing } from '../../theme';
import type { RootStackParamList } from '../../navigation/types';
import { trackPaymentStarted } from '../../lib/analytics';

function methodOptions(): {
  key: Exclude<PayMethodKey, 'credits'>;
  label: string;
  detail: string;
  Icon: typeof CreditCard;
}[] {
  return [
    {
      key: 'online',
      label: tr('payments.pay.onlineLabel'),
      detail: tr('payments.pay.onlineDetail'),
      Icon: CreditCard,
    },
    {
      key: 'bank',
      label: tr('payments.pay.bankLabel'),
      detail: tr('payments.pay.bankDetail'),
      Icon: Landmark,
    },
  ];
}

/**
 * Pay after approval. The API's router (payments.routing) decides the provider
 * for the online option: RAZORPAY (WebView checkout.js), STRIPE (hosted
 * Checkout in a WebView, Phase 4), or TEST locally — which may simulate one of
 * them ("Card (Stripe) — test mode") and confirms straight away. Bank transfer
 * always goes through the UTR flow. Heading and copy come from the shared
 * paySheetCopy, so the web pay page says the same thing.
 * Cases covered by plan credits never reach a payment.
 */
export function PaymentScreen() {
  const { params } = useRoute<RouteProp<RootStackParamList, 'Payment'>>();
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  // Android shows this modal full-screen on a light surface: dark status-bar
  // icons while focused (same pattern as PaymentStatusScreen). iOS keeps the
  // light icons over the dark screen behind the page sheet.
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return undefined;
      StatusBar.setBarStyle('dark-content', true);
      return () => StatusBar.setBarStyle('light-content', true);
    }, []),
  );
  const { state } = useAuth();
  const { data: c, isLoading } = useCase(params.caseId);
  const invalidate = useInvalidateCase();
  const [method, setMethod] = useState<Exclude<PayMethodKey, 'credits'>>('online');
  const [busy, setBusy] = useState(false);
  const [checkout, setCheckout] = useState<{
    payment: PaymentDto;
    options: RazorpayCheckoutOptions;
  } | null>(null);
  const [stripe, setStripe] = useState<{ payment: PaymentDto; checkout: StripeCheckout } | null>(
    null,
  );
  // Which provider the router picks for this currency (labels the "online" option).
  const route = useQuery({
    queryKey: ['payment-route', c?.currency],
    queryFn: () => api().payments.route(c!.currency!),
    enabled: !!c?.currency,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const opts = c ? payOptions(c) : null;
  const amount = formatPrice(c?.amountMinor ?? null, c?.currency ?? null);
  const copy = paySheetCopy({
    route: route.data,
    method,
    amount,
    coveredByCredits: opts?.coveredByCredits,
    paid: opts?.paid,
    verifying: opts?.verifying,
  });

  function toStatus(paymentId: string) {
    invalidate(params.caseId);
    nav.dispatch(
      StackActions.replace('PaymentStatus', {
        paymentId,
        caseId: params.caseId,
        subject: params.caseId,
      }),
    );
  }

  async function startBankTransfer() {
    // Reuse an open transfer for this case so the reference stays the same (the earlier app in-flight guard).
    // Server's open payment first (CaseDetail.openPayment / GET cases/:id/payment); device id as fallback.
    const server =
      c?.openPayment ??
      (await api()
        .cases.payment(params.caseId)
        .then((r) => r.openPayment)
        .catch(() => null));
    const local = openPayments.get(params.caseId);
    const open = server ? { paymentId: server.id, provider: server.provider } : local;
    if (open && providerPath(open.provider) === 'bank') {
      const p = await api()
        .payments.get(open.paymentId)
        .catch(() => null);
      if (p && paymentPhase(p.status) === 'awaiting') {
        nav.dispatch(
          StackActions.replace('BankTransfer', {
            paymentId: p.id,
            subject: params.caseId,
            caseId: params.caseId,
          }),
        );
        return;
      }
      if (p && paymentPhase(p.status) === 'verifying') return toStatus(p.id);
    }
    const p = await api().payments.create({ caseIds: [params.caseId], provider: 'BANK_TRANSFER' });
    openPayments.set(params.caseId, p);
    trackPaymentStarted(p, 'CASES');
    nav.dispatch(
      StackActions.replace('BankTransfer', {
        paymentId: p.id,
        subject: params.caseId,
        caseId: params.caseId,
      }),
    );
  }

  async function startOnline() {
    const p = await api().payments.create({ caseIds: [params.caseId] });
    openPayments.set(params.caseId, p);
    trackPaymentStarted(p, 'CASES');
    switch (providerPath(p.provider)) {
      case 'test': {
        await api().payments.confirm(p.id);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => undefined,
        );
        return toStatus(p.id);
      }
      case 'razorpay': {
        const options = razorpayOptionsFor(
          p,
          state.me,
          t('payments.pay.razorpayDescription', { ref: c?.reference ?? t('payments.pay.case') }),
        );
        if (!options) throw new Error(t('payments.pay.checkoutUnavailable'));
        setCheckout({ payment: p, options });
        return;
      }
      case 'stripe': {
        const sc = stripeCheckoutOf(p);
        if (!sc) throw new Error(t('payments.pay.cardUnavailable'));
        setStripe({ payment: p, checkout: sc });
        return;
      }
      case 'bank':
        // The API picked bank transfer (e.g. a currency the gateway can't charge).
        nav.dispatch(
          StackActions.replace('BankTransfer', {
            paymentId: p.id,
            subject: params.caseId,
            caseId: params.caseId,
          }),
        );
        return;
      default:
        throw new Error(t('payments.pay.unsupported', { provider: p.provider }));
    }
  }

  async function pay() {
    setBusy(true);
    try {
      if (method === 'bank') await startBankTransfer();
      else await startOnline();
    } catch (e) {
      Alert.alert(
        t('payments.pay.startFailed'),
        isApiError(e) || e instanceof Error ? e.message : t('payments.pay.tryAgain'),
      );
    } finally {
      setBusy(false);
    }
  }

  async function onCheckoutExit(outcome: CheckoutOutcome) {
    const current = checkout;
    setCheckout(null);
    if (!current) return;
    setBusy(true);
    try {
      const r = await settleCheckout(current.payment.id, outcome);
      if (r.action === 'paid' || r.action === 'pending') {
        if (r.action === 'paid')
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
            () => undefined,
          );
        toStatus(current.payment.id);
      } else if (r.action === 'failed') Alert.alert(t('payments.pay.failedTitle'), r.message);
    } finally {
      setBusy(false);
    }
  }

  async function onStripeExit(exit: StripeExit) {
    const current = stripe;
    setStripe(null);
    if (!current) return;
    setBusy(true);
    try {
      const r = await settleStripe(current.payment.id, exit);
      if (r === 'paid')
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
          () => undefined,
        );
      if (r !== 'cancelled') toStatus(current.payment.id);
    } finally {
      setBusy(false);
    }
  }

  const METHODS = methodOptions();
  const methods = METHODS.map((m) => {
    if (m.key !== 'online') return m;
    if (copy.online) return { ...m, label: copy.online.label, detail: copy.online.detail };
    // The router sends this currency to bank transfer: the online row starts that flow.
    return route.data
      ? { ...m, label: t('payments.pay.bankLabel'), detail: METHODS[1]!.detail, Icon: Landmark }
      : m;
  });

  return (
    <View
      style={[
        styles.root,
        {
          // iOS presents this as a page sheet below the status bar; Android's
          // modal is full-screen, so clear the status bar ourselves.
          paddingTop: Platform.OS === 'android' ? insets.top + spacing[5] : spacing[5],
          paddingBottom: insets.bottom + spacing[5],
        },
      ]}
    >
      <View style={styles.head}>
        <Text variant="h2" accessibilityRole="header" style={styles.headTitle}>
          {opts && !opts.coveredByCredits && !opts.paid && !opts.verifying && !opts.methods.length
            ? t('payments.pay.notReadyTitle')
            : copy.title}
        </Text>
        <IconButton
          icon={<X size={20} color={color.ink} />}
          label={t('common.actions.close')}
          onPress={() => nav.goBack()}
          onDark={false}
        />
      </View>

      {isLoading || !c || !opts ? (
        <ActivityIndicator color={color.primary} style={{ marginTop: spacing[8] }} />
      ) : opts.coveredByCredits ? (
        <View style={styles.center}>
          <Sparkles size={64} color={color.successIcon} strokeWidth={1.6} />
          <Text variant="h3" align="center">
            {t('payments.pay.coveredHeading')}
          </Text>
          <Text variant="small" color={color.inkMuted} align="center">
            {t('payments.pay.nothingToPay', { ref: c.reference })}{' '}
            {opts.paid ? t('payments.pay.filesUnlocked') : t('payments.pay.filesUnlockSoon')}
          </Text>
          <Button
            label={t('common.pay.viewFiles')}
            onPress={() => nav.navigate('CaseDetail', { caseId: params.caseId })}
            style={{ alignSelf: 'stretch', marginTop: spacing[4] }}
          />
        </View>
      ) : !opts.verifying && !opts.paid && !opts.methods.length ? (
        // Opened before approval (e.g. from a link): nothing to choose yet.
        <View style={styles.center}>
          <Hourglass size={64} color={color.inkMuted} strokeWidth={1.6} />
          <Text variant="small" color={color.inkMuted} align="center">
            {t('payments.pay.notReadyBody', { ref: c.reference })}
          </Text>
          <Button
            label={t('common.pay.backToCase')}
            onPress={() => nav.navigate('CaseDetail', { caseId: params.caseId })}
            style={{ alignSelf: 'stretch', marginTop: spacing[4] }}
          />
        </View>
      ) : opts.verifying || opts.paid ? (
        <View style={styles.center}>
          {opts.paid ? (
            <CircleCheck size={64} color={color.successIcon} strokeWidth={1.6} />
          ) : (
            <Hourglass size={64} color={color.warningIcon} strokeWidth={1.6} />
          )}
          <Text variant="h3" align="center">
            {opts.paid ? t('payments.pay.alreadyPaid') : t('common.pay.verifyingTransfer')}
          </Text>
          <Text variant="small" color={color.inkMuted} align="center">
            {opts.paid
              ? t('payments.pay.isPaid', { ref: c.reference })
              : t('payments.pay.verifyingBody')}
          </Text>
          <Button
            label={t('common.pay.backToCase')}
            onPress={() => nav.navigate('CaseDetail', { caseId: params.caseId })}
            style={{ alignSelf: 'stretch', marginTop: spacing[4] }}
          />
        </View>
      ) : (
        <>
          <Card dark style={{ gap: spacing[2] }}>
            <View style={styles.between}>
              <Text variant="small" color={color.onDarkMutedGradient}>
                {c.reference}
              </Text>
              {copy.testMode ? <Chip label={t('payments.testModeChip')} tone="rush" /> : null}
            </View>
            <Text variant="h1" color={color.onDark} tabular>
              {amount}
            </Text>
            <Text variant="small" color={color.onDarkMutedGradient}>
              {copy.note}
            </Text>
          </Card>
          <Text variant="label" color={color.inkMuted}>
            {t('payments.pay.payWith')}
          </Text>
          <View style={{ gap: spacing[2] }} accessibilityRole="radiogroup">
            {methods
              .filter((m) => opts.methods.includes(m.key))
              .map(({ key, label, detail, Icon }) => {
                const on = method === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setMethod(key)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${label}. ${detail}`}
                    style={[styles.method, on && styles.methodOn]}
                    testID={`method-${key}`}
                  >
                    <Icon size={20} color={on ? palette.forest700 : color.inkMuted} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="body" weight="600">
                        {label}
                      </Text>
                      <Text variant="caption" color={color.inkMuted} numberOfLines={2}>
                        {detail}
                      </Text>
                    </View>
                    <View style={[styles.radio, on && styles.radioOn]} />
                  </Pressable>
                );
              })}
          </View>
          <View style={{ marginTop: 'auto', gap: spacing[2] }}>
            <Button label={copy.button} onPress={pay} loading={busy} testID="pay" />
            <Text variant="caption" color={color.inkMuted} align="center">
              {copy.footnote}
            </Text>
          </View>
        </>
      )}
      <RazorpayWebCheckout
        visible={!!checkout}
        options={checkout?.options ?? null}
        onExit={onCheckoutExit}
      />
      <StripeWebCheckout checkout={stripe?.checkout ?? null} onExit={(e) => void onStripeExit(e)} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg, padding: spacing[5], gap: spacing[4] },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing[3],
  },
  // Long titles wrap instead of pushing the close button off the screen.
  headTitle: { flex: 1 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  method: {
    minHeight: HIT + 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surfaceRaised,
  },
  methodOn: { borderColor: color.focusBorder, borderWidth: 2, backgroundColor: color.accentSoft },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: color.border },
  radioOn: { borderColor: color.focusBorder, borderWidth: 6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing[3] },
});
