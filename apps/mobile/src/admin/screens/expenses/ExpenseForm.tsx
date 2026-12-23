import { useRef, useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { NetworkError } from '@dd/api-client';
import { type ExpenseDto, type ExpenseOptionDto, toDecimalString } from '@dd/shared';
import { Button, TextField } from '../../../components/ui';
import { pickImages } from '../../../lib/pickImages';
import { bytes, isoDay, money } from '../../format';
import {
  Actions,
  ConfirmSheet,
  DateField,
  errorMessage,
  Note,
  type Option,
  Pills,
  SelectField,
  SwitchRow,
  useAction,
} from '../../kit';
import { AmountField } from '../finance/amount';
import { parseAmount } from '../finance/parse';
import { useSheetAction } from '../finance/hooks';
import { EXPENSES, expensesApi, optionList, type PickedReceipt, RECEIPT_MAX_BYTES } from './api';

type Status = ExpenseDto['status'];
const STATUSES: Option<Status>[] = [
  { value: 'PAID', label: 'Paid' },
  { value: 'PENDING', label: 'Pending (not paid yet)' },
];
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED'];
const NONE = '';
export const NO_MODE: Option = { value: NONE, label: 'Not set' };
const today = () => isoDay(new Date());

/** The API refuses more than this (typing guard). */
export const EXPENSE_MAX_MINOR = 10_00_00_000_00;

export function readAmount(text: string, currency: string): number {
  const minor = parseAmount(text, currency);
  if (minor <= 0) throw new Error('Amount must be more than zero');
  if (minor > EXPENSE_MAX_MINOR) throw new Error('That amount looks too large. Check the zeros.');
  return minor;
}

/** Add or edit an expense. Mount it once per opening: the form is filled only at the start. */
export function ExpenseForm({
  expense: e,
  options,
  onClose,
}: {
  expense: ExpenseDto | null;
  options: ExpenseOptionDto[] | undefined;
  onClose: () => void;
}) {
  const { run } = useAction();
  const [f, setF] = useState(() => ({
    date: e?.date ?? today(),
    category: e?.category ?? '',
    item: e?.item ?? '',
    vendor: e?.vendor ?? '',
    amount: e ? toDecimalString({ amountMinor: e.amountMinor, currency: e.currency }) : '',
    currency: e?.currency ?? 'INR',
    status: e?.status ?? ('PAID' as Status),
    dueDate: e?.dueDate ?? '',
    paidBy: e?.paidBy ?? '',
    paymentMode: e?.paymentMode ?? '',
    reimbursable: e?.reimbursable ?? true,
    notes: e?.notes ?? '',
  }));
  const [receipt, setReceipt] = useState<PickedReceipt | null>(null);
  const pick = useSheetAction();
  // Once created, a retry (say the receipt failed to upload) edits that row and never adds a second.
  const savedId = useRef(e?.id ?? null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  const accept = (r: { uri: string; name: string; size?: number; contentType: string }) => {
    const size = r.size || new File(r.uri).size || 0;
    if (!size) throw new Error('This file is empty.');
    if (size > RECEIPT_MAX_BYTES) throw new Error('The receipt is larger than 20 MB.');
    setReceipt({ ...r, name: r.name.slice(-200), size });
  };
  const pickPhoto = async () => {
    const a = (await pickImages(1))?.[0];
    if (a) accept({ uri: a.uri, name: a.name, size: a.size, contentType: a.mimeType });
  };
  const pickFile = async () => {
    const r = await DocumentPicker.getDocumentAsync({
      type: ['image/*', 'application/pdf'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    const a = r.canceled ? undefined : r.assets[0];
    if (a)
      accept({
        uri: a.uri,
        name: a.name,
        size: a.size,
        contentType:
          a.mimeType ?? (/\.pdf$/i.test(a.name) ? 'application/pdf' : 'application/octet-stream'),
      });
  };

  const save = async () => {
    const amountMinor = readAmount(f.amount, f.currency);
    const item = f.item.trim();
    if (!f.category || !item) throw new Error('Category and item are required');
    const paid = f.status === 'PAID';
    if (paid && !f.paidBy) throw new Error('Choose who paid (or mark it as pending)');
    const body = {
      date: f.date,
      category: f.category,
      item,
      vendor: f.vendor.trim() || null,
      amountMinor,
      currency: f.currency,
      status: f.status,
      dueDate: paid ? null : f.dueDate || null,
      paidBy: paid ? f.paidBy : null,
      paymentMode: paid ? f.paymentMode || null : null,
      reimbursable: f.reimbursable,
      notes: f.notes.trim() || null,
    };
    const id = savedId.current;
    let row: ExpenseDto | undefined;
    try {
      row = await run(
        'save',
        () => (id ? expensesApi.update(id, body) : expensesApi.create(body)),
        {
          success: e ? 'Expense updated' : 'Expense added',
          invalidate: [EXPENSES],
          rethrow: true,
        },
      );
    } catch (err) {
      if (!id && err instanceof NetworkError)
        throw new Error(
          'No answer from the server, so it may already be saved. Close this and look in the list before you add it again.',
        );
      throw err;
    }
    if (!row) return;
    savedId.current = row.id;
    if (!receipt) return;
    const saved = row.id;
    try {
      await run('receipt', () => expensesApi.uploadReceipt(saved, receipt), {
        invalidate: [EXPENSES],
        rethrow: true,
      });
    } catch (err) {
      throw new Error(
        `The expense is saved, but the receipt is not attached: ${errorMessage(err)} Try again, or close this and attach it later.`,
      );
    }
  };

  return (
    <ConfirmSheet
      open
      onClose={onClose}
      requireReason={false}
      title={e ? 'Edit expense' : 'Add expense'}
      description="Record company spend. Pending means booked or committed but not paid yet."
      confirmLabel={e ? 'Save changes' : 'Add expense'}
      onConfirm={save}
    >
      <Pills options={STATUSES} value={f.status} onChange={(v) => set('status', v)} />
      <DateField label="Date" value={f.date} onChange={(v) => set('date', v)} />
      <SelectField
        label="Category"
        value={f.category}
        options={optionList(options, 'CATEGORY', f.category)}
        onChange={(v) => set('category', v)}
      />
      <TextField
        label="Item"
        placeholder="Domain registration"
        value={f.item}
        maxLength={300}
        onChangeText={(v) => set('item', v)}
      />
      <TextField
        label="Vendor / detail"
        placeholder="dentacarve.com"
        value={f.vendor}
        maxLength={200}
        onChangeText={(v) => set('vendor', v)}
      />
      <SelectField
        label="Currency"
        value={f.currency}
        options={[...new Set([...CURRENCIES, f.currency])].map((c) => ({ value: c, label: c }))}
        onChange={(v) => set('currency', v)}
      />
      <AmountField
        label={`Amount (${f.currency})`}
        currency={f.currency}
        placeholder="1100"
        value={f.amount}
        onChangeText={(v) => set('amount', v)}
      />
      {f.status === 'PAID' ? (
        <>
          <SelectField
            label="Paid by"
            value={f.paidBy}
            options={optionList(options, 'PAID_BY', f.paidBy)}
            onChange={(v) => set('paidBy', v)}
          />
          <SelectField
            label="Payment mode"
            value={f.paymentMode}
            placeholder={NO_MODE.label}
            options={[NO_MODE, ...optionList(options, 'PAYMENT_MODE', f.paymentMode)]}
            onChange={(v) => set('paymentMode', v)}
          />
        </>
      ) : (
        <DateField
          label="Due date (optional)"
          placeholder="Not set"
          clearable
          value={f.dueDate}
          onChange={(v) => set('dueDate', v)}
        />
      )}
      <SwitchRow
        label="Reimbursable"
        hint="Paid personally: the company (or the other partners) owe it back."
        value={f.reimbursable}
        onChange={(v) => set('reimbursable', v)}
      />
      <TextField
        label="Notes"
        multiline
        multilineHeight={84}
        value={f.notes}
        maxLength={2000}
        onChangeText={(v) => set('notes', v)}
      />
      <Note>
        {receipt
          ? `Receipt to attach: ${receipt.name} (${bytes(receipt.size)})`
          : e?.receipt
            ? `Receipt attached: ${e.receipt.name}. A new one replaces it.`
            : 'Receipt: PDF or image, up to 20 MB'}
      </Note>
      {pick.error ? <Note tone="danger">{pick.error}</Note> : null}
      <Actions>
        <Button
          label="Choose photo"
          size="md"
          variant="ghost"
          onPress={() => void pick.run('photo', pickPhoto)}
        />
        <Button
          label="Choose file"
          size="md"
          variant="ghost"
          onPress={() => void pick.run('file', pickFile)}
        />
        {receipt ? (
          <Button
            label="Do not attach"
            size="md"
            variant="ghost"
            onPress={() => setReceipt(null)}
          />
        ) : null}
      </Actions>
    </ConfirmSheet>
  );
}

/** A pending expense was paid: who paid, how, when, and the final amount. */
export function MarkPaidSheet({
  expense: e,
  options,
  onClose,
}: {
  expense: ExpenseDto;
  options: ExpenseOptionDto[] | undefined;
  onClose: () => void;
}) {
  const { run } = useAction();
  const [paidBy, setPaidBy] = useState('');
  const [mode, setMode] = useState('');
  const [paidOn, setPaidOn] = useState(today);
  const [amount, setAmount] = useState(() =>
    toDecimalString({ amountMinor: e.amountMinor, currency: e.currency }),
  );
  const [reimbursable, setReimbursable] = useState(e.reimbursable);
  return (
    <ConfirmSheet
      open
      onClose={onClose}
      requireReason={false}
      title="Mark as paid"
      description={`${e.item} · estimated ${money(e.amountMinor, e.currency)}`}
      confirmLabel="Mark as paid"
      onConfirm={async () => {
        if (!paidBy) throw new Error('Choose who paid');
        const amountMinor = readAmount(amount, e.currency);
        await run(
          'paid',
          () =>
            expensesApi.markPaid(e.id, {
              paidBy,
              paymentMode: mode || null,
              paidOn,
              amountMinor,
              reimbursable,
            }),
          { success: `${e.item} marked as paid`, invalidate: [EXPENSES], rethrow: true },
        );
      }}
    >
      <SelectField
        label="Paid by"
        value={paidBy}
        options={optionList(options, 'PAID_BY')}
        onChange={setPaidBy}
      />
      <SelectField
        label="Payment mode"
        value={mode}
        placeholder={NO_MODE.label}
        options={[NO_MODE, ...optionList(options, 'PAYMENT_MODE')]}
        onChange={setMode}
      />
      <DateField label="Paid on" value={paidOn} onChange={setPaidOn} />
      <AmountField
        label={`Final amount (${e.currency})`}
        currency={e.currency}
        value={amount}
        onChangeText={setAmount}
      />
      <SwitchRow
        label="Reimbursable"
        hint="Paid personally, to be paid back or split."
        value={reimbursable}
        onChange={setReimbursable}
      />
    </ConfirmSheet>
  );
}
