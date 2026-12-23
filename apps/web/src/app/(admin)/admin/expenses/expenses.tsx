'use client';
/**
 * Admin Expenses (the earlier app's admin/expenses + running-expenses
 * contributions panel, ported). Every total comes from the server over ALL
 * matching rows, never the visible page (the earlier app lesson).
 */
import type { ExpenseDto, ExpenseFilter } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Download,
  FileText,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AXIS, GRID, SERIES, TOOLTIP } from '@/components/charts/theme';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, StatCard } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock, errorMessage } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { money, toMajor, toMinor } from '@/lib/format';
import { allOwed, expensesApi } from './api';
import { ImportDialog, MarkPaidDialog, OptionsDialog } from './dialogs';
import { ExpenseForm, optionLabels } from './expense-form';

const fmtDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
const monthLabel = (k: string) =>
  new Date(`${k}-01T00:00:00Z`).toLocaleDateString('en-IN', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC',
  });

type View = 'all' | 'paid' | 'pending' | 'owed' | 'settled';
const VIEW_FILTER: Record<View, Partial<ExpenseFilter>> = {
  all: {},
  paid: { status: 'PAID' },
  pending: { status: 'PENDING' },
  owed: { status: 'PAID', reimbursable: 'true', settled: 'false' },
  settled: { settled: 'true' },
};

