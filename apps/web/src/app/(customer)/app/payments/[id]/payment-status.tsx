'use client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CircleAlert, CircleCheck, Hourglass, Loader2, Receipt, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Row } from '@/components/customer/bits';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState, errorMessage } from '@/components/ui/states';
import { trackConversion } from '@/lib/analytics';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import {
  qk,
  saveBytes,
  useCase,
  useInvalidateBilling,
  useInvalidateCase,
  useMe,
} from '@/lib/customer/api';
import {
  filesUnlocked,
  isTerminalPhase,
  nextPollDelay,
  paymentPhase,
  providerPath,
  stripeReturn,
} from '@/lib/customer/logic';
import { runPayment, simulatedProvider } from '@/lib/customer/payments';
import { useCaseLabels } from '@/lib/i18n/case-labels';
import { fmt, useFormat, useT } from '@/lib/i18n/client';
import { providerLabelIn } from '@/lib/i18n/pay-copy';
import { SITE } from '@/lib/site';

/**
 * Payment status with polling (the earlier app DqrCheckout): poll while waiting, re-check on tab focus, a verifying transfer is never "pay again".
 * Phase 4: also the Stripe Checkout return page (?stripe=success&session_id=… → confirm; the server re-reads the
 * session and the webhook settles it otherwise — never "pay again"), and "Pay now" for a pending payment that
 * isn't tied to a case (credit top-ups) or after a cancelled checkout.
 */
