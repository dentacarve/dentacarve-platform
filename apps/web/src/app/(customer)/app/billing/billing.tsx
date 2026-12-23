'use client';
import { type InvoiceDto, type PlanDto, planPeriodMonths } from '@dd/shared';
import { Check, CreditCard, Download, Landmark } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shell/page-header';
import { useSession } from '@/components/shell/session-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import {
  EmptyState,
  ErrorState,
  errorMessage,
  LoadingBlock,
  Skeleton,
} from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import {
  saveBytes,
  useCredits,
  useInvalidateBilling,
  useInvoices,
  useMe,
  useOrgs,
  usePlans,
  useSubscription,
} from '@/lib/customer/api';
import { formatCredits, formatPrice, planChangeKind } from '@/lib/customer/logic';
import { runPayment } from '@/lib/customer/payments';
import { useTrackOnce } from '@/lib/analytics';
import { fmt, useFormat, useT } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/messages/types';

type BillingT = Messages['account']['billing'];

/** "month" / "6 months" / "year" in the viewer's language. */
function periodPer(t: BillingT, period: string) {
  const m = planPeriodMonths(period);
  return m === 12 ? t.perYear : m === 1 ? t.perMonth : fmt(t.perMonths, { months: m });
}

/** "mo" / "6 mo" / "yr". */
function periodShort(t: BillingT, period: string) {
  const m = planPeriodMonths(period);
  return m === 12 ? t.shortYear : m === 1 ? t.shortMonth : fmt(t.shortMonths, { months: m });
}

