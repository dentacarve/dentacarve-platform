'use client';
/** Add / edit an expense (the earlier app expense-form.tsx, as a dialog). Mount with a key per expense: state is initialised once. */
import { parseMajor, toDecimalString, type ExpenseDto, type ExpenseOptionDto } from '@dd/shared';
import { NetworkError } from '@dd/api-client';
import { useQuery } from '@tanstack/react-query';
import { Paperclip } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/field';
import { Segmented } from '@/components/ui/tabs';
import { errorMessage } from '@/components/ui/states';
import { expensesApi } from './api';

const today = () => new Date().toISOString().slice(0, 10);

export function optionLabels(
  options: ExpenseOptionDto[] | undefined,
  field: ExpenseOptionDto['field'],
  keep?: string | null,
) {
  const list = (options ?? []).filter((o) => o.field === field && o.isActive).map((o) => o.label);
  if (keep && !list.includes(keep)) list.push(keep);
  return list;
}

interface FormState {
  date: string;
  category: string;
  item: string;
  vendor: string;
  amount: string;
  currency: string;
  status: 'PAID' | 'PENDING';
  dueDate: string;
  paidBy: string;
  paymentMode: string;
  reimbursable: boolean;
  notes: string;
}

function initial(e: ExpenseDto | null): FormState {
  return e
    ? {
        date: e.date,
        category: e.category,
        item: e.item,
        vendor: e.vendor ?? '',
        amount: toDecimalString({ amountMinor: e.amountMinor, currency: e.currency }),
        currency: e.currency,
        status: e.status,
        dueDate: e.dueDate ?? '',
        paidBy: e.paidBy ?? '',
        paymentMode: e.paymentMode ?? '',
        reimbursable: e.reimbursable,
        notes: e.notes ?? '',
      }
    : {
        date: today(),
        category: '',
        item: '',
        vendor: '',
        amount: '',
        currency: 'INR',
        status: 'PAID',
        dueDate: '',
        paidBy: '',
        paymentMode: '',
        reimbursable: true,
        notes: '',
      };
}

