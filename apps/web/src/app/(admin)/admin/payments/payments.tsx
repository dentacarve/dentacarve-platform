'use client';
import type { AdminPaymentDto } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileWarning } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { Segmented } from '@/components/ui/tabs';
import { admin } from '@/lib/api/adapter';
import { browserUrl } from '@/lib/api/client';
import { notify } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { ago, dateTime, money, moneyStep, parseAmount, titleCase, toMajor } from '@/lib/format';

const TONE: Record<string, 'warning' | 'success' | 'danger' | 'neutral'> = {
  VERIFYING: 'warning',
  CAPTURED: 'success',
  FAILED: 'danger',
  REJECTED: 'danger',
  REFUNDED: 'neutral',
};

export function Payments() {
  const qc = useQueryClient();
  const [view, setView] = useState<'queue' | 'all'>('queue');
  const q = useQuery({
    queryKey: ['admin-payments', view],
    queryFn: () => admin.payments(view === 'queue' ? 'VERIFYING' : undefined),
  });
  const rows = q.data?.data ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const p = rows.find((r) => r.id === sel) ?? (view === 'queue' ? rows[0] : undefined);
  // Belongs to one payment: when another one comes up, the amount and the tick start empty.
  const [entry, setEntry] = useState({ id: '', received: '', force: false });
  const { received, force } = p && entry.id === p.id ? entry : { received: '', force: false };
  // Fixed when the button is pressed, so a refreshed list cannot swap the payment being decided.
  const [decision, setDecision] = useState<{
    kind: 'VERIFY' | 'REJECT';
    p: AdminPaymentDto;
    receivedMinor: number;
    force: boolean;
  } | null>(null);
  const [refund, setRefund] = useState<AdminPaymentDto | null>(null);
  const [refundAmt, setRefundAmt] = useState('');
  const [cancelCases, setCancelCases] = useState(false);
  const recMinor = p && (received === '' ? p.amountMinor : parseAmount(received, p.currency));
  const mismatch = !!p && recMinor !== undefined && recMinor !== p.amountMinor;
  const decide = (kind: 'VERIFY' | 'REJECT') =>
    p &&
    setDecision({ kind, p, receivedMinor: recMinor ?? p.amountMinor, force: mismatch && force });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-payments'] });

  return (
    <>
      <PageHeader
        eyebrow="Admin console · Finance"
        title="Payments"
        actions={
          <Segmented
            label="View"
            value={view}
            onChange={(v) => {
              setView(v);
              setSel(null);
            }}
            options={[
              { value: 'queue', label: 'Bank transfers to verify' },
              { value: 'all', label: 'All payments' },
            ]}
          />
        }
      />
      <div
        className={cn(
          'grid gap-5',
          view === 'queue' && 'xl:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]',
        )}
      >
        <Card className="relative min-w-0">
          <CardHeader
            title={view === 'queue' ? 'Verification queue' : 'All payments'}
            description={
              view === 'queue'
                ? 'Match the UTR and amount on the bank statement before verifying. Files unlock for the customer after verification.'
                : undefined
            }
            actions={<StubBadge show={q.data?.source === 'stub'} />}
          />
          {q.isPending ? (
            <LoadingBlock />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState title={view === 'queue' ? 'No transfers waiting' : 'No payments yet'} />
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <Th>Customer</Th>
                    <Th>Reference</Th>
                    <Th>Cases</Th>
                    <Th className="text-right">Amount</Th>
                    <Th>Method</Th>
                    <Th>Status</Th>
                    <Th>Received</Th>
                    <Th className="text-right">Action</Th>
                  </tr>
                </THead>
                <tbody>
                  {rows.map((r) => (
                    <Tr
                      key={r.id}
                      className={cn(p?.id === r.id && view === 'queue' && 'bg-mint-200/50')}
                    >
                      <Td className="font-semibold">{r.organizationName}</Td>
                      <Td className="font-mono text-[12.5px]">{r.providerRef ?? '—'}</Td>
                      <Td className="text-small">
                        {r.caseReferences.join(', ') || titleCase(r.purpose)}
                      </Td>
                      <Td className="text-right tabular-nums">
                        {money(r.amountMinor, r.currency)}
                      </Td>
                      <Td>{titleCase(r.provider)}</Td>
                      <Td>
                        <Badge tone={TONE[r.status] ?? 'neutral'}>{titleCase(r.status)}</Badge>
                        {r.refundedMinor ? (
                          <span className="block text-caption text-ink-muted">
                            refunded {money(r.refundedMinor, r.currency)}
                          </span>
                        ) : null}
                      </Td>
                      <Td className="text-small">{ago(r.createdAt)}</Td>
                      <Td className="text-right">
                        {r.status === 'VERIFYING' ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setView('queue');
                              setSel(r.id);
                              setEntry({ id: r.id, received: '', force: false });
                            }}
                          >
                            Review
                          </Button>
                        ) : r.status === 'CAPTURED' && r.refundedMinor < r.amountMinor ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setRefund(r);
                              setRefundAmt(
                                String(toMajor(r.amountMinor - r.refundedMinor, r.currency)),
                              );
                              setCancelCases(false);
                            }}
                          >
                            Refund
                          </Button>
                        ) : null}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </Card>

        {view === 'queue' && p ? (
          <Card className="h-max">
            <CardHeader
              title={p.organizationName}
              description={`${p.method ?? 'Bank transfer'} · submitted ${dateTime(p.createdAt)}`}
            />
            <dl className="mb-4 grid grid-cols-2 gap-y-2 text-small">
              <dt className="text-ink-muted">Expected</dt>
              <dd className="text-right font-semibold">{money(p.amountMinor, p.currency)}</dd>
              <dt className="text-ink-muted">UTR / reference</dt>
              <dd className="text-right font-mono">{p.providerRef ?? '—'}</dd>
              <dt className="text-ink-muted">Cases</dt>
              <dd className="text-right">{p.caseReferences.join(', ') || '—'}</dd>
            </dl>
            <p className="mb-2 text-label font-semibold">Proof of payment</p>
            {p.proofUrl ? (
              /\.pdf($|\?)/i.test(p.proofUrl) ? (
                <a
                  href={browserUrl(p.proofUrl)}
                  target="_blank"
                  rel="noreferrer"
                  className="mb-4 inline-flex items-center gap-1 text-small font-semibold text-link underline"
                >
                  Open PDF proof <ExternalLink className="size-3.5" aria-hidden />
                </a>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={browserUrl(p.proofUrl)}
                  alt={`Payment proof from ${p.organizationName}`}
                  className="mb-4 max-h-72 w-full rounded-md border border-border object-contain"
                />
              )
            ) : (
              <p className="mb-4 flex items-center gap-2 rounded-md bg-surface-raised px-3 py-2 text-small text-ink-muted">
                <FileWarning className="size-4" aria-hidden /> No proof uploaded — check the UTR on
                the statement.
              </p>
            )}
            <Field
              label={`Amount received (${p.currency})`}
              htmlFor="pm-rec"
              hint="As shown on the bank statement."
              error={
                recMinor === undefined ? 'Enter the amount as it is on the statement.' : undefined
              }
            >
              <Input
                id="pm-rec"
                type="number"
                step={moneyStep(p.currency)}
                min={0}
                value={received}
                // A new amount needs a new decision, so the tick is cleared.
                onChange={(e) => setEntry({ id: p.id, received: e.target.value, force: false })}
                placeholder={String(toMajor(p.amountMinor, p.currency))}
              />
            </Field>
            {mismatch ? (
              <div className="mt-2 rounded-md bg-warning-bg px-3 py-2 text-small text-warning">
                Differs from the expected amount by{' '}
                {money(Math.abs((recMinor ?? 0) - p.amountMinor), p.currency)}.
                <Checkbox
                  className="mt-1"
                  label="Verify anyway (audited)"
                  checked={force}
                  onChange={(e) => setEntry({ id: p.id, received, force: e.target.checked })}
                />
              </div>
            ) : null}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Button variant="danger" onClick={() => decide('REJECT')}>
                Reject
              </Button>
              <Button
                disabled={recMinor === undefined || (mismatch && !force)}
                onClick={() => decide('VERIFY')}
              >
                Verify
              </Button>
            </div>
          </Card>
        ) : null}
      </div>

      <ConfirmDialog
        open={!!decision}
        onOpenChange={(v) => !v && setDecision(null)}
        danger={decision?.kind === 'REJECT'}
        title={
          decision?.kind === 'VERIFY'
            ? `Verify ${money(decision.receivedMinor, decision.p.currency)}`
            : 'Reject this transfer'
        }
        description={
          decision?.kind === 'VERIFY'
            ? 'Marks the payment captured, releases the files and issues the invoice.'
            : 'The customer is told why and can submit again.'
        }
        reasonLabel={
          decision?.kind === 'REJECT'
            ? 'Reason (shown to the customer and saved to the audit log)'
            : undefined
        }
        confirmLabel={decision?.kind === 'VERIFY' ? 'Verify payment' : 'Reject'}
        onConfirm={async (reason) => {
          if (!decision) return;
          const verify = decision.kind === 'VERIFY';
          notify(
            await admin.verifyPayment(
              decision.p.id,
              verify
                ? {
                    decision: 'VERIFY',
                    receivedMinor: decision.receivedMinor,
                    force: decision.force,
                    reason,
                  }
                : { decision: 'REJECT', reason },
            ),
            verify ? 'Payment verified' : 'Transfer rejected',
          );
          setSel(null);
          await refresh();
        }}
      />
      <ConfirmDialog
        open={!!refund}
        onOpenChange={(v) => !v && setRefund(null)}
        danger
        title={`Refund ${refund?.organizationName ?? ''}`}
        description={
          refund
            ? `Up to ${money(refund.amountMinor - refund.refundedMinor, refund.currency)} can be refunded. A credit note is issued.`
            : ''
        }
        confirmLabel="Issue refund"
        onConfirm={async (reason) => {
          if (!refund) return;
          const amountMinor = parseAmount(refundAmt, refund.currency);
          if (
            !amountMinor ||
            amountMinor < 0 ||
            amountMinor > refund.amountMinor - refund.refundedMinor
          )
            throw new Error('Enter an amount up to the refundable balance.');
          notify(
            await admin.refund(refund.id, { amountMinor, reason, cancelCases }),
            'Refund issued',
          );
          await refresh();
        }}
      >
        <div className="grid gap-3">
          <Field label={`Amount (${refund?.currency ?? ''})`} htmlFor="rf-amt">
            <Input
              id="rf-amt"
              type="number"
              min={0}
              step={refund ? moneyStep(refund.currency) : undefined}
              value={refundAmt}
              onChange={(e) => setRefundAmt(e.target.value)}
            />
          </Field>
          <Checkbox
            label="Also cancel the paid cases"
            checked={cancelCases}
            onChange={(e) => setCancelCases(e.target.checked)}
          />
        </div>
      </ConfirmDialog>
    </>
  );
}