export function PaymentStatus({
  id,
  caseId: caseIdProp,
  returnUrl,
}: {
  id: string;
  caseId: string | null;
  returnUrl?: string | null;
}) {
  const qc = useQueryClient();
  const tp = useT('portal');
  const t = tp.status;
  const L = useCaseLabels();
  const f = useFormat();
  const me = useMe();
  const [caseId, setCaseId] = useState<string | null>(caseIdProp);
  // Stripe return params are read server-side (page searchParams), so no hydration mismatch.
  const initialReturn = returnUrl ? stripeReturn(returnUrl) : null;
  const [stripeState, setStripeState] = useState<'none' | 'returned' | 'cancelled'>(
    initialReturn ? (initialReturn.kind === 'cancel' ? 'cancelled' : 'returned') : 'none',
  );
  const [payBusy, setPayBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const handledReturn = useRef(false);
  useEffect(() => {
    if (handledReturn.current) return;
    handledReturn.current = true;
    // Stripe's return URL can't carry our ?case=… — runPayment stashed it before redirecting.
    const stored = sessionStorage.getItem(`dd:payquery:${id}`);
    const storedCase = stored ? new URLSearchParams(stored.replace(/^\?/, '')).get('case') : null;
    if (!caseIdProp && storedCase) void Promise.resolve().then(() => setCaseId(storedCase));
    const ret = initialReturn;
    if (!ret) return;
    window.history.replaceState(
      null,
      '',
      `/app/payments/${id}${storedCase || caseIdProp ? `?case=${storedCase ?? caseIdProp}` : ''}`,
    );
    if (ret.kind === 'cancel') return;
    api.payments
      .confirm(id, { providerPayload: { stripe_session_id: ret.sessionId } })
      .catch(() => null) // not settled yet / transient: polling + the webhook take over
      .finally(() => void qc.invalidateQueries({ queryKey: qk.payment(id) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount (initialReturn is derived from props)
  }, [id, caseIdProp, qc]);
  const attempts = useRef(0);
  const invalidateCase = useInvalidateCase();
  const invalidateBilling = useInvalidateBilling();
  const [receiptBusy, setReceiptBusy] = useState(false);
  const payment = useQuery({
    queryKey: qk.payment(id),
    queryFn: () => {
      attempts.current += 1;
      return api.payments.get(id);
    },
    refetchInterval: (q) => {
      const phase = paymentPhase(q.state.data?.status);
      return isTerminalPhase(phase) ? false : nextPollDelay(attempts.current, phase);
    },
    refetchOnWindowFocus: true,
  });
  const phase = paymentPhase(payment.data?.status);
  const caseQ = useCase(caseId);
  const c = caseQ.data;
  const unlocked = filesUnlocked(c?.status);

  const celebrated = useRef(false);
  useEffect(() => {
    if (phase !== 'paid' || celebrated.current) return;
    celebrated.current = true;
    const paid = payment.data;
    // Ad / GA4 tags only (the API records payment_captured); once per payment on this device.
    if (paid)
      trackConversion(
        'payment_captured',
        {
          payment_id: paid.id,
          provider: paid.provider.toLowerCase(),
          purpose: paid.caseIds.length ? 'CASES' : undefined,
          value_minor: paid.amountMinor,
          currency: paid.currency,
        },
        { dedupeKey: paid.id },
      );
    if (caseId) invalidateCase(caseId);
    invalidateBilling();
  }, [phase, caseId, invalidateCase, invalidateBilling, payment.data]);

  // PAID → FILES_RELEASED follows a moment after capture.
  useEffect(() => {
    if (phase !== 'paid' || !caseId || unlocked) return;
    const t = setInterval(() => void qc.invalidateQueries({ queryKey: qk.case(caseId) }), 2_500);
    return () => clearInterval(t);
  }, [phase, caseId, unlocked, qc]);

  const p = payment.data;
  const amount = p ? L.price(p.amountMinor, p.currency) : '';
  const ref = (p?.clientPayload as { reference?: string } | undefined)?.reference;
  const simulates = p ? simulatedProvider(p) : null;
  const methodLabel = p
    ? simulates
      ? fmt(t.testMode, { provider: providerLabelIn(tp.pay, simulates) })
      : providerPath(p.provider) === 'test'
        ? tp.pay.provider.TEST
        : providerLabelIn(tp.pay, p.provider)
    : '';
  // Re-open checkout: a cancelled Stripe checkout or a pending payment without a case (top-ups). Never after a success return.
  const canPayNow =
    !!p &&
    phase === 'awaiting' &&
    providerPath(p.provider) !== 'bank' &&
    stripeState !== 'returned' &&
    (stripeState === 'cancelled' || !caseId);
  async function payNow() {
    if (!p) return;
    setPayBusy(true);
    setPayError(null);
    try {
      const r = await runPayment(
        p,
        me.data ?? null,
        fmt(t.paymentFor, { brand: SITE.name }),
        caseId ? `?case=${caseId}` : '',
      );
      if (r && 'error' in r) setPayError(r.error);
      else if (r) {
        setStripeState('none');
        void qc.invalidateQueries({ queryKey: qk.payment(id) });
      }
    } catch (e) {
      setPayError(errorMessage(e));
    } finally {
      setPayBusy(false);
    }
  }
  const view = !p
    ? { Icon: Loader2, tint: 'text-ink-muted animate-spin', title: t.checking, body: '' }
    : phase === 'paid'
      ? {
          Icon: CircleCheck,
          tint: 'text-success-icon',
          title: t.received,
          body: caseId ? (unlocked ? t.unlocked : t.unlocking) : fmt(t.receivedAmount, { amount }),
        }
      : phase === 'verifying'
        ? {
            Icon: Hourglass,
            tint: 'text-warning-icon',
            title: t.verifying,
            body: t.verifyingBody,
          }
        : phase === 'failed'
          ? {
              Icon: CircleAlert,
              tint: 'text-danger',
              title: t.failed,
              body: t.failedBody,
            }
          : phase === 'refunded'
            ? {
                Icon: RotateCcw,
                tint: 'text-ink-muted',
                title: t.refunded,
                body: t.refundedBody,
              }
            : stripeState === 'cancelled'
              ? {
                  Icon: CircleAlert,
                  tint: 'text-ink-muted',
                  title: t.cancelled,
                  body: t.cancelledBody,
                }
              : canPayNow
                ? {
                    Icon: Hourglass,
                    tint: 'text-warning-icon',
                    title: t.ready,
                    body: fmt(t.readyBody, { amount }),
                  }
                : {
                    Icon: Hourglass,
                    tint: 'text-warning-icon',
                    title: t.waiting,
                    body: providerPath(p.provider) === 'bank' ? t.waitingBank : t.waitingOnline,
                  };

  return (
    <>
      <PageHeader
        back={
          caseId
            ? { href: `/app/cases/${caseId}`, label: c?.reference ?? t.case }
            : { href: '/app/billing', label: t.billing }
        }
        title={tp.pay.payment}
      />
      <div className="relative mx-auto flex max-w-xl flex-col gap-5">
        {payment.isError ? (
          <Card>
            <ErrorState error={payment.error} onRetry={() => payment.refetch()} />
          </Card>
        ) : (
          <>
            <Card className="flex flex-col items-center gap-3 py-8 text-center" aria-live="polite">
              <view.Icon className={cn('size-16', view.tint)} strokeWidth={1.5} aria-hidden />
              <h2
                className="font-heading text-h-2 font-bold text-primary"
                data-testid="payment-title"
              >
                {view.title}
              </h2>
              {view.body ? <p className="max-w-md text-small text-ink-muted">{view.body}</p> : null}
              {(phase === 'awaiting' && !canPayNow) ||
              phase === 'verifying' ||
              (phase === 'paid' && caseId && !unlocked) ? (
                <Loader2
                  className="size-5 animate-spin text-teal-700"
                  aria-label={t.checkingAria}
                />
              ) : null}
            </Card>
            {p ? (
              <Card>
                <Row label={t.amount} value={amount} />
                {c ? <Row label={t.case} value={c.reference} /> : null}
                <Row label={t.method} value={methodLabel} />
                {ref ? <Row label={t.reference} value={ref} /> : null}
                <Row label={t.started} value={f.dateTime(p.createdAt)} />
                {p.confirmedAt ? (
                  <Row label={t.confirmed} value={f.dateTime(p.confirmedAt)} />
                ) : null}
                <Row
                  label={t.status}
                  value={
                    <Badge
                      tone={
                        phase === 'paid'
                          ? 'success'
                          : phase === 'failed'
                            ? 'danger'
                            : phase === 'verifying'
                              ? 'warning'
                              : 'neutral'
                      }
                    >
                      {(t.statuses as Record<string, string>)[p.status] ??
                        p.status.charAt(0) + p.status.slice(1).toLowerCase()}
                    </Badge>
                  }
                />
              </Card>
            ) : null}
            {payError ? (
              <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
                {payError}
              </p>
            ) : null}
            <div className="flex flex-wrap justify-center gap-3">
              {canPayNow ? (
                <Button
                  size="lg"
                  loading={payBusy}
                  onClick={() => void payNow()}
                  data-testid="pay-now"
                >
                  {stripeState === 'cancelled' ? t.tryAgain : fmt(t.payAmount, { amount })}
                  {simulates ? t.testSuffix : ''}
                </Button>
              ) : null}
              {phase === 'paid' && caseId && unlocked ? (
                <Link
                  href={`/app/cases/${caseId}#files`}
                  className={cn(
                    buttonVariants({ size: 'lg' }),
                    'no-underline hover:text-on-accent',
                  )}
                >
                  {t.downloadFiles}
                </Link>
              ) : null}
              {phase === 'paid' ? (
                <Button
                  variant="secondary"
                  size="lg"
                  loading={receiptBusy}
                  onClick={async () => {
                    setReceiptBusy(true);
                    try {
                      saveBytes(await api.billing.receiptPdf(id), `receipt-${id.slice(-8)}.pdf`);
                    } catch (e) {
                      toast.error(errorMessage(e));
                    } finally {
                      setReceiptBusy(false);
                    }
                  }}
                >
                  <Receipt className="size-4" aria-hidden /> {t.receipt}
                </Button>
              ) : null}
              {phase === 'awaiting' && p && providerPath(p.provider) === 'bank' ? (
                <Link
                  href={`/app/payments/${p.id}/bank-transfer${caseId ? `?case=${caseId}` : ''}`}
                  className={cn(
                    buttonVariants({ size: 'lg' }),
                    'no-underline hover:text-on-accent',
                  )}
                >
                  {t.enterReference}
                </Link>
              ) : null}
              {phase === 'failed' && caseId ? (
                <Link
                  href={`/app/cases/${caseId}/pay`}
                  className={cn(
                    buttonVariants({ size: 'lg' }),
                    'no-underline hover:text-on-accent',
                  )}
                >
                  {t.tryAgain}
                </Link>
              ) : null}
              <Link
                href={caseId ? `/app/cases/${caseId}` : '/app/billing'}
                className={cn(buttonVariants({ variant: 'ghost', size: 'lg' }), 'no-underline')}
              >
                {caseId ? t.backToCase : t.backToBilling}
              </Link>
            </div>
          </>
        )}
      </div>
    </>
  );
}