export function ExpenseForm({
  open,
  onOpenChange,
  expense,
  options,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  expense: ExpenseDto | null;
  options: ExpenseOptionDto[] | undefined;
  onSaved: () => void;
}) {
  const [f, setF] = useState<FormState>(() => initial(expense));
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  // Once created, a retry (say the receipt failed to upload) edits that row and never adds a second.
  const [savedId, setSavedId] = useState(expense?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const history = useQuery({
    queryKey: ['expense', expense?.id],
    queryFn: () => expensesApi.get(expense!.id),
    enabled: open && !!expense,
  });
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));

  async function save() {
    setError(null);
    let amountMinor: number;
    try {
      amountMinor = parseMajor(f.amount, f.currency).amountMinor;
      if (amountMinor <= 0) throw new Error('Amount must be more than zero');
    } catch (e) {
      return setError(errorMessage(e));
    }
    if (!f.category || !f.item) return setError('Category and item are required');
    if (f.status === 'PAID' && !f.paidBy)
      return setError('Choose who paid (or mark it as pending)');
    const body = {
      date: f.date,
      category: f.category,
      item: f.item,
      vendor: f.vendor || null,
      amountMinor,
      currency: f.currency,
      status: f.status,
      dueDate: f.status === 'PENDING' ? f.dueDate || null : null,
      paidBy: f.status === 'PAID' ? f.paidBy : null,
      paymentMode: f.status === 'PAID' ? f.paymentMode || null : null,
      reimbursable: f.reimbursable,
      notes: f.notes || null,
    };
    setBusy(true);
    try {
      let saved: ExpenseDto;
      try {
        saved = savedId ? await expensesApi.update(savedId, body) : await expensesApi.create(body);
      } catch (e) {
        if (!savedId && e instanceof NetworkError)
          throw new Error(
            'No answer from the server, so it may already be saved. Close this and look in the list before you add it again.',
          );
        throw e;
      }
      setSavedId(saved.id);
      if (file)
        try {
          await expensesApi.uploadReceipt(saved.id, file);
        } catch (e) {
          onSaved();
          throw new Error(
            `The expense is saved, but the receipt is not attached: ${errorMessage(e)} Try again, or close this and attach it later.`,
          );
        }
      toast.success(expense ? 'Expense updated' : 'Expense added');
      onSaved();
      onOpenChange(false);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const categories = optionLabels(options, 'CATEGORY', f.category);
  const payers = optionLabels(options, 'PAID_BY', f.paidBy);
  const modes = optionLabels(options, 'PAYMENT_MODE', f.paymentMode);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      wide
      title={expense ? 'Edit expense' : 'Add expense'}
      description="Record company spend. Pending = booked or committed but not paid yet."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy}>
            {savedId ? 'Save changes' : 'Add expense'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Status" className="sm:col-span-2">
          <Segmented
            label="Payment status"
            value={f.status}
            onChange={(v) => set('status', v)}
            options={[
              { value: 'PAID', label: 'Paid' },
              { value: 'PENDING', label: 'Pending (not paid yet)' },
            ]}
          />
        </Field>
        <Field label="Date" htmlFor="exp-date">
          <Input
            id="exp-date"
            type="date"
            value={f.date}
            onChange={(e) => set('date', e.target.value)}
          />
        </Field>
        <Field label="Category" htmlFor="exp-cat">
          <Select id="exp-cat" value={f.category} onChange={(e) => set('category', e.target.value)}>
            <option value="">Choose…</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Item" htmlFor="exp-item">
          <Input
            id="exp-item"
            value={f.item}
            placeholder="Domain registration"
            onChange={(e) => set('item', e.target.value)}
          />
        </Field>
        <Field label="Vendor / detail" htmlFor="exp-vendor">
          <Input
            id="exp-vendor"
            value={f.vendor}
            placeholder="dentacarve.com"
            onChange={(e) => set('vendor', e.target.value)}
          />
        </Field>
        <Field label="Amount" htmlFor="exp-amt">
          <div className="flex gap-2">
            <Input
              id="exp-amt"
              inputMode="decimal"
              value={f.amount}
              placeholder="1100"
              onChange={(e) => set('amount', e.target.value)}
            />
            <Select
              aria-label="Currency"
              className="w-24"
              value={f.currency}
              onChange={(e) => set('currency', e.target.value)}
            >
              {['INR', 'USD', 'EUR', 'GBP', 'AED'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </div>
        </Field>
        {f.status === 'PAID' ? (
          <>
            <Field label="Paid by" htmlFor="exp-payer">
              <Select
                id="exp-payer"
                value={f.paidBy}
                onChange={(e) => set('paidBy', e.target.value)}
              >
                <option value="">Choose…</option>
                {payers.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Payment mode" htmlFor="exp-mode">
              <Select
                id="exp-mode"
                value={f.paymentMode}
                onChange={(e) => set('paymentMode', e.target.value)}
              >
                <option value="">—</option>
                {modes.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
          </>
        ) : (
          <Field label="Due date" htmlFor="exp-due" hint="When the payment falls due (optional)">
            <Input
              id="exp-due"
              type="date"
              value={f.dueDate}
              onChange={(e) => set('dueDate', e.target.value)}
            />
          </Field>
        )}
        <Field
          label="Receipt"
          htmlFor="exp-receipt"
          hint={
            expense?.receipt ? `Attached: ${expense.receipt.name}` : 'PDF or image, up to 20 MB'
          }
        >
          <label className="flex h-10 cursor-pointer items-center gap-2 rounded-pill border border-border bg-surface-raised px-4 text-small text-ink-muted">
            <Paperclip className="size-4" aria-hidden />
            <span className="truncate">
              {file ? file.name : expense?.receipt ? 'Replace receipt…' : 'Attach receipt…'}
            </span>
            <input
              id="exp-receipt"
              type="file"
              className="sr-only"
              accept="image/*,application/pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
        </Field>
        <Checkbox
          className="sm:col-span-2"
          checked={f.reimbursable}
          onChange={(e) => set('reimbursable', e.target.checked)}
          label="Reimbursable: paid personally, the company (or the other partners) owe it back"
        />
        <Field label="Notes" htmlFor="exp-notes" className="sm:col-span-2">
          <Textarea
            id="exp-notes"
            rows={2}
            value={f.notes}
            onChange={(e) => set('notes', e.target.value)}
          />
        </Field>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-small text-danger">
          {error}
        </p>
      ) : null}
      {expense && history.data?.history.length ? (
        <details className="mt-5 text-small">
          <summary className="cursor-pointer font-medium text-ink">
            Edit history ({history.data.history.length})
          </summary>
          <ul className="mt-2 space-y-2">
            {history.data.history.map((h) => (
              <li key={h.id} className="rounded-card border border-border/70 p-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={
                      h.editType === 'DELETED'
                        ? 'danger'
                        : h.editType === 'CREATED'
                          ? 'success'
                          : 'neutral'
                    }
                  >
                    {h.editType}
                  </Badge>
                  <span className="text-ink-muted">
                    {h.actorName ?? 'System'} · {new Date(h.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>
                {h.editType !== 'CREATED' && h.changes.length ? (
                  <ul className="mt-1 text-caption text-ink-muted">
                    {h.changes.map((c) => (
                      <li key={c.field}>
                        {c.field}: {String(c.from ?? '—')} → {String(c.to ?? '—')}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {h.note ? <p className="mt-1 text-caption text-ink-muted">{h.note}</p> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Dialog>
  );
}
