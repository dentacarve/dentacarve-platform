import { useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { ExpenseDto, ExpenseOptionDto } from '@dd/shared';
import { Button, Text } from '../../../components/ui';
import { color, spacing, type Tone } from '../../../theme';
import { date, dateTime, money, titleCase } from '../../format';
import { Actions, ConfirmSheet, KV, Loaded, Note, Section, Sheet, useAction } from '../../kit';
import { afterSheetClosed, useSheetAction } from '../finance/hooks';
import { EXPENSES, type ExpenseHistoryEntry, expensesApi } from './api';
import { ExpenseForm, MarkPaidSheet } from './ExpenseForm';

export const day = (d: string | null) => date(d ? `${d}T12:00:00` : null);

export function expenseChip(e: ExpenseDto): { label: string; tone?: Tone } {
  if (e.status === 'PENDING') return { label: 'Pending', tone: 'warning' };
  if (!e.reimbursable) return { label: 'Paid' };
  return e.settledAt
    ? { label: 'Reimbursed', tone: 'success' }
    : { label: 'Owed back', tone: 'review' };
}

const FIELD: Record<string, string> = {
  amountMinor: 'Amount',
  paidBy: 'Paid by',
  paymentMode: 'Payment mode',
  dueDate: 'Due date',
  paidAt: 'Paid on',
  settledAt: 'Reimbursed on',
};

function shown(v: unknown, field: string, currency: string): string {
  if (v === null || v === undefined || v === '') return 'empty';
  if (field === 'amountMinor' && typeof v === 'number') return money(v, currency);
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return day(v.slice(0, 10));
  return String(v);
}

/** Changes in words. Newest first, so the currency is walked back to what it was at the time. */
function historyLines(history: ExpenseHistoryEntry[], currency: string) {
  let after = currency;
  return history.map((h) => {
    const c = h.changes.find((x) => x.field === 'currency');
    const before = typeof c?.from === 'string' ? c.from : after;
    const lines =
      h.editType === 'CREATED'
        ? []
        : h.changes.map(
            (x) =>
              `${FIELD[x.field] ?? titleCase(x.field)}: ${shown(x.from, x.field, before)} → ${shown(x.to, x.field, after)}`,
          );
    after = before;
    return { ...h, lines };
  });
}

/** One expense: details, receipt, edit history, and every action on it. */
export function ExpenseSheet({
  row,
  options,
  onClose,
}: {
  row: ExpenseDto;
  options: ExpenseOptionDto[] | undefined;
  onClose: () => void;
}) {
  const q = useQuery({
    queryKey: [...EXPENSES, 'one', row.id],
    queryFn: () => expensesApi.get(row.id),
    staleTime: 0,
  });
  const { run } = useAction();
  const receipt = useSheetAction();
  const [mode, setMode] = useState<'edit' | 'paid' | 'delete' | null>(null);
  const e = q.data ?? row;
  const chip = expenseChip(e);
  return (
    <Sheet
      open
      onClose={onClose}
      title={e.item}
      description={`${money(e.amountMinor, e.currency)} · ${chip.label}`}
      footer={
        e.status === 'PENDING' ? (
          <Button label="Mark as paid" onPress={() => setMode('paid')} />
        ) : undefined
      }
    >
      <Section>
        <KV label="Date" value={day(e.date)} />
        <KV label="Category" value={e.category} />
        {e.vendor ? <KV label="Vendor / detail" value={e.vendor} /> : null}
        {e.status === 'PENDING' ? (
          <KV label="Due" value={e.dueDate ? day(e.dueDate) : 'No due date'} />
        ) : (
          <>
            <KV label="Paid by" value={e.paidBy ?? '—'} />
            <KV label="Payment mode" value={e.paymentMode ?? '—'} />
          </>
        )}
        <KV label="Reimbursable" value={e.reimbursable ? 'Yes' : 'No'} />
        {e.settledAt ? <KV label="Reimbursed on" value={date(e.settledAt)} /> : null}
        {e.settledNote ? <KV label="Note" value={e.settledNote} /> : null}
        {e.notes ? <KV label="Notes" value={e.notes} /> : null}
        {e.receipt ? <KV label="Receipt" value={e.receipt.name} /> : null}
      </Section>
      {receipt.error ? <Note tone="danger">{receipt.error}</Note> : null}
      <Actions>
        {e.receipt ? (
          <Button
            label="Open receipt"
            size="md"
            variant="ghost"
            loading={!!receipt.busy}
            onPress={() => void receipt.run('receipt', () => expensesApi.shareReceipt(e))}
          />
        ) : null}
        <Button
          label="Edit"
          size="md"
          variant="ghost"
          disabled={!q.data}
          onPress={() => setMode('edit')}
        />
        <Button label="Delete" size="md" variant="ghost" onPress={() => setMode('delete')} />
      </Actions>
      <Loaded query={q}>
        {(d) =>
          d.history.length ? (
            <Section title={`Edit history (${d.history.length})`}>
              {historyLines(d.history, d.currency).map((h) => (
                <View key={h.id} style={{ gap: spacing[1] }}>
                  <Text variant="small" weight="600">
                    {titleCase(h.editType)}
                  </Text>
                  <Text variant="caption" color={color.inkMuted}>
                    {h.actorName ?? 'System'} · {dateTime(h.createdAt)}
                  </Text>
                  {[...h.lines, ...(h.note ? [h.note] : [])].map((l, i) => (
                    <Note key={i}>{l}</Note>
                  ))}
                </View>
              ))}
            </Section>
          ) : null
        }
      </Loaded>

      {mode === 'edit' ? (
        <ExpenseForm expense={e} options={options} onClose={() => setMode(null)} />
      ) : null}
      {mode === 'paid' ? (
        <MarkPaidSheet expense={e} options={options} onClose={() => setMode(null)} />
      ) : null}
      <ConfirmSheet
        open={mode === 'delete'}
        onClose={() => setMode(null)}
        requireReason={false}
        danger
        title="Delete this expense?"
        description={`${e.item} · ${money(e.amountMinor, e.currency)}. It disappears from totals. Its edit history is kept.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          await run('delete', () => expensesApi.remove(e.id), {
            success: 'Expense deleted',
            invalidate: [
              [...EXPENSES, 'list'],
              [...EXPENSES, 'summary'],
              [...EXPENSES, 'pending'],
            ],
            rethrow: true,
          });
          afterSheetClosed(onClose);
        }}
      />
    </Sheet>
  );
}
