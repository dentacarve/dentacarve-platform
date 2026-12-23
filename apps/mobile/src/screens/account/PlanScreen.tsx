import { useEffect, useRef, useState } from 'react';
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
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Coins,
  FileText,
  Gift,
  Percent,
  Sparkles,
} from 'lucide-react-native';
import {
  isMembershipPlan,
  planPeriodMonths,
  type CreditLedgerEntryDto,
  type PaymentDto,
  type PlanDto,
} from '@dd/shared';
import { Button, Card, Chip, Text } from '../../components/ui';
import { DetailHeader } from '../../components/DetailHeader';
import {
  RazorpayWebCheckout,
  type RazorpayCheckoutOptions,
} from '../../components/payment/RazorpayWebCheckout';
import { StripeWebCheckout, type StripeExit } from '../../components/payment/StripeWebCheckout';
import { useQuery } from '@tanstack/react-query';
import { stripeCheckoutOf, type StripeCheckout } from '../../lib/checkoutLogic';
import {
  useCredits,
  useInvalidateBilling,
  useOrgs,
  usePlans,
  useSubscription,
} from '../../hooks/queries';
import { usePullRefresh } from '../../hooks/usePullRefresh';
import { api, isApiError } from '../../lib/api';
import { formatDate as formatDateL, formatDateTime, formatPrice } from '../../lib/format';
import { openPayments, razorpayOptionsFor, settleCheckout, settleStripe } from '../../lib/payments';
import {
  formatCredits,
  planChangeKind,
  providerPath,
  type CheckoutOutcome,
} from '../../lib/paymentState';
import { useAuth } from '../../providers/AuthProvider';
import { color, palette, radius, spacing } from '../../theme';
import { track, trackPaymentStarted } from '../../lib/analytics';
import { t as tr, tDynamic, useI18n } from '../../i18n';

function ledgerLabel(type: CreditLedgerEntryDto['type']): string {
  return tDynamic(`account.plan.ledger.${type}`) ?? type;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return formatDateL(iso);
}

/** "1 month" / "6 months" (membership length). */
function planPeriodLabel(period: string): string {
  const m = planPeriodMonths(period);
  return m === 1
    ? tr('account.plan.period.oneMonth')
    : tr('account.plan.period.months', { count: m });
}

/** Price suffix: "month" / "6 months" / "year". */
function planPeriodPer(period: string): string {
  const m = planPeriodMonths(period);
  return m === 12
    ? tr('account.plan.period.year')
    : m === 1
      ? tr('account.plan.period.month')
      : tr('account.plan.period.months', { count: m });
}

function statusText(status: string): string {
  return (
    tDynamic(`account.plan.subStatus.${status}`) ?? status.charAt(0) + status.slice(1).toLowerCase()
  );
}

