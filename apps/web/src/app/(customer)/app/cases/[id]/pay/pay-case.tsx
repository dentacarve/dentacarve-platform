'use client';
import type { CaseDetail } from '@dd/shared';
import { CircleCheck, CreditCard, Hourglass, Landmark, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { useCase, useInvalidateCase, useMe } from '@/lib/customer/api';
import { payOptions, paymentPhase, providerPath, type PayMethodKey } from '@/lib/customer/logic';
import { runPayment, trackPaymentStarted } from '@/lib/customer/payments';
import { useCaseLabels } from '@/lib/i18n/case-labels';
import { fmt, useT } from '@/lib/i18n/client';
import { paySheetCopyIn, providerLabelIn } from '@/lib/i18n/pay-copy';

const METHODS: {
  key: Exclude<PayMethodKey, 'credits'>;
  Icon: typeof CreditCard;
}[] = [
  { key: 'online', Icon: CreditCard },
  { key: 'bank', Icon: Landmark },
];

/**
 * Pay after approval (app PaymentScreen): the API router (payments.routing) picks
 * the provider for the online option — RAZORPAY (web checkout) for INR, STRIPE
 * (hosted Checkout redirect) otherwise, TEST locally standing in for a provider
 * without keys (confirmed straight away, labelled "test mode"). Bank transfer reuses an open transfer for the case so the
 * reference never changes. Credit-covered cases never reach a payment.
 * Heading and copy come from the shared paySheetCopy (same words as the app).
 */
export function PayCase({ id }: { id: string }) {
  const tp = useT('portal');
  const caseQ = useCase(id);
  const c = caseQ.data;
  if (c) return <PayBody c={c} />;
  return (
    <>
      <PageHeader back={{ href: `/app/cases/${id}`, label: tp.meta.case }} title={tp.pay.payment} />
      <div className="relative mx-auto max-w-xl">
        <Card>
          {caseQ.isPending ? (
            <LoadingBlock rows={4} />
          ) : (
            <ErrorState error={caseQ.error} onRetry={() => caseQ.refetch()} />
          )}
        </Card>
      </div>
    </>
  );
}

type Method = Exclude<PayMethodKey, 'credits'>;

function PayBody({ c }: { c: CaseDetail }) {
  const [method, setMethod] = useState<Method>('online');
  return (
    <>
      <PayHeader c={c} method={method} />
      <div className="relative mx-auto max-w-xl">
        <PaySheet c={c} method={method} setMethod={setMethod} />
      </div>
    </>
  );
}

function usePayRoute(currency: string | null | undefined) {
  return useQuery({
    queryKey: ['payments', 'route', currency],
    queryFn: () => api.payments.route(currency!),
    enabled: !!currency,
    staleTime: 60_000,
  });
}

/** Heading follows the provider/mode and the selected method (shared copy with the app). */
function PayHeader({ c, method }: { c: CaseDetail; method: Method }) {
  const t = useT('portal').pay;
  const opts = payOptions(c);
  const route = usePayRoute(c.currency);
  const copy = paySheetCopyIn(t, {
    route: route.data,
    method,
    amount: '',
    coveredByCredits: opts.coveredByCredits,
    paid: opts.paid,
    verifying: opts.verifying,
  });
  const title =
    !opts.coveredByCredits && !opts.paid && !opts.verifying && !opts.methods.length
      ? t.payment
      : copy.title;
  return <PageHeader back={{ href: `/app/cases/${c.id}`, label: c.reference }} title={title} />;
}

function PaySheet({
  c,
  method,
  setMethod,
}: {
  c: CaseDetail;
  method: Method;
  setMethod: (m: Method) => void;
}) {
  const router = useRouter();
  const t = useT('portal').pay;
  const L = useCaseLabels();
  const me = useMe();
  const invalidate = useInvalidateCase();
  const opts = payOptions(c);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amount = L.price(c.amountMinor, c.currency);
  const route = usePayRoute(c.currency);
  const copy = paySheetCopyIn(t, { route: route.data, method, amount });
  // The router sent everything to bank transfer (production fallback): bank is the only option.
  const effective: Method = copy.online ? method : 'bank';
  const toStatus = (paymentId: string) => {
    invalidate(c.id);
    router.push(`/app/payments/${paymentId}?case=${c.id}`);
  };

  async function startBank() {
    const server =
      c.openPayment ??
      (await api.cases
        .payment(c.id)
        .then((r) => r.openPayment)
        .catch(() => null));
    if (server && providerPath(server.provider) === 'bank') {
      const p = await api.payments.get(server.id).catch(() => null);
      if (p && paymentPhase(p.status) === 'awaiting')
        return router.push(`/app/payments/${p.id}/bank-transfer?case=${c.id}`);
      if (p && paymentPhase(p.status) === 'verifying') return toStatus(p.id);
    }
    const p = await api.payments.create({ caseIds: [c.id], provider: 'BANK_TRANSFER' });
    trackPaymentStarted(p, 'CASES');
    router.push(`/app/payments/${p.id}/bank-transfer?case=${c.id}`);
  }

  async function startOnline() {
    const p = await api.payments.create({ caseIds: [c.id] });
    const r = await runPayment(
      p,
      me.data ?? null,
      fmt(t.designFor, { ref: c.reference }),
      `?case=${c.id}`,
    );
    if (!r) return;
    if ('error' in r) return setError(r.error);
    if (p.provider.toUpperCase() === 'TEST')
      toast.success(
        route.data?.simulated
          ? fmt(t.testCapturedSim, { provider: providerLabelIn(t, route.data.routedProvider) })
          : t.testCaptured,
      );
    invalidate(c.id);
    router.push(r.href);
  }

  if (opts.coveredByCredits)
    return (
      <Card className="flex flex-col items-center gap-3 py-10 text-center">
        <Sparkles className="size-14 text-success-icon" strokeWidth={1.6} aria-hidden />
        <h2 className="font-heading text-h-3 font-semibold text-ink">{t.coveredTitle}</h2>
        <p className="text-small text-ink-muted">
          {fmt(t.nothingToPay, { ref: c.reference })}{' '}
          {opts.paid ? t.filesUnlocked : t.filesUnlockSoon}
        </p>
        <Link
          href={`/app/cases/${c.id}#files`}
          className={cn(buttonVariants({ size: 'lg' }), 'mt-3 no-underline hover:text-on-accent')}
        >
          {t.buttons.viewFiles}
        </Link>
      </Card>
    );
  if (opts.verifying || opts.paid)
    return (
      <Card className="flex flex-col items-center gap-3 py-10 text-center">
        {opts.paid ? (
          <CircleCheck className="size-14 text-success-icon" strokeWidth={1.6} aria-hidden />
        ) : (
          <Hourglass className="size-14 text-warning-icon" strokeWidth={1.6} aria-hidden />
        )}
        <h2 className="font-heading text-h-3 font-semibold text-ink">
          {opts.paid ? t.alreadyPaid : t.verifyingTitle}
        </h2>
        <p className="text-small text-ink-muted">
          {opts.paid ? fmt(t.isPaid, { ref: c.reference }) : t.verifyingBody}
        </p>
        <Link
          href={`/app/cases/${c.id}`}
          className={cn(buttonVariants({ size: 'lg' }), 'mt-3 no-underline hover:text-on-accent')}
        >
          {t.buttons.backToCase}
        </Link>
      </Card>
    );
  if (!opts.methods.length)
    return (
      <Card className="py-8 text-center">
        <p className="text-small text-ink-muted">
          {fmt(t.notWaiting, { status: L.status(c.status, c.statusLabel) })}
        </p>
        <Link href={`/app/cases/${c.id}`} className="mt-3 inline-block font-semibold">
          {t.buttons.backToCase}
        </Link>
      </Card>
    );

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-card-lg bg-dark-card p-6 text-on-dark shadow-card">
        <div className="flex items-center justify-between">
          <span className="text-small text-on-dark-muted-gradient">{c.reference}</span>
          {copy.testMode ? <Badge tone="limeStrong">{t.testMode}</Badge> : null}
        </div>
        <p className="mt-1 font-heading text-display font-bold tabular-nums">{amount}</p>
        <p className="text-small text-on-dark-muted-gradient">{copy.note}</p>
      </section>
      <Card>
        <fieldset>
          <legend className="mb-3 text-label font-semibold text-ink-muted uppercase">
            {t.payWith}
          </legend>
          <div className="flex flex-col gap-2.5" role="radiogroup">
            {METHODS.filter(
              (m) =>
                opts.methods.includes(m.key) &&
                (m.key === 'online' ? !!copy.online : copy.bankTransfer),
            ).map(({ key, Icon }) => {
              const label =
                key === 'online' ? (copy.online?.label ?? t.online.payOnline) : t.bankLabel;
              const detail =
                key === 'online' ? (copy.online?.detail ?? t.online.payOnlineDetail) : t.bankDetail;
              const on = effective === key;
              return (
                <label
                  key={key}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-card border p-4',
                    on
                      ? 'border-2 border-focus-border bg-accent-soft'
                      : 'border-border bg-surface-raised hover:bg-card',
                  )}
                  data-testid={`method-${key}`}
                >
                  <input
                    type="radio"
                    name="method"
                    className="sr-only"
                    checked={on}
                    onChange={() => setMethod(key)}
                  />
                  <Icon
                    className={cn('size-5', on ? 'text-forest-700' : 'text-ink-muted')}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink">{label}</span>
                    <span className="block text-caption text-ink-muted">{detail}</span>
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      'size-5 rounded-pill border-2',
                      on ? 'border-[6px] border-focus-border' : 'border-border',
                    )}
                  />
                </label>
              );
            })}
          </div>
        </fieldset>
        {error ? (
          <p role="alert" className="mt-4 rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
            {error}
          </p>
        ) : null}
        <Button
          size="lg"
          className="mt-5 w-full"
          loading={busy}
          data-testid="pay"
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              if (effective === 'bank') await startBank();
              else await startOnline();
            } catch (e) {
              setError(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {copy.button}
        </Button>
        <p className="mt-2 text-center text-caption text-ink-muted">{copy.footnote}</p>
      </Card>
    </div>
  );
}
