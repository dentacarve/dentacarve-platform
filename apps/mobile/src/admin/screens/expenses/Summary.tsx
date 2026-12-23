import { useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { ExpenseDto, ExpenseFilter, ExpenseOptionDto, ExpenseSummary } from '@dd/shared';
import { Button, Text } from '../../../components/ui';
import { spacing } from '../../../theme';
import { money } from '../../format';
import {
  Actions,
  Bars,
  ConfirmSheet,
  Empty,
  Loaded,
  Note,
  Row,
  Section,
  SERIES,
  Stats,
  useAction,
} from '../../kit';
import { allOwed, EXPENSES, expensesApi } from './api';
import { MarkPaidSheet } from './ExpenseForm';
import { day } from './ExpenseSheet';

const monthName = new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit' });
const month = (key: string) => monthName.format(new Date(`${key}-01T12:00:00`));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Totals, pending payments, charts and who owes whom. Always one currency at a time. */
export function ExpenseSummaryView({
  filter,
  options,
}: {
  /** Date, category, payer, search and currency. The status filter is for the list only. */
  filter: ExpenseFilter;
  options: ExpenseOptionDto[] | undefined;
}) {
  const summary = useQuery({
    queryKey: [...EXPENSES, 'summary', filter],
    queryFn: () => expensesApi.summary(filter),
  });
  const pendingFilter: ExpenseFilter = { ...filter, paidBy: undefined, status: 'PENDING' };
  const pending = useQuery({
    queryKey: [...EXPENSES, 'pending', pendingFilter],
    queryFn: () => expensesApi.list({ ...pendingFilter, pageSize: 50 }),
  });
  const [paying, setPaying] = useState<ExpenseDto | null>(null);
  return (
    <Loaded query={summary}>
      {(s) => (
        <>
          <Totals s={s} />
          {pending.isError ? (
            <Note tone="danger">Pending payments could not be loaded. Pull down to try again.</Note>
          ) : null}
          {pending.data?.items.length ? (
            <Section
              title="Pending payments"
              description="Booked or committed, not paid yet. Mark as paid once money leaves someone's account."
            >
              {pending.data.items.map((e) => (
                <View key={e.id} style={{ gap: spacing[2] }}>
                  <Row
                    title={e.item}
                    subtitle={[e.category, e.vendor].filter(Boolean).join(' · ')}
                    meta={e.dueDate ? `Due ${day(e.dueDate)}` : 'No due date'}
                    value={money(e.amountMinor, e.currency)}
                    chip={{ label: 'Pending', tone: 'warning' }}
                  />
                  <Actions>
                    <Button
                      label="Mark as paid"
                      size="md"
                      variant="ghost"
                      onPress={() => setPaying(e)}
                    />
                  </Actions>
                </View>
              ))}
              {pending.data.total > pending.data.items.length ? (
                <Note>
                  {`Showing ${pending.data.items.length} of ${pending.data.total}. The rest are in the list under Pending.`}
                </Note>
              ) : null}
            </Section>
          ) : null}
          <Section title="Spend by month" description={`Paid expenses, ${s.currency}`}>
            {s.byMonth.length ? (
              <Bars
                data={s.byMonth.map((b) => ({ label: month(b.key), value: b.amountMinor }))}
                format={(n) => money(n, s.currency, true)}
              />
            ) : (
              <Empty title="Nothing paid yet" />
            )}
          </Section>
          <Section title="Spend by category" description={`Paid expenses, ${s.currency}`}>
            {s.byCategory.length ? (
              <Bars
                data={s.byCategory.map((b) => ({ label: b.key, value: b.amountMinor }))}
                format={(n) => money(n, s.currency, true)}
                hue={SERIES[1]}
              />
            ) : (
              <Empty title="Nothing paid yet" />
            )}
          </Section>
          <Owed s={s} filter={filter} options={options} />
          {paying ? (
            <MarkPaidSheet
              key={paying.id}
              expense={paying}
              options={options}
              onClose={() => setPaying(null)}
            />
          ) : null}
        </>
      )}
    </Loaded>
  );
}

function Totals({ s }: { s: ExpenseSummary }) {
  const others = s.currencies.filter((c) => c !== s.currency);
  return (
    <>
      <Stats
        items={[
          {
            label: 'Paid so far',
            value: money(s.totalMinor, s.currency),
            note: plural(s.count, 'expense'),
          },
          {
            label: 'Pending (committed, unpaid)',
            value: money(s.pendingMinor, s.currency),
            note: `${plural(s.pendingCount, 'item')} · total with pending ${money(s.totalMinor + s.pendingMinor, s.currency)}`,
            warn: s.pendingMinor > 0,
          },
          {
            label: 'Owed to partners',
            value: money(s.owedTotalMinor, s.currency),
            note: 'Reimbursable, paid personally, not settled',
          },
          {
            label: 'Paid from company account',
            value: money(s.companyPaidMinor, s.currency),
          },
        ]}
      />
      {others.length ? (
        <Note>
          {`Totals are in ${s.currency} only. Also present: ${others.join(', ')}. Choose a currency in Filters to see them.`}
        </Note>
      ) : null}
    </>
  );
}

function Owed({
  s,
  filter,
  options,
}: {
  s: ExpenseSummary;
  filter: ExpenseFilter;
  options: ExpenseOptionDto[] | undefined;
}) {
  const [asking, setAsking] = useState(false);
  const { run } = useAction();
  const cur = s.currency;
  if (!s.owedByCompany.length && !s.balances.length) return null;

  const settleAll = async (note: string) => {
    if (!options) throw new Error('The list of payers has not loaded yet. Try again.');
    const rows = await allOwed(filter, cur, options);
    const total = rows.reduce((sum, e) => sum + e.amountMinor, 0);
    if (total !== s.owedTotalMinor)
      throw new Error(
        `Nothing was changed: ${money(total, cur)} is owed now, not ${money(s.owedTotalMinor, cur)}. Close this and pull down to refresh.`,
      );
    const ids = rows.map((e) => e.id);
    await run('settle', () => expensesApi.settle(ids, true, note), {
      success: `${ids.length} marked as reimbursed`,
      invalidate: [EXPENSES],
      rethrow: true,
    });
  };

  return (
    <Section
      title="Who owes whom"
      description="Reimbursable spend paid personally and not yet settled, split by partner share (edit shares in Options)."
    >
      {s.balances.map((b) => (
        <Row
          key={b.person}
          title={b.person}
          subtitle={`Paid ${money(b.paidMinor, cur)} · share ${money(b.shareMinor, cur)}`}
          value={`${b.netMinor > 0 ? '+' : ''}${money(b.netMinor, cur)}`}
          chip={
            b.netMinor > 0
              ? { label: 'Is owed', tone: 'success' }
              : b.netMinor < 0
                ? { label: 'Owes', tone: 'danger' }
                : { label: 'Square' }
          }
        />
      ))}
      <View style={{ gap: spacing[1] }}>
        <Text variant="body" weight="700" accessibilityRole="header">
          To square up
        </Text>
        {s.transfers.map((t) => (
          <Row
            key={`${t.from}-${t.to}`}
            title={`${t.from} → ${t.to}`}
            value={money(t.amountMinor, cur)}
          />
        ))}
        {!s.transfers.length ? <Note>Everyone is square.</Note> : null}
      </View>
      {s.owedByCompany.length ? (
        <Note>
          {`Or the company pays back ${money(s.owedTotalMinor, cur)} once it has funds: ${s.owedByCompany
            .map((b) => `${b.key} ${money(b.amountMinor, cur)}`)
            .join(' · ')}`}
        </Note>
      ) : null}
      {s.owedTotalMinor > 0 ? (
        <Button
          label="Mark all as reimbursed"
          size="md"
          variant="ghost"
          onPress={() => setAsking(true)}
        />
      ) : null}
      <ConfirmSheet
        open={asking}
        onClose={() => setAsking(false)}
        title="Mark everything owed as reimbursed?"
        description={`${money(s.owedTotalMinor, cur)} across the current filters will be marked as paid back. You can reopen rows later.`}
        reasonLabel="Note (kept in the edit history)"
        confirmLabel="Mark reimbursed"
        onConfirm={settleAll}
      />
    </Section>
  );
}
