import { useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { AdminPaymentDto } from '@dd/shared';
import { Button, Text } from '../../../components/ui';
import { reachableUrl } from '../../../lib/api';
import { color, radius, spacing, type Tone } from '../../../theme';
import { useCan } from '../../AdminAuthProvider';
import { dateTime, money, titleCase } from '../../format';
import { ConfirmSheet, KV, Loaded, Note, Section, Sheet, SwitchRow, useAction } from '../../kit';
import { adminApi } from '../../session';
import { AmountField } from '../finance/amount';
import { tryAmount } from '../finance/parse';
import { afterSheetClosed, useSheetAction } from '../finance/hooks';
import { RefundSheet } from './RefundSheet';

export const PAYMENT_TONE: Record<string, Tone> = {
  VERIFYING: 'warning',
  CAPTURED: 'success',
  FAILED: 'danger',
  REJECTED: 'danger',
};

export function PaymentSheet({ row, onClose }: { row: AdminPaymentDto; onClose: () => void }) {
  const canVerify = useCan('payment.verify');
  const canRefund = useCan('refund.issue');
  // Read again on opening: the proof link lasts minutes, and someone else may have handled it.
  const q = useQuery({
    queryKey: ['admin', 'payment', row.id],
    queryFn: () => adminApi().admin.payment(row.id),
    staleTime: 0,
    gcTime: 0,
  });
  const { run } = useAction();
  const [received, setReceived] = useState('');
  const [force, setForce] = useState(false);
  const [decision, setDecision] = useState<'VERIFY' | 'REJECT' | null>(null);
  const [refunding, setRefunding] = useState(false);

  const p = q.data ?? row;
  const verifying = !!q.data && p.status === 'VERIFYING';
  const refundable = !!q.data && p.status === 'CAPTURED' && p.refundedMinor < p.amountMinor;
  const typed = received.trim() ? tryAmount(received, p.currency) : { minor: p.amountMinor };
  const receivedMinor = typed.minor;
  const mismatch = receivedMinor !== undefined && receivedMinor !== p.amountMinor;

  const decide = async (reason: string) => {
    if (!decision) return;
    if (decision === 'VERIFY' && receivedMinor === undefined) throw new Error(typed.error);
    await run(
      'decide',
      () =>
        adminApi().admin.verifyPayment(
          p.id,
          decision === 'VERIFY'
            ? { decision, receivedMinor, force: mismatch && force, reason }
            : { decision, reason },
        ),
      {
        success: decision === 'VERIFY' ? 'Payment verified' : 'Transfer rejected',
        invalidate: [
          ['admin', 'payments'],
          ['admin', 'invoices'],
        ],
        rethrow: true,
      },
    );
    afterSheetClosed(onClose);
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={p.organizationName}
      description={`${p.method ? titleCase(p.method) : titleCase(p.provider)} · ${dateTime(p.createdAt)}`}
      footer={
        verifying && canVerify ? (
          <View style={styles.pair}>
            <Button
              label="Reject"
              size="md"
              variant="ghost"
              style={styles.flex}
              onPress={() => setDecision('REJECT')}
            />
            <Button
              label="Verify"
              size="md"
              style={styles.flex}
              disabled={receivedMinor === undefined || (mismatch && !force)}
              onPress={() => setDecision('VERIFY')}
            />
          </View>
        ) : refundable && canRefund ? (
          <Button label="Refund" size="md" variant="ghost" onPress={() => setRefunding(true)} />
        ) : undefined
      }
    >
      <Section>
        <KV
          label={p.status === 'VERIFYING' ? 'Expected' : 'Amount'}
          value={money(p.amountMinor, p.currency)}
        />
        {p.refundedMinor ? (
          <KV label="Refunded" value={money(p.refundedMinor, p.currency)} />
        ) : null}
        <KV label="Status" value={titleCase(p.status)} />
        <KV label="UTR / reference" value={p.providerRef ?? '—'} />
        <KV label="Cases" value={p.caseReferences.join(', ') || '—'} />
        <KV label="For" value={titleCase(p.purpose)} />
        {p.verifiedAt ? <KV label="Checked" value={dateTime(p.verifiedAt)} /> : null}
        {p.rejectedReason ? <KV label="Rejected because" value={p.rejectedReason} /> : null}
      </Section>
      <Loaded query={q}>
        {(d) =>
          d.provider === 'BANK_TRANSFER' ? (
            <Section title="Proof of payment">
              <Proof url={d.proofUrl} />
            </Section>
          ) : null
        }
      </Loaded>
      {verifying && canVerify ? (
        <>
          <AmountField
            label={`Amount received (${p.currency})`}
            currency={p.currency}
            value={received}
            onChangeText={(t) => {
              setReceived(t);
              setForce(false);
            }}
            placeholder={money(p.amountMinor, p.currency)}
            hint="As shown on the bank statement. Blank means the full amount arrived."
          />
          {mismatch ? (
            <>
              <Note tone="warning">
                {`Differs from the expected amount by ${money(
                  Math.abs(receivedMinor - p.amountMinor),
                  p.currency,
                )}.`}
              </Note>
              <SwitchRow label="Verify anyway (audited)" value={force} onChange={setForce} />
            </>
          ) : null}
        </>
      ) : null}

      <ConfirmSheet
        open={!!decision}
        onClose={() => setDecision(null)}
        danger={decision === 'REJECT'}
        title={
          decision === 'REJECT'
            ? 'Reject this transfer'
            : `Verify ${money(receivedMinor, p.currency)}`
        }
        description={
          decision === 'REJECT'
            ? 'The customer is told why and can submit again.'
            : `Marks the payment captured, releases the files and issues the invoice.${
                mismatch
                  ? ` The full ${money(p.amountMinor, p.currency)} counts as paid, although ${money(receivedMinor, p.currency)} arrived.`
                  : ''
              }`
        }
        reasonLabel={
          decision === 'REJECT'
            ? 'Reason (shown to the customer and saved to the audit log)'
            : 'Reason'
        }
        confirmLabel={decision === 'REJECT' ? 'Reject' : 'Verify payment'}
        onConfirm={decide}
      />
      {refunding && q.data ? (
        <RefundSheet
          payment={q.data}
          onClose={() => {
            setRefunding(false);
            void q.refetch();
          }}
        />
      ) : null}
    </Sheet>
  );
}

function Proof({ url }: { url: string | null }) {
  const [broken, setBroken] = useState(false);
  const { run, error } = useSheetAction();
  if (!url) return <Note>No proof uploaded. Check the UTR on the statement.</Note>;
  const link = reachableUrl(url);
  const pdf = /\.pdf($|\?)/i.test(url);
  return (
    <>
      {pdf ? null : broken ? (
        <Text variant="small" color={color.inkMuted}>
          The picture could not be shown here. Try opening it.
        </Text>
      ) : (
        <Image
          source={{ uri: link }}
          style={styles.proof}
          resizeMode="contain"
          onError={() => setBroken(true)}
          accessibilityLabel="Proof of payment"
        />
      )}
      {error ? <Note tone="danger">{error}</Note> : null}
      <Button
        label={pdf ? 'Open PDF proof' : 'Open full size'}
        size="md"
        variant="ghost"
        onPress={() => void run('open', () => Linking.openURL(link))}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pair: { flexDirection: 'row', gap: spacing[3] },
  proof: { width: '100%', height: 320, borderRadius: radius.md, backgroundColor: color.bg },
});