export function Expenses() {
  const qc = useQueryClient();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [category, setCategory] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [view, setView] = useState<View>('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const base: ExpenseFilter = {
    from: from || undefined,
    to: to || undefined,
    category: category || undefined,
    q: q || undefined,
  };
  const filter: ExpenseFilter = {
    ...base,
    paidBy: paidBy || undefined,
    ...VIEW_FILTER[view],
    page,
    pageSize: 50,
  };
  const summaryFilter: ExpenseFilter = { ...base, paidBy: paidBy || undefined };

  const options = useQuery({ queryKey: ['expenses', 'options'], queryFn: expensesApi.options });
  const list = useQuery({
    queryKey: ['expenses', 'list', filter],
    queryFn: () => expensesApi.list(filter),
  });
  const summary = useQuery({
    queryKey: ['expenses', 'summary', summaryFilter],
    queryFn: () => expensesApi.summary(summaryFilter),
  });
  const pending = useQuery({
    queryKey: ['expenses', 'pending', base],
    queryFn: () => expensesApi.list({ ...base, status: 'PENDING', pageSize: 50 }),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['expenses'] });

  const [editing, setEditing] = useState<ExpenseDto | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [paying, setPaying] = useState<ExpenseDto | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [deleting, setDeleting] = useState<ExpenseDto | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [settleAll, setSettleAll] = useState(false);

  const s = summary.data;
  const cur = s?.currency ?? 'INR';
  const items = list.data?.items ?? [];
  const settleable = items.filter((e) => e.status === 'PAID' && e.reimbursable && !e.settledAt);
  const monthData = useMemo(
    () =>
      (s?.byMonth ?? []).map((b) => ({
        month: monthLabel(b.key),
        amount: toMajor(b.amountMinor, s!.currency),
      })),
    [s],
  );
  const catData = useMemo(
    () =>
      (s?.byCategory ?? []).map((b) => ({
        category: b.key,
        amount: toMajor(b.amountMinor, s!.currency),
      })),
    [s],
  );
  const open = (e: ExpenseDto | null) => {
    setEditing(e);
    setFormOpen(true);
  };

  async function settle(ids: string[], settled = true) {
    try {
      const r = await expensesApi.settle(ids, settled);
      toast.success(settled ? `${r.updated} marked as reimbursed` : `${r.updated} reopened`);
      setSelected(new Set());
      await refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  /** Settles exactly the total on screen, or nothing. Errors stay in the dialog. */
  async function settleEverythingOwed(note: string) {
    if (!s || !options.data)
      throw new Error('The list of payers has not loaded yet. Close this and try again.');
    const rows = await allOwed(summaryFilter, cur, options.data);
    const total = rows.reduce((sum, e) => sum + e.amountMinor, 0);
    if (total !== s.owedTotalMinor) {
      void refresh();
      throw new Error(
        `Nothing was changed: ${money(total, cur)} is owed now, not ${money(s.owedTotalMinor, cur)}. Check the new total and try again.`,
      );
    }
    const r = await expensesApi.settle(
      rows.map((e) => e.id),
      true,
      note,
    );
    toast.success(`${r.updated} marked as reimbursed`);
    setSelected(new Set());
    await refresh();
  }

  async function openReceipt(id: string) {
    try {
      const { url } = await expensesApi.receiptLink(id);
      window.open(url, '_blank', 'noopener');
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Admin console · Finance"
        title="Expenses"
        description="Founders' spend ledger: what we paid, what is committed but unpaid, and who owes whom."
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setOptionsOpen(true)}>
              <Settings2 className="size-4" /> Options
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="size-4" /> Import CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => window.open(expensesApi.exportUrl(filter), '_blank', 'noopener')}
            >
              <Download className="size-4" /> Export CSV
            </Button>
            <Button size="sm" onClick={() => open(null)}>
              <Plus className="size-4" /> Add expense
            </Button>
          </>
        }
      />

      {/* Filters */}
      <Card className="mb-6 p-4 md:p-4">
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Input
            aria-label="From date"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
          <Input
            aria-label="To date"
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
          <Select
            aria-label="Category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All categories</option>
            {optionLabels(options.data, 'CATEGORY').map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <Select
            aria-label="Paid by"
            value={paidBy}
            onChange={(e) => {
              setPaidBy(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Anyone</option>
            {optionLabels(options.data, 'PAID_BY').map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <Select
            aria-label="Status"
            value={view}
            onChange={(e) => {
              setView(e.target.value as View);
              setPage(1);
            }}
          >
            <option value="all">All</option>
            <option value="paid">Paid</option>
            <option value="pending">Pending (not paid yet)</option>
            <option value="owed">Reimbursable, not settled</option>
            <option value="settled">Settled</option>
          </Select>
          <Input
            aria-label="Search"
            placeholder="Search item, vendor, notes"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </Card>

      {/* Summary cards */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Paid so far"
          value={s ? money(s.totalMinor, cur) : '…'}
          hint={s ? `${s.count} expense${s.count === 1 ? '' : 's'}` : undefined}
        />
        <StatCard
          label="Pending (committed, unpaid)"
          tone={s?.pendingMinor ? 'warning' : 'default'}
          value={s ? money(s.pendingMinor, cur) : '…'}
          hint={
            s
              ? `${s.pendingCount} item${s.pendingCount === 1 ? '' : 's'} · total incl. pending ${money(s.totalMinor + s.pendingMinor, cur)}`
              : undefined
          }
        />
        <StatCard
          label="Owed to partners"
          value={s ? money(s.owedTotalMinor, cur) : '…'}
          hint="Reimbursable, paid personally, not settled"
        />
        <StatCard
          label="Paid from company account"
          value={s ? money(s.companyPaidMinor, cur) : '…'}
        />
      </div>
      {s && s.currencies.length > 1 ? (
        <p className="-mt-3 mb-6 text-caption text-ink-muted">
          Totals are in {cur}. Other currencies present:{' '}
          {s.currencies.filter((c) => c !== cur).join(', ')} (filter the list to see them).
        </p>
      ) : null}

      {/* Pending */}
      {pending.data?.items.length ? (
        <Card className="mb-6">
          <CardHeader
            title="Pending payments"
            description="Booked or committed, not paid yet. Mark as paid once money leaves someone's account."
          />
          <ul className="divide-y divide-border/70">
            {pending.data.items.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink">{e.item}</p>
                  <p className="text-caption text-ink-muted">
                    {e.category}
                    {e.vendor ? ` · ${e.vendor}` : ''} ·{' '}
                    {e.dueDate ? `due ${fmtDate(e.dueDate)}` : 'no due date'}
                  </p>
                </div>
                <span className="font-heading font-semibold text-primary">
                  {money(e.amountMinor, e.currency)}
                </span>
                <Badge tone="warning">Pending</Badge>
                <Button size="sm" onClick={() => setPaying(e)}>
                  Mark as paid
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {/* Charts */}
      <div className="mb-6 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Spend by month" description={`Paid expenses, ${cur}`} />
          {monthData.length ? (
            <div className="h-60" role="img" aria-label="Spend by month">
              <ResponsiveContainer>
                <BarChart data={monthData} margin={{ left: 8, right: 8 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="month" {...AXIS} />
                  <YAxis
                    {...AXIS}
                    width={72}
                    tickFormatter={(v: number) => money(toMinor(v, cur), cur, true)}
                  />
                  <Tooltip {...TOOLTIP} formatter={(v) => money(toMinor(Number(v), cur), cur)} />
                  <Bar dataKey="amount" name="Spend" fill={SERIES[0]} radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState title="Nothing paid yet" />
          )}
        </Card>
        <Card>
          <CardHeader title="Spend by category" description={`Paid expenses, ${cur}`} />
          {catData.length ? (
            <div className="h-60" role="img" aria-label="Spend by category">
              <ResponsiveContainer>
                <BarChart
                  data={catData}
                  layout="vertical"
                  margin={{ left: 8, right: 16 }}
                  barCategoryGap={6}
                >
                  <CartesianGrid stroke={GRID} horizontal={false} />
                  <XAxis
                    type="number"
                    {...AXIS}
                    tickFormatter={(v: number) => money(toMinor(v, cur), cur, true)}
                  />
                  <YAxis type="category" dataKey="category" width={160} interval={0} {...AXIS} />
                  <Tooltip {...TOOLTIP} formatter={(v) => money(toMinor(Number(v), cur), cur)} />
                  <Bar dataKey="amount" name="Spend" fill={SERIES[1]} radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState title="Nothing paid yet" />
          )}
        </Card>
      </div>

      {/* Who owes whom */}
      {s && (s.owedByCompany.length || s.balances.length) ? (
        <Card className="mb-6">
          <CardHeader
            title="Who owes whom"
            description="Reimbursable spend paid personally and not yet settled, split by partner share (edit shares in Options)."
            actions={
              s.owedTotalMinor ? (
                <Button size="sm" variant="secondary" onClick={() => setSettleAll(true)}>
                  Mark all as reimbursed
                </Button>
              ) : null
            }
          />
          <div className="grid gap-6 lg:grid-cols-2">
            <TableWrap>
              <Table>
                <THead>
                  <Tr>
                    <Th>Partner</Th>
                    <Th className="text-right">Paid</Th>
                    <Th className="text-right">Share</Th>
                    <Th className="text-right">Net</Th>
                  </Tr>
                </THead>
                <tbody>
                  {s.balances.map((b) => (
                    <Tr key={b.person}>
                      <Td className="font-medium">{b.person}</Td>
                      <Td className="text-right tabular-nums">{money(b.paidMinor, cur)}</Td>
                      <Td className="text-right tabular-nums">{money(b.shareMinor, cur)}</Td>
                      <Td
                        className={`text-right font-semibold tabular-nums ${b.netMinor > 0 ? 'text-success' : b.netMinor < 0 ? 'text-danger' : ''}`}
                      >
                        {b.netMinor > 0 ? '+' : ''}
                        {money(b.netMinor, cur)}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
            <div>
              <p className="mb-2 text-small font-medium text-ink">To square up</p>
              {s.transfers.length ? (
                <ul className="space-y-2">
                  {s.transfers.map((t) => (
                    <li
                      key={`${t.from}-${t.to}`}
                      className="flex items-center gap-2 rounded-card border border-aqua-400/50 bg-mint-200/30 px-3 py-2.5 text-small"
                    >
                      <strong>{t.from}</strong>
                      <ArrowRight className="size-4 text-ink-muted" aria-hidden />
                      <strong>{t.to}</strong>
                      <span className="ml-auto font-heading font-semibold">
                        {money(t.amountMinor, cur)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-small text-ink-muted">Everyone is square.</p>
              )}
              <p className="mt-3 text-caption text-ink-muted">
                Or the company pays back {money(s.owedTotalMinor, cur)} once it has funds:{' '}
                {s.owedByCompany.map((b) => `${b.key} ${money(b.amountMinor, cur)}`).join(' · ')}
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      {/* List */}
      <Card>
        <CardHeader
          title="All expenses"
          description={
            list.data
              ? `${list.data.total} matching · ${list.data.totals.map((t) => money(t.amountMinor, t.currency)).join(' + ') || money(0, cur)}`
              : undefined
          }
          actions={
            selected.size ? (
              <>
                <Button size="sm" variant="secondary" onClick={() => settle([...selected])}>
                  Mark {selected.size} reimbursed
                </Button>
                <Button size="sm" variant="ghost" onClick={() => settle([...selected], false)}>
                  Reopen
                </Button>
              </>
            ) : null
          }
        />
        {list.isLoading ? (
          <LoadingBlock />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : !items.length ? (
          <EmptyState title="No expenses yet">Add one, or import the CSV log.</EmptyState>
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <Tr>
                  <Th className="w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all reimbursable"
                      className="accent-teal-700"
                      checked={settleable.length > 0 && settleable.every((e) => selected.has(e.id))}
                      onChange={(ev) =>
                        setSelected(
                          ev.target.checked ? new Set(settleable.map((e) => e.id)) : new Set(),
                        )
                      }
                    />
                  </Th>
                  <Th>Date</Th>
                  <Th>Item</Th>
                  <Th>Category</Th>
                  <Th>Paid by</Th>
                  <Th className="text-right">Amount</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Actions</Th>
                </Tr>
              </THead>
              <tbody>
                {items.map((e) => (
                  <Tr key={e.id}>
                    <Td>
                      {e.status === 'PAID' && e.reimbursable ? (
                        <input
                          type="checkbox"
                          aria-label={`Select ${e.item}`}
                          className="accent-teal-700"
                          checked={selected.has(e.id)}
                          onChange={(ev) => {
                            const n = new Set(selected);
                            if (ev.target.checked) n.add(e.id);
                            else n.delete(e.id);
                            setSelected(n);
                          }}
                        />
                      ) : null}
                    </Td>
                    <Td className="whitespace-nowrap">{fmtDate(e.date)}</Td>
                    <Td>
                      <p className="font-medium text-ink">{e.item}</p>
                      {e.vendor ? <p className="text-caption text-ink-muted">{e.vendor}</p> : null}
                    </Td>
                    <Td>{e.category}</Td>
                    <Td>
                      {e.paidBy ?? '—'}
                      {e.paymentMode ? (
                        <span className="text-caption text-ink-muted"> · {e.paymentMode}</span>
                      ) : null}
                    </Td>
                    <Td className="text-right font-semibold tabular-nums">
                      {money(e.amountMinor, e.currency)}
                    </Td>
                    <Td>
                      {e.status === 'PENDING' ? (
                        <Badge tone="warning">
                          Pending{e.dueDate ? ` · due ${fmtDate(e.dueDate)}` : ''}
                        </Badge>
                      ) : !e.reimbursable ? (
                        <Badge tone="neutral">Paid</Badge>
                      ) : e.settledAt ? (
                        <Badge tone="success">Reimbursed</Badge>
                      ) : (
                        <Badge tone="mint">Owed back</Badge>
                      )}
                    </Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-1">
                        {e.status === 'PENDING' ? (
                          <Button size="sm" variant="secondary" onClick={() => setPaying(e)}>
                            Mark as paid
                          </Button>
                        ) : null}
                        {e.receipt ? (
                          <Button
                            size="iconSm"
                            variant="ghost"
                            aria-label="Open receipt"
                            onClick={() => openReceipt(e.id)}
                          >
                            <FileText className="size-4" />
                          </Button>
                        ) : null}
                        <Button
                          size="iconSm"
                          variant="ghost"
                          aria-label={`Edit ${e.item}`}
                          onClick={() => open(e)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          size="iconSm"
                          variant="ghost"
                          aria-label={`Delete ${e.item}`}
                          onClick={() => setDeleting(e)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
        {list.data && list.data.total > list.data.pageSize ? (
          <div className="mt-4 flex items-center justify-end gap-2 text-small">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <span className="text-ink-muted">
              Page {page} of {Math.ceil(list.data.total / list.data.pageSize)}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={page * list.data.pageSize >= list.data.total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        ) : null}
      </Card>

      {formOpen ? (
        <ExpenseForm
          key={editing?.id ?? 'new'}
          open
          onOpenChange={setFormOpen}
          expense={editing}
          options={options.data}
          onSaved={refresh}
        />
      ) : null}
      {paying ? (
        <MarkPaidDialog
          key={paying.id}
          expense={paying}
          options={options.data}
          onClose={() => setPaying(null)}
          onSaved={refresh}
        />
      ) : null}
      {importOpen ? <ImportDialog open onOpenChange={setImportOpen} onDone={refresh} /> : null}
      <OptionsDialog open={optionsOpen} onOpenChange={setOptionsOpen} options={options.data} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title="Delete this expense?"
        description={
          deleting
            ? `${deleting.item} · ${money(deleting.amountMinor, deleting.currency)}. It disappears from totals; its edit history is kept.`
            : undefined
        }
        confirmLabel="Delete"
        danger
        onConfirm={async () => {
          if (!deleting) return;
          await expensesApi.remove(deleting.id);
          toast.success('Expense deleted');
          setDeleting(null);
          await refresh();
        }}
      />
      <ConfirmDialog
        open={settleAll}
        onOpenChange={setSettleAll}
        title="Mark everything owed as reimbursed?"
        description={
          s
            ? `${money(s.owedTotalMinor, cur)} across the current filters will be marked as paid back. You can reopen rows later.`
            : undefined
        }
        reasonLabel="Note (kept in the edit history)"
        confirmLabel="Mark reimbursed"
        onConfirm={settleEverythingOwed}
      />
    </>
  );
}
