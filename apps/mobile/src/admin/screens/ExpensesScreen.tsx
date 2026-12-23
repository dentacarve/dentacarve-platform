import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Square, SquareCheckBig } from 'lucide-react-native';
import type { ExpenseDto, ExpenseFilter } from '@dd/shared';
import { Button, IconButton } from '../../components/ui';
import { color, HIT, spacing } from '../../theme';
import { isoDay, money } from '../format';
import {
  Actions,
  AdminListPage,
  AdminPage,
  ConfirmSheet,
  DateRange,
  Note,
  type Option,
  Pills,
  RowCard,
  SearchField,
  SelectField,
  Sheet,
  useAction,
} from '../kit';
import { EXPENSES, expensesApi, optionList } from './expenses/api';
import { ExpenseForm } from './expenses/ExpenseForm';
import { day, expenseChip, ExpenseSheet } from './expenses/ExpenseSheet';
import { ImportSheet } from './expenses/ImportSheet';
import { OptionsSheet } from './expenses/OptionsSheet';
import { ExpenseSummaryView } from './expenses/Summary';
import { useDebounced } from './finance/hooks';

type Tab = 'summary' | 'list';
const TABS: Option<Tab>[] = [
  { value: 'summary', label: 'Summary' },
  { value: 'list', label: 'All expenses' },
];

type StatusView = 'all' | 'paid' | 'pending' | 'owed' | 'settled';
const STATUS_VIEWS: Option<StatusView>[] = [
  { value: 'all', label: 'All' },
  { value: 'paid', label: 'Paid' },
  { value: 'pending', label: 'Pending (not paid yet)' },
  { value: 'owed', label: 'Reimbursable, not settled' },
  { value: 'settled', label: 'Settled' },
];
const STATUS_FILTER: Record<StatusView, Partial<ExpenseFilter>> = {
  all: {},
  paid: { status: 'PAID' },
  pending: { status: 'PENDING' },
  owed: { status: 'PAID', reimbursable: 'true', settled: 'false' },
  settled: { settled: 'true' },
};

const NO_FILTERS = {
  from: '',
  to: '',
  category: '',
  paidBy: '',
  currency: '',
  view: 'all' as StatusView,
};

const canSettle = (e: ExpenseDto) => e.status === 'PAID' && e.reimbursable;

/** Each currency on its own: amounts in different currencies are never added up. */
function totalsOf(rows: Iterable<ExpenseDto>): string {
  const sums = new Map<string, number>();
  for (const e of rows) sums.set(e.currency, (sums.get(e.currency) ?? 0) + e.amountMinor);
  return [...sums].map(([cur, minor]) => money(minor, cur)).join(' and ');
}