/** Account → Plan & credits: current plan, balance + ledger, change / upgrade, cancel. */
export function PlanScreen() {
  const nav = useNavigation();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const { state } = useAuth();
  const sub = useSubscription();
  const plans = usePlans();
  const credits = useCredits();
  const { data: orgs } = useOrgs();
  const invalidate = useInvalidateBilling();
  const pull = usePullRefresh(async () => {
    await Promise.all([sub.refetch(), plans.refetch(), credits.refetch()]);
  });
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [checkout, setCheckout] = useState<{
    payment: PaymentDto;
    options: RazorpayCheckoutOptions;
    subject: string;
  } | null>(null);
  const [stripe, setStripe] = useState<{
    payment: PaymentDto;
    checkout: StripeCheckout;
    subject: string;
  } | null>(null);
  const [buyingPack, setBuyingPack] = useState<string | null>(null);

  const s = sub.data ?? null;
  const currency = s?.currency ?? orgs?.[0]?.billingCurrency ?? 'INR';
  const priceOf = (p: PlanDto) =>
    p.prices[currency] ?? (p.currency === currency ? p.priceMinor : null);
  const currentPrice = s ? s.priceMinor : null;
  // Once loaded, an empty balance is 0 (a pay-per-case clinic), not unknown.
  const balance =
    credits.data?.balanceCenti ?? s?.creditsBalanceCenti ?? (credits.isSuccess ? 0 : null);
  // Phase 4: credit packs (credits.topUpPacks), paid through the same provider router.
  const topUps = useQuery({
    queryKey: ['credit-topups', currency],
    queryFn: () => api().billing.topUpOptions(currency),
    retry: false,
  });

  // Funnel: plans seen once per visit (currency code only).
  const pricingSeen = useRef(false);
  useEffect(() => {
    if (pricingSeen.current || !plans.isSuccess) return;
    pricingSeen.current = true;
    track('pricing_view', { placement: 'app_plan_screen', currency });
  }, [plans.isSuccess, currency]);

  /** Subscription / upgrade payments go through the same provider paths as cases. */
  async function runPayment(p: PaymentDto, subject: string) {
    openPayments.set(subject, p);
    trackPaymentStarted(p, subject.startsWith('topup:') ? 'CREDITS_TOPUP' : 'SUBSCRIPTION');
    switch (providerPath(p.provider)) {
      case 'test':
        await api().payments.confirm(p.id);
        invalidate();
        nav.navigate('PaymentStatus', { paymentId: p.id, subject });
        return;
      case 'razorpay': {
        const options = razorpayOptionsFor(p, state.me, t('account.plan.razorpayDescription'));
        if (!options) throw new Error(t('account.plan.checkoutUnavailable'));
        setCheckout({ payment: p, options, subject });
        return;
      }
      case 'stripe': {
        const sc = stripeCheckoutOf(p);
        if (!sc) throw new Error(t('account.plan.cardUnavailable'));
        setStripe({ payment: p, checkout: sc, subject });
        return;
      }
      case 'bank':
        nav.navigate('BankTransfer', { paymentId: p.id, subject });
        return;
      default:
        throw new Error(t('payments.pay.unsupported', { provider: p.provider }));
    }
  }

  async function onCheckoutExit(outcome: CheckoutOutcome) {
    const cur = checkout;
    setCheckout(null);
    if (!cur) return;
    const r = await settleCheckout(cur.payment.id, outcome);
    if (r.action === 'paid' || r.action === 'pending')
      nav.navigate('PaymentStatus', { paymentId: cur.payment.id, subject: cur.subject });
    else if (r.action === 'failed') Alert.alert(t('payments.pay.failedTitle'), r.message);
    invalidate();
  }

  async function onStripeExit(exit: StripeExit) {
    const cur = stripe;
    setStripe(null);
    if (!cur) return;
    const r = await settleStripe(cur.payment.id, exit);
    if (r !== 'cancelled')
      nav.navigate('PaymentStatus', { paymentId: cur.payment.id, subject: cur.subject });
    invalidate();
  }

  async function buyPack(code: string) {
    setBuyingPack(code);
    try {
      const p = await api().billing.topUp({ packCode: code, currency });
      await runPayment(p, `topup:${code}`);
    } catch (e) {
      Alert.alert(
        t('account.plan.purchaseFailed'),
        isApiError(e) || e instanceof Error ? e.message : t('payments.pay.tryAgain'),
      );
    } finally {
      setBuyingPack(null);
    }
  }

  async function choose(plan: PlanDto) {
    setBusyPlan(plan.code);
    try {
      const subject = `plan:${plan.code}`;
      if (!s || s.status === 'CANCELLED' || s.status === 'EXPIRED') {
        const created = await api().billing.subscribe({ planCode: plan.code, currency });
        invalidate();
        if (created.pendingPayment) await runPayment(created.pendingPayment, subject);
        else
          Alert.alert(t('account.plan.subscribed'), t('account.plan.youreOn', { plan: plan.name }));
        return;
      }
      const r = await api().billing.changePlan({ planCode: plan.code });
      invalidate();
      if (r.subscription.pendingPayment && r.chargeMinor > 0) {
        await runPayment(r.subscription.pendingPayment, subject);
        return;
      }
      const msg =
        r.effective === 'NOW'
          ? `${t('account.plan.onNow', { plan: plan.name })}${r.creditsGrantedCenti ? ` ${t('account.plan.creditsAdded', { credits: formatCredits(r.creditsGrantedCenti) })}` : ''}`
          : t('account.plan.startsOn', {
              plan: plan.name,
              date: formatDate(r.subscription.currentPeriodEnd),
              current: s.plan.name,
            });
      Alert.alert(
        r.kind === 'UPGRADE'
          ? t('account.plan.upgraded')
          : r.kind === 'DOWNGRADE'
            ? t('account.plan.changeScheduled')
            : t('account.plan.updated'),
        msg,
      );
    } catch (e) {
      Alert.alert(
        t('account.plan.changeFailed'),
        isApiError(e) || e instanceof Error ? e.message : t('payments.pay.tryAgain'),
      );
    } finally {
      setBusyPlan(null);
    }
  }

  function confirmChoose(plan: PlanDto) {
    const price = priceOf(plan);
    const kind = planChangeKind(currentPrice, price ?? plan.priceMinor);
    const verb =
      kind === 'UPGRADE'
        ? t('account.plan.verbUpgrade')
        : kind === 'DOWNGRADE'
          ? t('account.plan.verbSwitch')
          : t('account.plan.verbSubscribe');
    const title =
      kind === 'UPGRADE'
        ? t('account.plan.confirmUpgrade', { plan: plan.name })
        : kind === 'DOWNGRADE'
          ? t('account.plan.confirmSwitch', { plan: plan.name })
          : t('account.plan.confirmSubscribe', { plan: plan.name });
    // Switching between 1 / 6 / 12-month plans always takes effect at renewal.
    const atRenewal = kind === 'DOWNGRADE' || (!!s && s.plan.period !== plan.period);
    const what = isMembershipPlan(plan)
      ? t('account.plan.offEveryCaseFor', {
          pct: (plan.perCaseDiscountBps ?? 0) / 100,
          period: planPeriodLabel(plan.period),
        })
      : t('account.plan.creditsCount', { credits: formatCredits(plan.includedCreditsCenti) });
    const priceText =
      price != null ? formatPrice(price, currency) : formatPrice(plan.priceMinor, plan.currency);
    Alert.alert(
      title,
      `${t('account.plan.pricePer', { price: priceText, period: planPeriodPer(plan.period) })} · ${what}.${
        kind === 'NEW'
          ? ''
          : atRenewal
            ? ` ${t('account.plan.atRenewal')}`
            : kind === 'UPGRADE'
              ? ` ${t('account.plan.prorated')}`
              : ''
      }`,
      [
        { text: t('common.actions.notNow'), style: 'cancel' },
        { text: verb, onPress: () => void choose(plan) },
      ],
    );
  }

  function confirmCancel() {
    if (!s) return;
    Alert.alert(
      t('account.plan.cancelTitle'),
      t('account.plan.cancelBody', { plan: s.plan.name, date: formatDate(s.currentPeriodEnd) }),
      [
        { text: t('account.plan.keepPlan'), style: 'cancel' },
        {
          text: t('account.plan.cancelPlan'),
          style: 'destructive',
          onPress: async () => {
            setCancelling(true);
            try {
              await api().billing.cancel({ reason: 'Cancelled in the mobile app' });
              invalidate();
            } catch (e) {
              Alert.alert(
                t('account.delete.cancelFailed'),
                isApiError(e) ? e.message : t('payments.pay.tryAgain'),
              );
            } finally {
              setCancelling(false);
            }
          },
        },
      ],
    );
  }

  const loading = sub.isLoading || plans.isLoading;
  const visiblePlans = (plans.data ?? [])
    .filter((p) => p.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const memberships = visiblePlans.filter(isMembershipPlan);
  const creditPlans = visiblePlans.filter((p) => !isMembershipPlan(p));

  return (
    <View style={styles.root}>
      <DetailHeader
        title={t('account.plan.title')}
        subtitle={
          s
            ? `${s.plan.name} · ${statusText(s.status).toLowerCase()}`
            : t('account.plan.subtitleNoPlan')
        }
      />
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
        {loading ? (
          <ActivityIndicator color={color.primary} style={{ marginTop: spacing[6] }} />
        ) : null}

        <Card dark style={{ gap: spacing[3] }}>
          <View style={styles.between}>
            <Text variant="small" color={color.onDarkMutedGradient}>
              {t('account.plan.balance')}
            </Text>
            {s ? (
              <Chip
                label={
                  s.cancelAtPeriodEnd ? t('account.plan.endsAtPeriodEnd') : statusText(s.status)
                }
                tone={s.cancelAtPeriodEnd ? 'warning' : s.status === 'ACTIVE' ? 'rush' : 'neutral'}
              />
            ) : null}
          </View>
          <View style={styles.balance}>
            <Coins size={28} color={palette.lime400} />
            <Text variant="h1" color={color.onDark} tabular>
              {formatCredits(balance)}
            </Text>
            <Text variant="body" color={color.onDarkMutedGradient}>
              {t('account.plan.creditsWord')}
            </Text>
          </View>
          {credits.data?.expiringCenti && credits.data.nextExpiryAt ? (
            <Text variant="small" color={color.onDarkMutedGradient}>
              {t('account.plan.expireOn', {
                credits: formatCredits(credits.data.expiringCenti),
                date: formatDate(credits.data.nextExpiryAt),
              })}
            </Text>
          ) : null}
          {s ? (
            <View style={styles.planLine}>
              <View style={{ flex: 1 }}>
                <Text variant="body" weight="700" color={color.onDark}>
                  {s.plan.name}
                </Text>
                <Text variant="caption" color={color.onDarkMutedGradient}>
                  {formatPrice(s.priceMinor, s.currency)} / {planPeriodPer(s.plan.period)} ·{' '}
                  {s.cancelAtPeriodEnd
                    ? t('account.plan.endsOn', { date: formatDate(s.currentPeriodEnd) })
                    : t('account.plan.renewsOn', { date: formatDate(s.currentPeriodEnd) })}
                </Text>
                {s.pendingPlanCode ? (
                  <Text variant="caption" color={palette.lime300}>
                    {t('account.plan.switchingTo', {
                      plan:
                        visiblePlans.find((p) => p.code === s.pendingPlanCode)?.name ??
                        s.pendingPlanCode,
                      date: formatDate(s.currentPeriodEnd),
                    })}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : (
            <Text variant="small" color={color.onDarkMutedGradient}>
              {t('account.plan.noPlan')}
            </Text>
          )}
          {s?.pendingPayment ? (
            <Button
              label={t('account.plan.completePayment', {
                amount: formatPrice(s.pendingPayment.amountMinor, s.pendingPayment.currency),
              })}
              size="md"
              onPress={() =>
                void runPayment(s.pendingPayment!, `plan:${s.plan.code}`).catch((e: unknown) =>
                  Alert.alert(
                    t('payments.pay.title'),
                    e instanceof Error ? e.message : t('common.actions.retry'),
                  ),
                )
              }
            />
          ) : null}
        </Card>

        {memberships.length ? (
          <>
            <Text variant="label" color={color.inkMuted} style={styles.label}>
              {t('account.plan.memberships')}
            </Text>
            {memberships.map((p) => {
              const current = s?.plan.code === p.code && s.status !== 'CANCELLED';
              const price = priceOf(p);
              return (
                <Card
                  key={p.code}
                  style={StyleSheet.flatten([styles.plan, current ? styles.planOn : null])}
                >
                  <View style={styles.between}>
                    <Text variant="h3">{p.name}</Text>
                    {current ? (
                      <Chip label={t('account.plan.current')} tone="success" />
                    ) : (
                      <Chip label={planPeriodLabel(p.period)} tone="neutral" />
                    )}
                  </View>
                  <View style={styles.memberHead}>
                    <Percent size={20} color={color.success} />
                    <Text variant="h2" color={color.success}>
                      {t('account.plan.offEveryCase', { pct: (p.perCaseDiscountBps ?? 0) / 100 })}
                    </Text>
                  </View>
                  <Text variant="body" tabular>
                    {price != null
                      ? formatPrice(price, currency)
                      : formatPrice(p.priceMinor, p.currency)}
                    <Text variant="small" color={color.inkMuted}>
                      {` ${t('account.plan.forPeriod', { period: planPeriodLabel(p.period) })}`}
                    </Text>
                  </Text>
                  {p.perks.map((x) => (
                    <Perk key={x} text={x} />
                  ))}
                  {current ? null : (
                    <Button
                      label={t('account.plan.becomeMember', { period: planPeriodLabel(p.period) })}
                      variant="primary"
                      size="md"
                      loading={busyPlan === p.code}
                      disabled={!!busyPlan}
                      onPress={() => confirmChoose(p)}
                      style={{ marginTop: spacing[2] }}
                    />
                  )}
                </Card>
              );
            })}
          </>
        ) : null}

        {creditPlans.length ? (
          <Text variant="label" color={color.inkMuted} style={styles.label}>
            {t('account.plan.creditPlans')}
          </Text>
        ) : null}
        {creditPlans.map((p) => {
          const current = s?.plan.code === p.code && s.status !== 'CANCELLED';
          const price = priceOf(p);
          const kind = planChangeKind(current ? null : currentPrice, price ?? p.priceMinor);
          return (
            <Card
              key={p.code}
              style={StyleSheet.flatten([styles.plan, current ? styles.planOn : null])}
            >
              <View style={styles.between}>
                <Text variant="h3">{p.name}</Text>
                {current ? (
                  <Chip label={t('account.plan.current')} tone="success" />
                ) : p.code === 'CLINIC_PRO' ? (
                  <Chip label={t('account.plan.popular')} tone="rush" />
                ) : null}
              </View>
              <Text variant="h2" tabular>
                {price != null
                  ? formatPrice(price, currency)
                  : formatPrice(p.priceMinor, p.currency)}
                <Text variant="small" color={color.inkMuted}>
                  {` / ${planPeriodPer(p.period)}`}
                </Text>
              </Text>
              <Perk
                text={t('account.plan.perkCredits', {
                  credits: formatCredits(p.includedCreditsCenti),
                  period: planPeriodPer(p.period),
                })}
              />
              {p.perCaseDiscountBps ? (
                <Perk text={t('account.plan.perkDiscount', { pct: p.perCaseDiscountBps / 100 })} />
              ) : null}
              {p.rolloverPeriods ? (
                <Perk
                  text={
                    p.rolloverPeriods === 1
                      ? t('account.plan.perkRolloverOne')
                      : t('account.plan.perkRollover', { count: p.rolloverPeriods })
                  }
                />
              ) : null}
              {p.perks.map((x) => (
                <Perk key={x} text={x} />
              ))}
              {current ? null : (
                <Button
                  label={
                    kind === 'UPGRADE'
                      ? t('account.plan.upgradeTo', { plan: p.name })
                      : kind === 'DOWNGRADE'
                        ? t('account.plan.switchTo', { plan: p.name })
                        : t('account.plan.choose', { plan: p.name })
                  }
                  variant={kind === 'UPGRADE' || kind === 'NEW' ? 'primary' : 'ghost'}
                  size="md"
                  loading={busyPlan === p.code}
                  disabled={!!busyPlan}
                  onPress={() => confirmChoose(p)}
                  style={{ marginTop: spacing[2] }}
                />
              )}
            </Card>
          );
        })}

        {topUps.data?.enabled && topUps.data.packs.length ? (
          <>
            <Text variant="label" color={color.inkMuted} style={styles.label}>
              {t('account.plan.buyCredits')}
            </Text>
            <Card style={{ gap: spacing[1], paddingVertical: spacing[2] }}>
              {topUps.data.packs.map((pk) => (
                <View key={pk.code} style={styles.ledger}>
                  <View style={[styles.ledgerIcon, { backgroundColor: color.accentSoft }]}>
                    <Coins size={16} color={color.primary} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="small" weight="600">
                      {pk.name}
                    </Text>
                    <Text variant="caption" color={color.inkMuted}>
                      {formatPrice(pk.priceMinor, pk.currency)} ·{' '}
                      {t('account.plan.perCredit', {
                        price: formatPrice(
                          Math.round(pk.priceMinor / (pk.creditsCenti / 100)),
                          pk.currency,
                        ),
                      })}
                    </Text>
                  </View>
                  <Button
                    label={t('account.plan.buy')}
                    size="md"
                    variant="secondary"
                    loading={buyingPack === pk.code}
                    disabled={!!buyingPack}
                    onPress={() =>
                      Alert.alert(
                        t('account.plan.buyConfirmTitle', { name: pk.name }),
                        t('account.plan.buyConfirmBody', {
                          price: formatPrice(pk.priceMinor, pk.currency),
                          credits: formatCredits(pk.creditsCenti),
                        }),
                        [
                          { text: t('common.actions.cancel'), style: 'cancel' },
                          {
                            text: t('account.plan.buyConfirmOk'),
                            onPress: () => void buyPack(pk.code),
                          },
                        ],
                      )
                    }
                    testID={`buy-${pk.code}`}
                  />
                </View>
              ))}
            </Card>
          </>
        ) : null}

        <Text variant="label" color={color.inkMuted} style={styles.label}>
          {t('account.plan.history')}
        </Text>
        <Card style={{ paddingVertical: spacing[1] }}>
          {(credits.data?.entries ?? []).length === 0 ? (
            <Text variant="small" color={color.inkMuted} style={{ paddingVertical: spacing[3] }}>
              {credits.isLoading ? t('common.state.loading') : t('account.plan.noActivity')}
            </Text>
          ) : null}
          {(credits.data?.entries ?? []).map((e) => {
            const plus = e.amountCenti > 0;
            const Icon = e.isBonus ? Gift : plus ? ArrowUpRight : ArrowDownRight;
            return (
              <View
                key={e.id}
                style={styles.ledger}
                accessible
                accessibilityLabel={t('account.plan.ledgerA11y', {
                  label: ledgerLabel(e.type),
                  credits: formatCredits(e.amountCenti),
                })}
              >
                <View
                  style={[
                    styles.ledgerIcon,
                    { backgroundColor: plus ? color.successBg : color.ground },
                  ]}
                >
                  <Icon size={16} color={plus ? color.success : color.inkMuted} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="small" weight="600" numberOfLines={1}>
                    {e.caseReference
                      ? `${ledgerLabel(e.type)} · ${e.caseReference}`
                      : (e.reason ?? ledgerLabel(e.type))}
                  </Text>
                  <Text variant="caption" color={color.inkMuted}>
                    {formatDateTime(e.createdAt)}
                    {e.expiresAt
                      ? ` · ${t('account.plan.expires', { date: formatDate(e.expiresAt) })}`
                      : ''}
                  </Text>
                </View>
                <Text variant="body" weight="700" color={plus ? color.success : color.ink} tabular>
                  {plus ? '+' : ''}
                  {formatCredits(e.amountCenti)}
                </Text>
              </View>
            );
          })}
        </Card>

        <Button
          label={t('account.invoices.title')}
          variant="secondary"
          size="md"
          icon={<FileText size={18} color={color.onPrimary} />}
          onPress={() => nav.navigate('Invoices')}
        />
        {s && s.status === 'ACTIVE' && !s.cancelAtPeriodEnd ? (
          <Button
            label={t('account.plan.cancelPlan')}
            variant="ghost"
            size="md"
            loading={cancelling}
            onPress={confirmCancel}
          />
        ) : null}
        <View style={styles.note}>
          <Sparkles size={16} color={color.success} />
          <Text variant="caption" color={color.inkMuted} style={{ flex: 1 }}>
            {t('account.plan.creditsNote')}
          </Text>
        </View>
      </ScrollView>
      <RazorpayWebCheckout
        visible={!!checkout}
        options={checkout?.options ?? null}
        onExit={onCheckoutExit}
      />
      <StripeWebCheckout checkout={stripe?.checkout ?? null} onExit={(e) => void onStripeExit(e)} />
    </View>
  );
}

function Perk({ text }: { text: string }) {
  return (
    <View style={styles.perk}>
      <Check size={14} color={color.success} />
      <Text variant="small" style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg },
  body: { paddingHorizontal: spacing[4], gap: spacing[3] },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing[2],
  },
  balance: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  planLine: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: spacing[3],
    borderTopWidth: 1,
    borderTopColor: palette.forest600,
  },
  label: { paddingHorizontal: 4, marginTop: spacing[2] },
  plan: { gap: spacing[2] },
  planOn: { borderColor: color.focusBorder, borderWidth: 2 },
  perk: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  memberHead: { flexDirection: 'row', alignItems: 'center', gap: spacing[2] },
  ledger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingVertical: spacing[2],
  },
  ledgerIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { flexDirection: 'row', gap: spacing[2], alignItems: 'center', paddingHorizontal: 4 },
});
