'use client';
import {
  parseMajor,
  toDecimalString,
  type ExpenseDto,
  type ExpenseImportResult,
  type ExpenseOptionDto,
  type ExpenseOptionField,
} from '@dd/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/field';
import { errorMessage } from '@/components/ui/states';
import { Segmented } from '@/components/ui/tabs';
import { money } from '@/lib/format';
import { expensesApi } from './api';
import { optionLabels } from './expense-form';

const today = () => new Date().toISOString().slice(0, 10);

/** A pending (committed) expense was paid: who paid, how, when, final amount. */
export function MarkPaidDialog({
  expense,
  options,
  onClose,
  onSaved,
}: {
  expense: ExpenseDto | null;
  options: ExpenseOptionDto[] | undefined;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [paidBy, setPaidBy] = useState('');
  const [mode, setMode] = useState('');
  const [paidOn, setPaidOn] = useState(today());
  const [amount, setAmount] = useState(() =>
    expense
      ? toDecimalString({ amountMinor: expense.amountMinor, currency: expense.currency })
      : '',
  );
  const [reimbursable, setReimbursable] = useState(expense?.reimbursable ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!expense) return null;

  async function save() {
    if (!expense) return;
    if (!paidBy) return setError('Choose who paid');
    let amountMinor: number;
    try {
      amountMinor = parseMajor(amount, expense.currency).amountMinor;
    } catch (e) {
      return setError(errorMessage(e));
    }
    setBusy(true);
    try {
      await expensesApi.markPaid(expense.id, {
        paidBy,
        paymentMode: mode || null,
        paidOn,
        amountMinor,
        reimbursable,
      });
      toast.success(`${expense.item} marked as paid`);
      onSaved();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(v) => !v && onClose()}
      title="Mark as paid"
      description={`${expense.item} · estimated ${money(expense.amountMinor, expense.currency)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy}>
            Mark as paid
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Paid by" htmlFor="mp-payer">
          <Select id="mp-payer" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            <option value="">Choose…</option>
            {optionLabels(options, 'PAID_BY').map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </Field>
        <Field label="Payment mode" htmlFor="mp-mode">
          <Select id="mp-mode" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="">—</option>
            {optionLabels(options, 'PAYMENT_MODE').map((p) => (
              <option key={p}>{p}</option>
            ))}
          </Select>
        </Field>
        <Field label="Paid on" htmlFor="mp-date">
          <Input
            id="mp-date"
            type="date"
            value={paidOn}
            onChange={(e) => setPaidOn(e.target.value)}
          />
        </Field>
        <Field label={`Final amount (${expense.currency})`} htmlFor="mp-amt">
          <Input
            id="mp-amt"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Checkbox
          className="sm:col-span-2"
          checked={reimbursable}
          onChange={(e) => setReimbursable(e.target.checked)}
          label="Reimbursable (paid personally; to be paid back / split)"
        />
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-small text-danger">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}

/** Import a CSV: preview (dry run) first, then import. Re-importing the same rows is a no-op. */
export function ImportDialog({
  open,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onDone: () => void;
}) {
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState<ExpenseImportResult | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(dryRun: boolean) {
    setBusy(true);
    try {
      const res = await expensesApi.importCsv(csv, dryRun);
      if (dryRun) setPreview(res);
      else {
        toast.success(`Imported ${res.created} expense${res.created === 1 ? '' : 's'}`, {
          description: res.skipped ? `${res.skipped} already present, skipped` : undefined,
        });
        onDone();
        onOpenChange(false);
      }
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      wide
      title="Import expenses from CSV"
      description="Columns: date, category, item, vendor_or_detail, amount, currency, paid_by, payment_mode, reimbursable, notes, status, due_date. An empty paid_by imports as pending."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {preview ? (
            <Button onClick={() => run(false)} loading={busy} disabled={!preview.created}>
              Import {preview.created} row{preview.created === 1 ? '' : 's'}
            </Button>
          ) : (
            <Button onClick={() => run(true)} loading={busy} disabled={!csv.trim()}>
              Preview
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        <Field label="CSV file" htmlFor="imp-file">
          <Input
            id="imp-file"
            type="file"
            accept=".csv,text/csv"
            className="pt-2"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) {
                setCsv(await f.text());
                setPreview(null);
              }
            }}
          />
        </Field>
        <Field label="…or paste CSV" htmlFor="imp-text">
          <Textarea
            id="imp-text"
            rows={5}
            className="font-mono text-caption"
            value={csv}
            onChange={(e) => {
              setCsv(e.target.value);
              setPreview(null);
            }}
          />
        </Field>
        {preview ? (
          <div className="rounded-card border border-border/70 p-3 text-small">
            <p>
              <strong>{preview.created}</strong> new · {preview.skipped} already imported ·{' '}
              {preview.errors.length} with errors
            </p>
            {preview.newOptions.length ? (
              <p className="mt-1 text-ink-muted">
                New options:{' '}
                {preview.newOptions.map((o) => `${o.label} (${o.field.toLowerCase()})`).join(', ')}
              </p>
            ) : null}
            {preview.errors.length ? (
              <ul className="mt-2 list-disc pl-5 text-danger">
                {preview.errors.slice(0, 20).map((e) => (
                  <li key={`${e.line}-${e.message}`}>
                    Line {e.line}: {e.message}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}

const FIELDS: { value: ExpenseOptionField; label: string }[] = [
  { value: 'PAID_BY', label: 'Payers & partners' },
  { value: 'CATEGORY', label: 'Categories' },
  { value: 'PAYMENT_MODE', label: 'Payment modes' },
];

/** Admin-editable dropdowns (the earlier app expense config page). Payers carry a partner share %. */
export function OptionsDialog({
  open,
  onOpenChange,
  options,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  options: ExpenseOptionDto[] | undefined;
}) {
  const qc = useQueryClient();
  const [field, setField] = useState<ExpenseOptionField>('PAID_BY');
  const [label, setLabel] = useState('');
  const rows = (options ?? []).filter((o) => o.field === field);
  const shareTotal = rows
    .filter((o) => o.isActive || o.shareBps)
    .reduce((s, o) => s + o.shareBps, 0);
  const refresh = () => qc.invalidateQueries({ queryKey: ['expenses'] });
  const run = async (p: Promise<unknown>, ok?: string) => {
    try {
      await p;
      if (ok) toast.success(ok);
      await refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      wide
      title="Expense options"
      description="Dropdown values used by the form. Renaming one renames it on past expenses too."
    >
      <Segmented label="Option list" value={field} onChange={setField} options={FIELDS} />
      <ul className="mt-4 divide-y divide-border/70">
        {rows.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center gap-3 py-2.5">
            <Input
              aria-label="Label"
              className="max-w-56"
              defaultValue={o.label}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v && v !== o.label)
                  void run(expensesApi.updateOption(o.id, { label: v }), 'Renamed');
              }}
            />
            {field === 'PAID_BY' ? (
              <>
                <label className="flex items-center gap-1.5 text-small text-ink-muted">
                  Share
                  <Input
                    aria-label={`${o.label} share percent`}
                    className="w-24"
                    inputMode="decimal"
                    defaultValue={(o.shareBps / 100).toString()}
                    disabled={o.isCompany}
                    onBlur={(e) => {
                      const bps = Math.round(Number(e.target.value) * 100);
                      if (Number.isFinite(bps) && bps !== o.shareBps && bps >= 0 && bps <= 10_000)
                        void run(
                          expensesApi.updateOption(o.id, { shareBps: bps }),
                          'Share updated',
                        );
                    }}
                  />
                  %
                </label>
                <Checkbox
                  checked={o.isCompany}
                  onChange={(e) =>
                    void run(
                      expensesApi.updateOption(o.id, { isCompany: e.target.checked, shareBps: 0 }),
                    )
                  }
                  label="Company account"
                />
              </>
            ) : null}
            <Checkbox
              checked={o.isActive}
              onChange={(e) =>
                void run(expensesApi.updateOption(o.id, { isActive: e.target.checked }))
              }
              label="Active"
            />
            <Button
              variant="ghost"
              size="iconSm"
              aria-label={`Delete ${o.label}`}
              onClick={() =>
                void run(
                  expensesApi.deleteOption(o.id).then((r) => {
                    if (r.deactivated)
                      toast.info(`${o.label} is used by expenses, so it was deactivated instead`);
                  }),
                )
              }
            >
              <Trash2 className="size-4" />
            </Button>
          </li>
        ))}
      </ul>
      {field === 'PAID_BY' ? (
        <p className="mt-2 text-caption text-ink-muted">
          Partner shares total{' '}
          <Badge tone={shareTotal === 10_000 ? 'success' : 'warning'}>
            {(shareTotal / 100).toFixed(2)}%
          </Badge>
          . Joint reimbursable costs are split by these shares in “Who owes whom”.
        </p>
      ) : null}
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!label.trim()) return;
          void run(expensesApi.createOption({ field, label }), 'Added').then(() => setLabel(''));
        }}
      >
        <Input
          aria-label="New option"
          placeholder="Add new…"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Button type="submit" variant="secondary">
          Add
        </Button>
      </form>
    </Dialog>
  );
}