/** The founders' ledger: what was paid, what is committed, and who owes whom. */
export function ExpensesScreen() {
  const qc = useQueryClient();
  const { run, busy } = useAction();
  const [tab, setTab] = useState<Tab>('summary');
  const [f, setF] = useState(NO_FILTERS);
  const [text, setText] = useState('');
  const search = useDebounced(text.trim());
  const [selected, setSelected] = useState<ReadonlyMap<string, ExpenseDto>>(new Map());
  const [settling, setSettling] = useState<boolean | null>(null);
  const [sheet, setSheet] = useState<'filters' | 'options' | 'import' | 'add' | null>(null);
  const [open, setOpen] = useState<ExpenseDto | null>(null);

  const summaryFilter: ExpenseFilter = {
    from: f.from || undefined,
    to: f.to || undefined,
    category: f.category || undefined,
    paidBy: f.paidBy || undefined,
    currency: f.currency || undefined,
    q: search || undefined,
  };
  const filter: ExpenseFilter = { ...summaryFilter, ...STATUS_FILTER[f.view] };

  const options = useQuery({
    queryKey: [...EXPENSES, 'options'],
    queryFn: expensesApi.options,
  });
  const list = useInfiniteQuery({
    queryKey: [...EXPENSES, 'list', filter],
    queryFn: ({ pageParam }) => expensesApi.list({ ...filter, page: pageParam, pageSize: 50 }),
    initialPageParam: 1,
    getNextPageParam: (p) => (p.page * p.pageSize < p.total ? p.page + 1 : undefined),
    enabled: tab === 'list',
  });
  // Only for the currency choices, which stay the same whichever currency is picked.
  const known = useQuery({
    queryKey: [...EXPENSES, 'summary', {}],
    queryFn: () => expensesApi.summary({}),
    enabled: sheet === 'filters',
  });

  const change = (patch: Partial<typeof f>) => {
    setF((x) => ({ ...x, ...patch }));
    setSelected(new Map());
  };
  const active =
    (f.from || f.to ? 1 : 0) +
    [f.category, f.paidBy, f.currency].filter(Boolean).length +
    (f.view === 'all' ? 0 : 1);
  const toggle = (e: ExpenseDto) =>
    setSelected((s) => {
      const next = new Map(s);
      if (!next.delete(e.id)) next.set(e.id, e);
      return next;
    });
  const loaded = list.data?.pages.flatMap((p) => p.items) ?? [];
  const settleable = loaded.filter((e) => canSettle(e) && !e.settledAt);
  const first = list.data?.pages[0];

  const head = {
    title: 'Expenses',
    subtitle: 'What we paid, what is committed, and who owes whom',
    right: (
      <IconButton
        label="Add expense"
        icon={<Plus size={22} color={color.primary} />}
        onPress={() => setSheet('add')}
      />
    ),
    below: (
      <>
        <Pills options={TABS} value={tab} onChange={setTab} />
        <SearchField
          placeholder="Search item, vendor, notes"
          value={text}
          maxLength={200}
          onChangeText={(t) => {
            setText(t);
            setSelected(new Map());
          }}
        />
        {tab === 'list' && selected.size ? (
          <Actions>
            <Button
              label={`Mark ${selected.size} reimbursed`}
              size="md"
              onPress={() => setSettling(true)}
            />
            <Button label="Reopen" size="md" variant="ghost" onPress={() => setSettling(false)} />
            <Button
              label="Clear"
              size="md"
              variant="ghost"
              onPress={() => setSelected(new Map())}
            />
          </Actions>
        ) : null}
      </>
    ),
  };
  const tools = (
    <Actions>
      <Button
        label={active ? `Filters (${active})` : 'Filters'}
        size="md"
        variant="ghost"
        onPress={() => setSheet('filters')}
      />
      <Button label="Options" size="md" variant="ghost" onPress={() => setSheet('options')} />
      <Button label="Import CSV" size="md" variant="ghost" onPress={() => setSheet('import')} />
      <Button
        label="Export CSV"
        size="md"
        variant="ghost"
        loading={busy === 'export'}
        onPress={() => void run('export', () => expensesApi.exportCsv(filter, isoDay(new Date())))}
      />
    </Actions>
  );

  return (
    <>
      {tab === 'summary' ? (
        <AdminPage {...head} onRefresh={() => qc.invalidateQueries({ queryKey: EXPENSES })}>
          {tools}
          <ExpenseSummaryView filter={summaryFilter} options={options.data} />
        </AdminPage>
      ) : (
        <AdminListPage
          {...head}
          query={list}
          keyOf={(e) => e.id}
          empty={active || search ? 'Nothing matches' : 'No expenses yet'}
          emptyBody={active || search ? undefined : 'Add one, or import the CSV log.'}
          top={
            <>
              {tools}
              {first ? (
                <Note>
                  {[
                    `${first.total} matching`,
                    ...first.totals.map((t) => money(t.amountMinor, t.currency)),
                  ].join(' · ')}
                </Note>
              ) : null}
              {settleable.length ? (
                <Actions>
                  <Button
                    label={`Select ${settleable.length} owed back`}
                    size="md"
                    variant="ghost"
                    onPress={() => setSelected(new Map(settleable.map((e) => [e.id, e])))}
                  />
                </Actions>
              ) : null}
            </>
          }
          renderItem={(e) => (
            <RowCard
              icon={
                canSettle(e) ? (
                  <Tick label={e.item} on={selected.has(e.id)} onPress={() => toggle(e)} />
                ) : undefined
              }
              title={e.item}
              subtitle={[e.category, e.vendor].filter(Boolean).join(' · ')}
              meta={[
                day(e.date),
                e.paidBy,
                e.paymentMode,
                e.status === 'PENDING' && e.dueDate ? `due ${day(e.dueDate)}` : null,
                e.receipt ? 'receipt' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              value={money(e.amountMinor, e.currency)}
              chip={expenseChip(e)}
              onPress={() => setOpen(e)}
            />
          )}
        />
      )}

      {open ? (
        <ExpenseSheet
          key={open.id}
          row={open}
          options={options.data}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {sheet === 'add' ? (
        <ExpenseForm expense={null} options={options.data} onClose={() => setSheet(null)} />
      ) : null}
      {sheet === 'import' ? <ImportSheet onClose={() => setSheet(null)} /> : null}
      {sheet === 'options' ? <OptionsSheet query={options} onClose={() => setSheet(null)} /> : null}
      <Sheet
        open={sheet === 'filters'}
        onClose={() => setSheet(null)}
        title="Filters"
        footer={
          <View style={styles.pair}>
            <Button
              label="Clear"
              size="md"
              variant="ghost"
              style={styles.flex}
              disabled={!active}
              onPress={() => change(NO_FILTERS)}
            />
            <Button label="Done" size="md" style={styles.flex} onPress={() => setSheet(null)} />
          </View>
        }
      >
        <DateRange from={f.from} to={f.to} clearable onChange={change} />
        <SelectField
          label="Category"
          value={f.category}
          placeholder="All categories"
          options={[
            { value: '', label: 'All categories' },
            ...optionList(options.data, 'CATEGORY', f.category),
          ]}
          onChange={(category) => change({ category })}
        />
        <SelectField
          label="Paid by"
          value={f.paidBy}
          placeholder="Anyone"
          options={[
            { value: '', label: 'Anyone' },
            ...optionList(options.data, 'PAID_BY', f.paidBy),
          ]}
          onChange={(paidBy) => change({ paidBy })}
        />
        <SelectField
          label="Status (list and export)"
          value={f.view}
          options={STATUS_VIEWS}
          onChange={(view) => change({ view })}
        />
        {f.currency || (known.data?.currencies.length ?? 0) > 1 ? (
          <SelectField
            label="Currency"
            value={f.currency}
            placeholder="Any"
            options={[
              { value: '', label: 'Any' },
              ...(known.data?.currencies ?? [f.currency]).map((c) => ({ value: c, label: c })),
            ]}
            onChange={(currency) => change({ currency })}
          />
        ) : null}
      </Sheet>
      <ConfirmSheet
        open={settling !== null}
        onClose={() => setSettling(null)}
        requireReason={false}
        title={
          settling === false ? `Reopen ${selected.size}?` : `Mark ${selected.size} as reimbursed?`
        }
        description={`${totalsOf(selected.values())} ${
          settling === false ? 'will count as owed again.' : 'will be marked as paid back.'
        } Rows already in that state are left alone.`}
        confirmLabel={settling === false ? 'Reopen' : 'Mark reimbursed'}
        onConfirm={async () => {
          const settled = settling !== false;
          await run('settle', () => expensesApi.settle([...selected.keys()], settled), {
            success: settled ? 'Marked as reimbursed' : 'Reopened',
            invalidate: [EXPENSES],
            rethrow: true,
          });
          setSelected(new Map());
        }}
      />
    </>
  );
}

function Tick({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const Icon = on ? SquareCheckBig : Square;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`Select ${label}`}
      hitSlop={spacing[2]}
      style={styles.tick}
    >
      <Icon size={22} color={on ? color.accent : color.inkMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pair: { flexDirection: 'row', gap: spacing[3] },
  tick: { width: HIT - spacing[3], height: HIT, alignItems: 'center', justifyContent: 'center' },
});
