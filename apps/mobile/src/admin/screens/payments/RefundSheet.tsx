import { useState } from 'react';
import { isApiError, NetworkError } from '@dd/api-client';
import { type AdminPaymentDto, toDecimalString } from '@dd/shared';
import { useCan } from '../../AdminAuthProvider';
import { money } from '../../format';
import { ConfirmSheet, Note, SwitchRow, useAction } from '../../kit';
import { adminApi } from '../../session';
import { AmountField } from '../finance/amount';
import { parseAmount } from '../finance/parse';

const left = (p: AdminPaymentDto) => p.amountMinor - p.refundedMinor;
const inMajor = (p: AdminPaymentDto) =>
  toDecimalString({ amountMinor: Math.max(0, left(p)), currency: p.currency });

/** Full or partial refund. Mounted per opening, so nothing carries over from another payment. */
export function RefundSheet({
  payment,
  onClose,
}: {
  payment: AdminPaymentDto;
  onClose: () => void;
}) {
  const unlimited = useCan('payment.settings');
  const { run } = useAction();
  const [p, setP] = useState(payment);
  const [amount, setAmount] = useState(() => inMajor(payment));
  const [cancelCases, setCancelCases] = useState(false);

  const refund = async (reason: string) => {
    const amountMinor = parseAmount(amount, p.currency);
    if (amountMinor <= 0 || amountMinor > left(p))
      throw new Error('Enter an amount up to the refundable balance.');
    // The refund route takes no idempotency key. Reading the payment first stops a retry after a
    // lost answer (or a colleague's refund meanwhile) from paying the money back twice.
    const now = await adminApi().admin.payment(p.id);
    if (now.status !== p.status || now.refundedMinor !== p.refundedMinor) {
      setP(now);
      setAmount(inMajor(now));
      throw new Error(
        `Not sent: ${money(now.refundedMinor, now.currency)} is already refunded on this payment. Check what is left before you refund more.`,
      );
    }
    try {
      await run(
        'refund',
        () => adminApi().admin.refund(p.id, { amountMinor, reason, cancelCases }),
        {
          success: 'Refund issued',
          invalidate: [
            ['admin', 'payments'],
            ['admin', 'invoices'],
          ],
          rethrow: true,
        },
      );
    } catch (e) {
      if (e instanceof NetworkError)
        throw new Error(
          'No answer from the server, so the refund may have gone through. Close this and check the refunded amount before you try again.',
        );
      if (isApiError(e) && e.status === 403) {
        const limit = (e.details as { limitMinor?: unknown } | undefined)?.limitMinor;
        if (typeof limit === 'number')
          throw new Error(
            `This is above your refund limit of ${money(limit, p.currency)} for one payment. Ask a super admin.`,
          );
      }
      throw e;
    }
  };

  return (
    <ConfirmSheet
      open
      onClose={onClose}
      danger
      title={`Refund ${p.organizationName}`}
      description={`Up to ${money(left(p), p.currency)} can be refunded. A credit note is issued.`}
      confirmLabel="Issue refund"
      disabled={left(p) <= 0 || p.status !== 'CAPTURED'}
      onConfirm={refund}
    >
      {p.provider === 'BANK_TRANSFER' ? (
        <Note tone="warning">
          This was a bank transfer. The app only records the refund: send the money back from the
          bank yourself.
        </Note>
      ) : null}
      {!unlimited ? (
        <Note>Your role may have a refund limit. Above it, a super admin issues the refund.</Note>
      ) : null}
      <AmountField
        label={`Amount (${p.currency})`}
        currency={p.currency}
        value={amount}
        onChangeText={setAmount}
      />
      <SwitchRow label="Also cancel the paid cases" value={cancelCases} onChange={setCancelCases} />
    </ConfirmSheet>
  );
}
