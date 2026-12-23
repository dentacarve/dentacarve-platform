import { useState } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react-native';
import type { ExpenseOptionDto, ExpenseOptionField, ExpenseOptionUpdate } from '@dd/shared';
import { Button, Chip, IconButton, TextField } from '../../../components/ui';
import { color } from '../../../theme';
import {
  ConfirmSheet,
  Empty,
  KV,
  Loaded,
  Note,
  type Option,
  Pills,
  Row,
  Section,
  Sheet,
  SwitchRow,
  useAction,
} from '../../kit';
import { parseHundredths } from '../finance/parse';
import { useSheetAction } from '../finance/hooks';
import { EXPENSES, expensesApi } from './api';

const FIELDS: Option<ExpenseOptionField>[] = [
  { value: 'PAID_BY', label: 'Payers & partners' },
  { value: 'CATEGORY', label: 'Categories' },
  { value: 'PAYMENT_MODE', label: 'Payment modes' },
];
const percent = (bps: number) => `${bps / 100}%`;

/** The lists behind the form's choices. Payers also carry a partner share. */
export function OptionsSheet({
  query,
  onClose,
}: {
  query: UseQueryResult<ExpenseOptionDto[], Error>;
  onClose: () => void;
}) {
  const { run } = useAction();
  const add = useSheetAction();
  const [field, setField] = useState<ExpenseOptionField>('PAID_BY');
  const [label, setLabel] = useState('');
  const [editing, setEditing] = useState<ExpenseOptionDto | null>(null);
  const [removing, setRemoving] = useState<ExpenseOptionDto | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const payers = field === 'PAID_BY';
  return (
    <Sheet
      open
      onClose={onClose}
      title="Expense options"
      description="Choices used by the form. Renaming one renames it on past expenses too."
    >
      <Pills options={FIELDS} value={field} onChange={setField} />
      {info ? <Note tone="warning">{info}</Note> : null}
      <Loaded query={query}>
        {(all) => {
          const rows = all.filter((o) => o.field === field);
          const total = rows.reduce((s, o) => s + o.shareBps, 0);
          return (
            <Section>
              {rows.map((o) => (
                <Row
                  key={o.id}
                  title={o.label}
                  subtitle={
                    payers
                      ? o.isCompany
                        ? 'Company account'
                        : `Share ${percent(o.shareBps)}`
                      : null
                  }
                  chip={o.isActive ? undefined : { label: 'Off' }}
                  onPress={() => {
                    setInfo(null);
                    setEditing(o);
                  }}
                  right={
                    <IconButton
                      onHeader={false}
                      label={`Delete ${o.label}`}
                      icon={<Trash2 size={18} color={color.danger} />}
                      onPress={() => {
                        setInfo(null);
                        setRemoving(o);
                      }}
                    />
                  }
                />
              ))}
              {!rows.length ? <Empty title="Nothing here yet" /> : null}
              {payers ? (
                <>
                  <KV
                    label="Partner shares total"
                    value={
                      <Chip
                        label={`${(total / 100).toFixed(2)}%`}
                        tone={total === 10_000 ? 'success' : 'warning'}
                      />
                    }
                  />
                  <Note>
                    Joint reimbursable costs are split by these shares in “Who owes whom”.
                  </Note>
                </>
              ) : null}
            </Section>
          );
        }}
      </Loaded>
      <TextField label="Add new" value={label} maxLength={100} onChangeText={setLabel} />
      {add.error ? <Note tone="danger">{add.error}</Note> : null}
      <Button
        label="Add"
        size="md"
        disabled={!label.trim()}
        loading={!!add.busy}
        onPress={() =>
          void add.run('add', async () => {
            await run('add', () => expensesApi.createOption({ field, label: label.trim() }), {
              invalidate: [EXPENSES],
              rethrow: true,
            });
            setLabel('');
          })
        }
      />

      {editing ? <EditOption option={editing} onClose={() => setEditing(null)} /> : null}
      <ConfirmSheet
        open={!!removing}
        onClose={() => setRemoving(null)}
        requireReason={false}
        danger
        title={`Delete ${removing?.label ?? ''}?`}
        description="If expenses already use it, it is switched off instead of deleted."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!removing) return;
          const r = await run('delete', () => expensesApi.deleteOption(removing.id), {
            invalidate: [EXPENSES],
            rethrow: true,
          });
          if (r?.deactivated)
            setInfo(`${removing.label} is used by expenses, so it was switched off instead.`);
        }}
      />
    </Sheet>
  );
}

function EditOption({ option: o, onClose }: { option: ExpenseOptionDto; onClose: () => void }) {
  const { run } = useAction();
  const [label, setLabel] = useState(o.label);
  const [share, setShare] = useState(String(o.shareBps / 100));
  const [isCompany, setCompany] = useState(o.isCompany);
  const [isActive, setActive] = useState(o.isActive);
  const payer = o.field === 'PAID_BY';

  const save = async () => {
    const name = label.trim();
    if (!name) throw new Error('Enter a name');
    const patch: ExpenseOptionUpdate = {};
    if (name !== o.label) patch.label = name;
    if (isActive !== o.isActive) patch.isActive = isActive;
    if (payer) {
      // The company account never takes a partner share.
      const shareBps = isCompany ? 0 : share.trim() ? parseHundredths(share) : 0;
      if (shareBps > 10_000) throw new Error('A share is between 0 and 100%');
      if (shareBps !== o.shareBps) patch.shareBps = shareBps;
      if (isCompany !== o.isCompany) patch.isCompany = isCompany;
    }
    if (Object.keys(patch).length)
      await run('save', () => expensesApi.updateOption(o.id, patch), {
        invalidate: [EXPENSES],
        rethrow: true,
      });
  };

  return (
    <ConfirmSheet
      open
      onClose={onClose}
      requireReason={false}
      title={`Edit ${o.label}`}
      confirmLabel="Save"
      onConfirm={save}
    >
      <TextField label="Name" value={label} maxLength={100} onChangeText={setLabel} />
      {payer ? (
        <>
          <SwitchRow label="Company account" value={isCompany} onChange={setCompany} />
          {isCompany ? null : (
            <TextField
              label="Share (%)"
              keyboardType="decimal-pad"
              value={share}
              onChangeText={setShare}
            />
          )}
        </>
      ) : null}
      <SwitchRow
        label="Active"
        hint="Off hides it from the form. Past expenses keep it."
        value={isActive}
        onChange={setActive}
      />
    </ConfirmSheet>
  );
}
