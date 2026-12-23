import type { AnalyticsOverview } from '@dd/shared';
import { Text } from '../../../components/ui';
import { money, num } from '../../format';
import { Bars, Empty, LineChart, Note, Section, Stats } from '../../kit';
import { CONSENT_NOTE, dayLabel, pctLabel } from './helpers';

export function Overview({ data }: { data: AnalyticsOverview }) {
  const { totals, funnel, daily } = data;
  const step = (k: string) => funnel.find((s) => s.key === k);
  const ofVisitors = (k: string, otherwise: string) =>
    totals.visitors ? `${pctLabel(step(k)?.ratePct)} of visitors` : otherwise;
  const labels = daily.map((d) => dayLabel(d.date));
  return (
    <>
      {totals.events === 0 ? (
        <Section>
          <Empty title="No events in this period yet" body={CONSENT_NOTE} />
        </Section>
      ) : null}
      <Stats
        items={[
          {
            label: 'Visitors',
            value: num(totals.visitors),
            note: `${num(totals.pageViews)} page views (consented)`,
          },
          { label: 'Sessions', value: num(totals.sessions), note: `${num(totals.events)} events` },
          {
            label: 'Sign-ups',
            value: num(step('signups')?.count ?? 0),
            note: ofVisitors('signups', 'New accounts'),
          },
          {
            label: 'Paid orders',
            value: num(step('paid')?.count ?? 0),
            note: ofVisitors('paid', 'Captured case payments'),
          },
          ...(totals.revenue.length
            ? totals.revenue.map((r) => ({
                label: `Revenue (${r.currency})`,
                value: money(r.valueMinor, r.currency),
                note: 'Captured payments',
              }))
            : [{ label: 'Revenue', value: '—', note: 'No captured payments' }]),
        ]}
      />
      <Section
        title="Conversion funnel"
        description="Distinct visitors, new accounts, first orders, approved designs, paid."
      >
        {funnel.every((s) => s.count === 0) ? (
          <Empty title="Nothing to show yet" body={CONSENT_NOTE} />
        ) : (
          <>
            <Bars
              format={num}
              data={funnel.map((s, i) => ({
                label: `${i + 1}. ${s.label}`,
                value: s.count,
                note: i
                  ? `${pctLabel(s.ratePct)}${s.dropOffPct > 0 ? ` (-${pctLabel(s.dropOffPct)})` : ''}`
                  : undefined,
              }))}
            />
            <Note>Percent of visitors. In brackets: the drop-off from the previous step.</Note>
          </>
        )}
      </Section>
      <Section title="Daily trend">
        {daily.length ? (
          <>
            <Text variant="small" weight="600">
              Visitors
            </Text>
            <LineChart
              labels={labels}
              format={num}
              series={[{ name: 'Visitors', values: daily.map((d) => d.visitors) }]}
            />
            <Text variant="small" weight="600">
              Conversions
            </Text>
            <LineChart
              labels={labels}
              format={num}
              series={[
                { name: 'Sign-ups', values: daily.map((d) => d.signups) },
                { name: 'Orders', values: daily.map((d) => d.orders) },
                { name: 'Paid', values: daily.map((d) => d.paid) },
              ]}
            />
          </>
        ) : (
          <Empty title="Nothing to show yet" />
        )}
      </Section>
    </>
  );
}