/** Billing (Billing mockup + app PlanScreen): current plan & credits, payment methods, plans, ledger, invoices. */
export function Billing() {
  const t = useT('account').billing;
  const f = useFormat();
  const date = f.date;
  const router = useRouter();
  const session = useSession();
  const sub = useSubscription();
  const plans = usePlans();
  const credits = useCredits();
  const invoices = useInvoices();
  const orgs = useOrgs();
  const me = useMe();
  const invalidate = useInvalidateBilling();
  const [confirm, setConfirm] = useState<PlanDto | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);

  const s = sub.data;
  const live = s && s.status !== 'CANCELLED' && s.status !== 'EXPIRED' ? s : null;
  const org = orgs.data?.find((o) => o.displayName === session.orgName) ?? orgs.data?.[0];
  const currency = live?.currency ?? org?.billingCurrency ?? 'INR';
  const priceOf = (p: PlanDto) =>
    p.prices[currency] ?? (p.currency === currency ? p.priceMinor : null);
  const visible = (plans.data ?? [])
    .filter((p) => p.active && p.visibility === 'PUBLIC')
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const currentPrice = live ? live.priceMinor : null;
  useTrackOnce('pricing_view', visible.length ? `billing:${currency}` : null, () => ({
    placement: 'portal_billing',
    currency,
    ...(live ? { plan: live.plan.code } : {}),
  }));

  async function pay(
    payment: NonNullable<NonNullable<typeof s>['pendingPayment']>,
    planName: string,
  ) {
    const r = await runPayment(
      payment,
      me.data ?? null,
      fmt(t.planPayment, { plan: planName }),
      '',
      'SUBSCRIPTION',
    );
    if (!r) return;
    if ('error' in r) return void toast.error(r.error);
    invalidate();
    router.push(r.href);
  }

  async function choose(plan: PlanDto) {
    setBusyPlan(plan.code);
    try {
      if (!live) {
        const created = await api.billing.subscribe({ planCode: plan.code, currency });
        invalidate();
        if (created.pendingPayment) await pay(created.pendingPayment, plan.name);
        else toast.success(fmt(t.onPlan, { plan: plan.name }));
        return;
      }
      const r = await api.billing.changePlan({ planCode: plan.code });
      invalidate();
      if (r.subscription.pendingPayment && r.chargeMinor > 0)
        return await pay(r.subscription.pendingPayment, plan.name);
      toast.success(
        r.effective === 'NOW'
          ? `${fmt(t.onPlanNow, { plan: plan.name })}${r.creditsGrantedCenti ? ` ${fmt(t.creditsAdded, { credits: formatCredits(r.creditsGrantedCenti) })}` : ''}`
          : fmt(t.startsOn, {
              plan: plan.name,
              date: date(r.subscription.currentPeriodEnd),
              current: live.plan.name,
            }),
      );
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusyPlan(null);
    }
  }

  // Used this period = debits since the period started (rollover / bonus credits make "allowance − balance" wrong).
  const used = live
    ? (credits.data?.entries ?? [])
        .filter(
          (e) =>
            e.type === 'DEBIT' && Date.parse(e.createdAt) >= Date.parse(live.currentPeriodStart),
        )
        .reduce((a, e) => a + Math.abs(e.amountCenti), 0)
    : 0;
  const confirmKind = confirm
    ? planChangeKind(currentPrice, priceOf(confirm) ?? confirm.priceMinor)
    : 'NEW';

  return (
    <>
      <PageHeader title={t.title} />
      <div className="relative grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        {sub.isPending ? (
          <Skeleton className="h-60 rounded-card-lg" />
        ) : sub.isError ? (
          <Card>
            <ErrorState error={sub.error} onRetry={() => sub.refetch()} />
          </Card>
        ) : live ? (
          <section
            className="flex flex-col gap-4 rounded-card-lg bg-dark-card p-6 text-on-dark shadow-card"
            aria-label={t.currentPlan}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-small text-on-dark-muted-gradient">{t.currentPlan}</p>
                <h2 className="font-heading text-h-1 font-bold text-aqua-300">{live.plan.name}</h2>
              </div>
              <p className="font-heading text-h-2 font-bold tabular-nums">
                {formatPrice(live.priceMinor, live.currency)}
                <span className="text-small font-normal text-on-dark-muted-gradient">
                  /{periodPer(t, live.plan.period)}
                </span>
              </p>
            </div>
            <div>
              <div className="mb-1.5 flex justify-between text-small">
                <span>
                  {fmt(t.creditsUsed, {
                    used: formatCredits(used),
                    total: formatCredits(live.plan.includedCreditsCenti),
                  })}
                </span>
                <span className="font-semibold">
                  {fmt(t.creditsLeftRenews, {
                    left: formatCredits(live.creditsBalanceCenti),
                    date: date(live.currentPeriodEnd),
                  })}
                </span>
              </div>
              <div
                className="h-2.5 overflow-hidden rounded-pill bg-on-dark/15"
                role="meter"
                aria-label={t.creditsUsedLabel}
                aria-valuemin={0}
                aria-valuemax={live.plan.includedCreditsCenti}
                aria-valuenow={used}
              >
                <div
                  className="h-full rounded-pill bg-aqua-400"
                  style={{
                    width: `${Math.min(100, (used / Math.max(1, live.plan.includedCreditsCenti)) * 100)}%`,
                  }}
                />
              </div>
            </div>
            {live.plan.perks.length ? (
              <ul className="grid gap-1.5 text-small sm:grid-cols-2">
                {live.plan.perks.map((p) => (
                  <li key={p} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 flex-none text-aqua-300" aria-hidden /> {p}
                  </li>
                ))}
              </ul>
            ) : null}
            {live.status === 'PENDING' && live.pendingPayment ? (
              <div className="flex flex-wrap items-center gap-3 rounded-md bg-warning-bg p-3 text-small text-warning">
                {t.startsAfterPayment}
                <Button size="sm" onClick={() => void pay(live.pendingPayment!, live.plan.name)}>
                  {fmt(t.pay, {
                    amount: formatPrice(
                      live.pendingPayment.amountMinor,
                      live.pendingPayment.currency,
                    ),
                  })}
                </Button>
              </div>
            ) : null}
            {live.pendingPlanCode ? (
              <p className="text-small text-on-dark-muted-gradient">
                {fmt(t.switchingTo, {
                  plan: live.pendingPlanCode.replace(/_/g, ' ').toLowerCase(),
                  date: date(live.currentPeriodEnd),
                })}
              </p>
            ) : null}
            {live.cancelAtPeriodEnd ? (
              <p className="text-small text-warning-bg">
                {fmt(t.cancelledUntil, { date: date(live.currentPeriodEnd) })}
              </p>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                className="self-start"
                onClick={() => setCancelOpen(true)}
              >
                {t.cancelPlan}
              </Button>
            )}
          </section>
        ) : (
          <section className="flex flex-col gap-3 rounded-card-lg bg-dark-card p-6 text-on-dark shadow-card">
            <p className="text-small text-on-dark-muted-gradient">{t.currentPlan}</p>
            <h2 className="font-heading text-h-1 font-bold">{t.payPerCase}</h2>
            <p className="text-small text-on-dark-muted-gradient">{t.payPerCaseBody}</p>
          </section>
        )}

        <Card>
          <CardHeader title={t.paymentMethods} />
          <ul className="flex flex-col gap-3 text-small">
            <li className="flex items-center gap-3 rounded-card border border-border bg-surface-raised p-3.5">
              <CreditCard className="size-5 text-teal-700" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink">{t.cardUpi}</span>
                <span className="text-caption text-ink-muted">{t.cardUpiBody}</span>
              </span>
            </li>
            <li className="flex items-center gap-3 rounded-card border border-border bg-surface-raised p-3.5">
              <Landmark className="size-5 text-teal-700" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-ink">{t.bankTransfer}</span>
                <span className="text-caption text-ink-muted">{t.bankTransferBody}</span>
              </span>
            </li>
          </ul>
          <p className="mt-3 text-caption text-ink-muted">{t.noSavedCards}</p>
        </Card>
      </div>

      <Card className="relative mt-6">
        <CardHeader title={t.plans} description={fmt(t.plansBody, { currency })} />
        {plans.isPending ? (
          <LoadingBlock rows={3} />
        ) : plans.isError ? (
          <ErrorState error={plans.error} onRetry={() => plans.refetch()} />
        ) : !visible.length ? (
          <EmptyState title={t.noPlans} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {visible.map((p) => {
              const current = live?.plan.code === p.code;
              const price = priceOf(p);
              const kind = planChangeKind(currentPrice, price ?? p.priceMinor);
              return (
                <div
                  key={p.code}
                  className={cn(
                    'flex flex-col gap-2 rounded-card border p-5',
                    current
                      ? 'border-2 border-teal-600 bg-mint-200'
                      : 'border-border bg-surface-raised',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-heading text-h-3 font-semibold text-primary">{p.name}</h3>
                    {current ? <Badge tone="dark">{t.current}</Badge> : null}
                  </div>
                  <p className="font-heading text-h-2 font-bold text-primary tabular-nums">
                    {price != null
                      ? formatPrice(price, currency)
                      : formatPrice(p.priceMinor, p.currency)}
                    <span className="text-small font-normal text-ink-muted">
                      /{periodShort(t, p.period)}
                    </span>
                  </p>
                  <p className="text-small text-ink-muted">
                    {fmt(t.creditsAMonth, { credits: formatCredits(p.includedCreditsCenti) })}
                  </p>
                  <ul className="flex flex-1 flex-col gap-1 text-caption text-ink">
                    {p.perks.slice(0, 4).map((perk) => (
                      <li key={perk} className="flex items-start gap-1.5">
                        <Check className="mt-0.5 size-3.5 flex-none text-success" aria-hidden />{' '}
                        {perk}
                      </li>
                    ))}
                  </ul>
                  <Button
                    variant={
                      current
                        ? 'secondary'
                        : kind === 'UPGRADE' || kind === 'NEW'
                          ? 'primary'
                          : 'secondary'
                    }
                    disabled={current || !!busyPlan || live?.pendingPlanCode === p.code}
                    loading={busyPlan === p.code}
                    onClick={() => setConfirm(p)}
                    data-testid={`plan-${p.code}`}
                  >
                    {current
                      ? t.yourPlan
                      : live?.pendingPlanCode === p.code
                        ? t.scheduled
                        : kind === 'NEW'
                          ? t.choosePlan
                          : kind === 'UPGRADE'
                            ? t.upgrade
                            : t.changePlan}
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <BuyCredits currency={currency} />

      <div className="relative mt-6 flex flex-col gap-6">
        <Card>
          <CardHeader
            title={t.invoices}
            actions={
              <Link
                href="/app/billing/statements"
                className="text-small font-semibold text-link hover:underline"
              >
                {t.monthlyStatements}
              </Link>
            }
          />
          {invoices.isPending ? (
            <LoadingBlock rows={4} />
          ) : invoices.isError ? (
            <ErrorState error={invoices.error} onRetry={() => invoices.refetch()} />
          ) : !invoices.data.items.length ? (
            <EmptyState title={t.noInvoices}>{t.noInvoicesBody}</EmptyState>
          ) : (
            <TableWrap className="border-0 bg-transparent">
              <Table>
                <THead>
                  <tr>
                    <Th>{t.invoiceNo}</Th>
                    <Th>{t.date}</Th>
                    <Th>{t.cases}</Th>
                    <Th className="text-end">{t.amount}</Th>
                    <Th>{t.currency}</Th>
                    <Th>{t.status}</Th>
                    <Th className="text-end">{t.pdf}</Th>
                  </tr>
                </THead>
                <tbody>
                  {invoices.data.items.map((inv) => (
                    <InvoiceRow key={inv.id} inv={inv} />
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </Card>
        <Card>
          <CardHeader
            title={t.creditsLedger}
            description={
              credits.data?.nextExpiryAt
                ? fmt(t.expireOn, {
                    credits: formatCredits(credits.data.expiringCenti),
                    date: date(credits.data.nextExpiryAt),
                  })
                : undefined
            }
          />
          {credits.isPending ? (
            <LoadingBlock rows={4} />
          ) : credits.isError ? (
            <ErrorState error={credits.error} onRetry={() => credits.refetch()} />
          ) : !credits.data.entries.length ? (
            <EmptyState title={t.noCredits}>{t.noCreditsBody}</EmptyState>
          ) : (
            <ul className="divide-y divide-border text-small">
              {credits.data.entries.slice(0, 15).map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink">
                      {(t.ledger as Record<string, string>)[e.type] ?? e.type}
                      {e.caseReference ? (
                        <>
                          {' · '}
                          {e.caseId ? (
                            <Link href={`/app/cases/${e.caseId}`}>{e.caseReference}</Link>
                          ) : (
                            e.caseReference
                          )}
                        </>
                      ) : null}
                      {e.isBonus ? ` · ${t.bonus}` : ''}
                    </span>
                    <span className="text-caption text-ink-muted">
                      {date(e.createdAt)}
                      {e.reason ? ` · ${e.reason}` : ''}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'flex-none font-semibold tabular-nums',
                      e.amountCenti >= 0 ? 'text-success' : 'text-ink',
                    )}
                  >
                    {e.amountCenti >= 0 ? '+' : '−'}
                    {formatCredits(Math.abs(e.amountCenti))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={
          confirm
            ? fmt(
                confirmKind === 'UPGRADE'
                  ? t.confirmUpgrade
                  : confirmKind === 'DOWNGRADE'
                    ? t.confirmSwitch
                    : t.confirmSubscribe,
                { plan: confirm.name },
              )
            : ''
        }
        description={
          confirm
            ? `${fmt(t.confirmBody, {
                price: formatPrice(
                  priceOf(confirm) ?? confirm.priceMinor,
                  priceOf(confirm) != null ? currency : confirm.currency,
                ),
                period: periodPer(t, confirm.period),
                credits: formatCredits(confirm.includedCreditsCenti),
              })}${
                confirmKind === 'UPGRADE'
                  ? t.upgradeNote
                  : confirmKind === 'DOWNGRADE'
                    ? t.downgradeNote
                    : ''
              }`
            : undefined
        }
        confirmLabel={
          confirmKind === 'UPGRADE'
            ? t.upgrade
            : confirmKind === 'DOWNGRADE'
              ? t.switchPlan
              : t.subscribe
        }
        requireReason={false}
        onConfirm={async () => {
          const p = confirm!;
          setConfirm(null);
          await choose(p);
        }}
      />
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={t.cancelTitle}
        description={
          live
            ? fmt(t.cancelBody, { plan: live.plan.name, date: date(live.currentPeriodEnd) })
            : undefined
        }
        confirmLabel={t.cancelPlan}
        danger
        reasonLabel={t.cancelReason}
        onConfirm={async (reason) => {
          await api.billing.cancel({ reason: reason || 'Cancelled in the web portal' });
          invalidate();
          toast.success(t.cancelledToast);
        }}
      />
    </>
  );
}

/**
 * Credit top-ups (Phase 4): packs from the credits.topUpPacks setting, paid through the
 * routed provider exactly like a case (TEST confirms, Razorpay sheet, Stripe redirect,
 * bank transfer details). Credits land when the payment is captured.
 */
function BuyCredits({ currency }: { currency: string }) {
  const t = useT('account').billing;
  const router = useRouter();
  const me = useMe();
  const invalidate = useInvalidateBilling();
  const [busy, setBusy] = useState<string | null>(null);
  const [pick, setPick] = useState<{
    code: string;
    name: string;
    price: string;
    credits: string;
  } | null>(null);
  const opts = useQuery({
    queryKey: ['credits', 'top-ups', currency],
    queryFn: () => api.billing.topUpOptions(currency),
    staleTime: 60_000,
  });
  if (opts.isSuccess && (!opts.data.enabled || !opts.data.packs.length)) return null;
  async function buy(code: string, name: string) {
    setBusy(code);
    try {
      const payment = await api.billing.topUp({ packCode: code, currency });
      const r = await runPayment(
        payment,
        me.data ?? null,
        fmt(t.topUpName, { name }),
        '',
        'CREDITS_TOPUP',
      );
      if (!r) return;
      if ('error' in r) return void toast.error(r.error);
      invalidate();
      router.push(r.href);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }
  return (
    <Card className="relative mt-6">
      <CardHeader title={t.buyCredits} description={t.buyCreditsBody} />
      {opts.isPending ? (
        <LoadingBlock rows={2} />
      ) : opts.isError ? (
        <ErrorState error={opts.error} onRetry={() => opts.refetch()} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {opts.data.packs.map((p) => (
            <div
              key={p.code}
              className="flex flex-col gap-2 rounded-card border border-border bg-surface-raised p-5"
            >
              <h3 className="font-heading text-h-3 font-semibold text-primary">{p.name}</h3>
              <p className="font-heading text-h-2 font-bold text-primary tabular-nums">
                {formatPrice(p.priceMinor, p.currency)}
              </p>
              <p className="text-small text-ink-muted">
                {fmt(t.perCredit, {
                  credits: formatCredits(p.creditsCenti),
                  price: formatPrice(Math.round(p.priceMinor / (p.creditsCenti / 100)), p.currency),
                })}
              </p>
              <Button
                className="mt-auto"
                loading={busy === p.code}
                disabled={!!busy}
                onClick={() =>
                  setPick({
                    code: p.code,
                    name: p.name,
                    price: formatPrice(p.priceMinor, p.currency),
                    credits: formatCredits(p.creditsCenti),
                  })
                }
                data-testid={`topup-${p.code}`}
              >
                {t.buy}
              </Button>
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={!!pick}
        onOpenChange={(v) => !v && setPick(null)}
        title={pick ? fmt(t.buyConfirmTitle, { name: pick.name }) : ''}
        description={
          pick ? fmt(t.buyConfirmBody, { price: pick.price, credits: pick.credits }) : undefined
        }
        confirmLabel={t.buyConfirm}
        requireReason={false}
        onConfirm={async () => {
          const p = pick!;
          setPick(null);
          await buy(p.code, p.name);
        }}
      />
    </Card>
  );
}

function InvoiceRow({ inv }: { inv: InvoiceDto }) {
  const t = useT('account').billing;
  const { date } = useFormat();
  const [busy, setBusy] = useState(false);
  const caseCount = new Set(inv.lines.map((l) => l.caseId).filter(Boolean)).size;
  return (
    <Tr>
      <Td className="font-semibold whitespace-nowrap">
        {inv.number}
        {inv.kind === 'CREDIT_NOTE' ? (
          <span className="ms-1 text-caption text-ink-muted">{t.creditNote}</span>
        ) : null}
      </Td>
      <Td className="whitespace-nowrap">{inv.issuedAt ? date(inv.issuedAt) : '—'}</Td>
      <Td className="tabular-nums">{caseCount || '—'}</Td>
      <Td className="text-end whitespace-nowrap tabular-nums">
        {formatPrice(inv.totalMinor, inv.currency)}
      </Td>
      <Td>{inv.currency}</Td>
      <Td>
        <Badge
          tone={inv.status === 'PAID' ? 'success' : inv.status === 'VOID' ? 'neutral' : 'warning'}
        >
          {(t.invoiceStatus as Record<string, string>)[inv.status] ??
            inv.status.charAt(0) + inv.status.slice(1).toLowerCase()}
        </Badge>
      </Td>
      <Td className="text-end">
        <Button
          variant="ghost"
          size="sm"
          loading={busy}
          aria-label={fmt(t.downloadPdf, { number: inv.number })}
          onClick={async () => {
            setBusy(true);
            try {
              saveBytes(
                await api.billing.invoicePdf(inv.id),
                `${inv.number.replace(/[^\w-]+/g, '_')}.pdf`,
              );
            } catch (e) {
              toast.error(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Download className="size-4" aria-hidden /> PDF
        </Button>
      </Td>
    </Tr>
  );
}
