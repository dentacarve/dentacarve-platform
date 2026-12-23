import { useState } from 'react';
import type { PricingRuleSetDto } from '@dd/shared';
import { ConfirmSheet, DateField, SelectField, useAction } from '../../kit';
import { adminApi } from '../../session';
import { withDetails } from '../config/shared';

export const RULE_SETS_KEY = ['admin', 'rule-sets'];
export const RULE_SET_KEY = ['admin', 'rule-set'];
export const PREVIEW_KEY = ['admin', 'price-preview'];

/** Mount with a key that changes on every opening, so the form starts fresh. */
export function NewDraftSheet({
  open,
  onClose,
  sets,
  currency,
}: {
  open: boolean;
  onClose: () => void;
  sets: PricingRuleSetDto[];
  currency: string;
}) {
  const { run } = useAction();
  const lists = new Map(sets.map((s) => [s.code, s.currency]));
  if (!lists.size) lists.set('USD-DEFAULT', 'USD');
  const codes = [...lists.entries()];
  const [code, setCode] = useState(
    () => (codes.find(([, cur]) => cur === currency) ?? codes[0])?.[0] ?? 'USD-DEFAULT',
  );
  const [from, setFrom] = useState(() =>
    new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
  );
  return (
    <ConfirmSheet
      open={open}
      onClose={onClose}
      title="New price-list draft"
      description="Copies the latest version of the list. Nothing changes for customers until you publish."
      confirmLabel="Create draft"
      reasonLabel="What is changing? (saved as the draft note and in the audit log)"
      onConfirm={(reason) =>
        run(
          'create',
          () =>
            withDetails(() =>
              adminApi().admin.createRuleSetDraft({
                code,
                currency: lists.get(code) ?? 'USD',
                effectiveFrom: new Date(from),
                notes: reason,
                copyFromLatest: true,
              }),
            ),
          { success: 'Draft created', invalidate: [RULE_SETS_KEY], rethrow: true },
        )
      }
    >
      <SelectField
        label="Price list"
        value={code}
        options={codes.map(([c, cur]) => ({ value: c, label: `${c} (${cur})` }))}
        onChange={setCode}
      />
      <DateField label="Effective from" value={from} onChange={setFrom} />
    </ConfirmSheet>
  );
}
