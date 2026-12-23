'use client';
import { isApiError } from '@dd/api-client';
import { useQuery } from '@tanstack/react-query';
import { FileText, Paperclip, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { CopyButton } from '@/components/customer/bits';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/field';
import { ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { api } from '@/lib/api/client';
import { uploadProof, useInvalidateCase } from '@/lib/customer/api';
import { normalizeUtr, PROOF_MAX_BYTES, proofContentType, validateUtr } from '@/lib/customer/logic';
import { useCaseLabels } from '@/lib/i18n/case-labels';
import { useT } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/messages/types';

/** validateUtr (shared, English) → the same rule's message in the viewer's language. */
function utrMessage(t: Messages['portal']['bank'], raw: string): string | null {
  const err = validateUtr(raw);
  if (!err) return null;
  const v = raw.trim();
  if (!v) return t.utrErrors.empty;
  if (v.length < 6) return t.utrErrors.short;
  if (v.length > 64) return t.utrErrors.long;
  return t.utrErrors.chars;
}

/**
 * Direct bank transfer (the earlier app UTR flow, same as the app): account details with copy
 * buttons, the customer transfers, then enters the UTR and optionally attaches a
 * screenshot / PDF. Finance verifies; the status page polls until it clears.
 */
export function BankTransfer({ id, caseId }: { id: string; caseId: string | null }) {
  const router = useRouter();
  const tp = useT('portal');
  const t = tp.bank;
  const L = useCaseLabels();
  const invalidate = useInvalidateCase();
  const details = useQuery({
    queryKey: ['bankDetails', id],
    queryFn: () => api.payments.bankDetails(id),
  });
  const fileInput = useRef<HTMLInputElement>(null);
  const [utr, setUtr] = useState('');
  const [utrError, setUtrError] = useState<string | null>(null);
  const [proof, setProof] = useState<File | null>(null);
  const [proofError, setProofError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const d = details.data;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const err = utrMessage(t, utr);
    setUtrError(err);
    if (err) return;
    setError(null);
    try {
      let proofKey: string | undefined;
      if (proof) {
        setBusy(t.uploadingProof);
        proofKey = await uploadProof(id, proof, proofContentType(proof.name, proof.type)!);
      }
      setBusy(t.submitting);
      await api.payments.submitBankTransfer(id, {
        reference: normalizeUtr(utr),
        ...(proofKey ? { proofKey } : {}),
      });
      if (caseId) invalidate(caseId);
      router.push(`/app/payments/${id}${caseId ? `?case=${caseId}` : ''}`);
    } catch (e2) {
      if (isApiError(e2) && e2.status === 409) setUtrError(t.utrUsed);
      else setError(errorMessage(e2));
    } finally {
      setBusy(null);
    }
  }

  const rows = d
    ? [
        { label: t.accountName, value: d.accountName },
        { label: t.accountNumber, value: d.accountNumber, mono: true },
        ...(d.ifsc ? [{ label: 'IFSC', value: d.ifsc, mono: true }] : []),
        ...(d.swift ? [{ label: 'SWIFT', value: d.swift, mono: true }] : []),
        ...(d.iban ? [{ label: 'IBAN', value: d.iban, mono: true }] : []),
        { label: t.bankName, value: d.bankName },
        ...(d.upiId ? [{ label: t.upiId, value: d.upiId, mono: true }] : []),
      ]
    : [];

  return (
    <>
      <PageHeader
        back={{
          href: caseId ? `/app/cases/${caseId}/pay` : '/app/billing',
          label: t.paymentOptions,
        }}
        title={tp.meta.bankTransfer}
      />
      <div className="relative mx-auto flex max-w-xl flex-col gap-5">
        {details.isPending ? (
          <Card>
            <LoadingBlock rows={6} />
          </Card>
        ) : details.isError || !d ? (
          <Card>
            <ErrorState
              title={t.unavailable}
              error={details.error}
              onRetry={() => details.refetch()}
            />
          </Card>
        ) : (
          <>
            <section className="rounded-card-lg bg-dark-card p-6 text-on-dark shadow-card">
              <p className="text-small text-on-dark-muted-gradient">{t.transferExactly}</p>
              <div className="mt-1 flex items-center justify-between gap-3">
                <p
                  className="font-heading text-display font-bold tabular-nums"
                  data-testid="bank-amount"
                >
                  {L.price(d.amountMinor, d.currency)}
                </p>
                <CopyButton onDark label={t.amount} value={(d.amountMinor / 100).toFixed(2)} />
              </div>
              <div className="mt-4 flex items-center gap-3 rounded-md bg-forest-950 p-3">
                <div className="min-w-0 flex-1">
                  <p className="text-caption text-on-dark-muted-gradient">{t.referenceHint}</p>
                  <p className="truncate font-bold text-lime-300" data-testid="bank-reference">
                    {d.reference}
                  </p>
                </div>
                <CopyButton onDark label={t.reference} value={d.reference} />
              </div>
            </section>
            <Card>
              <dl className="divide-y divide-border">
                {rows.map((r) => (
                  <div key={r.label} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <dt className="text-caption text-ink-muted">{r.label}</dt>
                      <dd
                        dir={r.mono ? 'ltr' : undefined}
                        className={
                          r.mono
                            ? 'text-start font-mono font-semibold text-ink'
                            : 'font-semibold text-ink'
                        }
                      >
                        {r.value}
                      </dd>
                    </div>
                    <CopyButton label={r.label} value={r.value} />
                  </div>
                ))}
              </dl>
              {d.notes ? <p className="mt-3 text-caption text-warning">{d.notes}</p> : null}
            </Card>
            <Card>
              <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
                <h2 className="text-label font-semibold text-ink-muted uppercase">
                  {t.afterTransfer}
                </h2>
                <Field label={t.utrLabel} htmlFor="utr" error={utrError} hint={t.utrHint}>
                  <Input
                    id="utr"
                    value={utr}
                    maxLength={64}
                    autoComplete="off"
                    placeholder={t.utrPlaceholder}
                    className="h-12 uppercase"
                    aria-invalid={!!utrError || undefined}
                    onChange={(e) => {
                      setUtr(e.target.value);
                      if (utrError) setUtrError(null);
                    }}
                    data-testid="utr"
                  />
                </Field>
                {proof ? (
                  <div className="flex items-center gap-3 rounded-card border border-border bg-surface-raised p-3">
                    <FileText className="size-5 text-success" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-small font-semibold">
                      {proof.name}
                    </span>
                    <Button
                      variant="ghost"
                      size="iconSm"
                      aria-label={t.removeProof}
                      onClick={() => setProof(null)}
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    className="self-start"
                    onClick={() => fileInput.current?.click()}
                  >
                    <Paperclip className="size-4" aria-hidden /> {t.attachProof}
                  </Button>
                )}
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,application/pdf"
                  className="sr-only"
                  tabIndex={-1}
                  aria-label={t.attachProofAria}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    if (!proofContentType(f.name, f.type)) return setProofError(t.proofType);
                    if (f.size > PROOF_MAX_BYTES) return setProofError(t.proofSize);
                    setProofError(null);
                    setProof(f);
                  }}
                />
                {proofError ? (
                  <p role="alert" className="text-caption text-danger">
                    {proofError}
                  </p>
                ) : null}
                {error ? (
                  <p
                    role="alert"
                    className="rounded-md bg-danger-bg px-3 py-2 text-small text-danger"
                  >
                    {error}
                  </p>
                ) : null}
                <Button type="submit" size="lg" loading={!!busy} data-testid="submit-utr">
                  {busy ?? t.submit}
                </Button>
                <p className="text-center text-caption text-ink-muted">{t.footnote}</p>
              </form>
            </Card>
          </>
        )}
      </div>
    </>
  );
}
