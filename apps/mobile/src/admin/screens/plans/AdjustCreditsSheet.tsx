import { useState } from 'react';
import { defaultRequestId } from '@dd/api-client';
import type { AdminOrgDto } from '@dd/shared';
import { credits, isoDay } from '../../format';
import { ConfirmSheet, DateField, KV, Note, Pills, SwitchRow, useAction } from '../../kit';
import { adminApi } from '../../session';
import { NumberField } from '../formparts/fields';
import { ORGS_KEY } from '../formparts/queries';

/** Mounted anew for every opened form, so a retry reuses the key and a new form gets its own. */
export function AdjustCreditsSheet({
  org,
  open,
  onClose,
}: {
  org: AdminOrgDto;
  open: boolean;
  onClose: () => void;
}) {
  const { run } = useAction();
  const [idempotencyKey] = useState(defaultRequestId);
  const [direction, setDirection] = useState<'add' | 'remove'>('add');
  const [amount, setAmount] = useState<number | null>(null);
  const [bonus, setBonus] = useState(false);
  const [expires, setExpires] = useState('');
  const centi = Math.round((amount ?? 0) * 100) * (direction === 'add' ? 1 : -1);
  const expired = !!expires && expires <= isoDay(new Date());
  const balance = org.creditsBalanceCenti;
  return (
    <ConfirmSheet
      open={open}
      onClose={onClose}
      title="Adjust credits"
      description="Written to the credit ledger."
      confirmLabel={direction === 'add' ? 'Add credits' : 'Remove credits'}
      danger={direction === 'remove'}
      disabled={!centi || !Number.isFinite(centi) || expired}
      onConfirm={(reason) =>
        run(
          'adjust',
          () =>
            adminApi().http.request<unknown>(
              'POST',
              `/v1/admin/orgs/${encodeURIComponent(org.id)}/credits/adjust`,
              {
                body: {
                  amountCenti: centi,
                  reason,
                  isBonus: bonus,
                  expiresAt: expires ? new Date(`${expires}T23:59:59`).toISOString() : undefined,
                  idempotencyKey,
                },
                idempotencyKey,
              },
            ),
          { success: 'Credits adjusted', invalidate: [ORGS_KEY], rethrow: true },
        )
      }
    >
      <KV label="Customer" value={org.displayName} />
      <KV label="Credits now" value={credits(balance)} />
      <Pills
        value={direction}
        onChange={setDirection}
        options={[
          { value: 'add', label: 'Add' },
          { value: 'remove', label: 'Remove' },
        ]}
      />
      <NumberField label="Credits" decimals={2} value={amount} onChange={setAmount} />
      {centi && balance !== null ? (
        <KV label="Credits after" value={credits(balance + centi)} />
      ) : null}
      <DateField
        label="Expires (optional)"
        value={expires}
        onChange={setExpires}
        clearable
        placeholder="Never"
      />
      {expired ? <Note tone="danger">Pick a day after today.</Note> : null}
      <SwitchRow label="Bonus credits (not paid for)" value={bonus} onChange={setBonus} />
    </ConfirmSheet>
  );
}
