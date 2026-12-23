import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { DashboardKpis } from '@dd/shared';
import { Button, Text } from '../../components/ui';
import { color, spacing } from '../../theme';
import { useCan } from '../AdminAuthProvider';
import { money, titleCase } from '../format';
import { AdminPage, Bars, Empty, LineChart, Loaded, Pills, SERIES, Section, Stats } from '../kit';
import { adminApi } from '../session';
import { useAdminNav } from '../useAdminNav';
import { usePoll } from './cases/hooks';
import { Meter } from './designers/Meter';

type Days = '7' | '14' | '30';
const WINDOWS: { value: Days; label: string }[] = [
  { value: '7', label: '7 days' },
  { value: '14', label: '14 days' },
  { value: '30', label: '30 days' },
];

export function OverviewScreen() {
  const [days, setDays] = useState<Days>('14');
  const refetchInterval = usePoll(60_000);
  const q = useQuery({
    queryKey: ['admin', 'kpis', Number(days)],
    queryFn: () => adminApi().admin.dashboard({ days: Number(days) }),
    refetchInterval,
  });
  return (
    <AdminPage
      title="Overview"
      onRefresh={() => q.refetch()}
      below={<Pills options={WINDOWS} value={days} onChange={setDays} />}
    >
      <Loaded query={q}>{(k) => <Dashboard k={k} days={days} />}</Loaded>
    </AdminPage>
  );
}

function Dashboard({ k, days }: { k: DashboardKpis; days: Days }) {
  const nav = useAdminNav();
  const canCases = useCan('case.view.all');
  const canPay = useCan(['payment.verify', 'payment.view', 'refund.issue']);
  const canDesigners = useCan(['case.assign', 'user.manage']);
  const [picked, setPicked] = useState<string | null>(null);

  const currencies = [...new Set(k.revenueByDay.map((r) => r.currency))];
  const cur = picked && currencies.includes(picked) ? picked : (currencies[0] ?? 'USD');
  const revenue = k.revenueByDay.filter((r) => r.currency === cur);
  const total = revenue.reduce((a, r) => a + r.amountMinor, 0);
  const statuses = k.casesByStatus.filter((s) => s.count > 0);
  const open = k.casesByStatus.reduce((a, s) => a + s.count, 0);

  return (
    <>
      <Stats
        items={[
          {
            label: 'Open cases',
            value: String(open),
            onPress: canCases ? () => nav.navigate('Cases') : undefined,
          },
          {
            label: 'SLA at risk',
            value: String(k.sla.atRisk),
            note: `${k.sla.breached} breached · ${k.sla.paused} paused`,
            warn: k.sla.atRisk > 0,
          },
          {
            label: `Revenue · ${days} days`,
            value: money(total, cur),
            note: currencies.length > 1 ? `Showing ${cur}` : undefined,
          },
          {
            label: 'Bank transfers to verify',
            value: String(k.pendingBankTransfers),
            note: canPay ? 'Open queue' : undefined,
            warn: k.pendingBankTransfers > 0,
            onPress: canPay ? () => nav.navigate('Payments') : undefined,
          },
        ]}
      />
      <Section
        title="Revenue per day"
        description="Captured payments, by currency (never summed across currencies)."
      >
        {currencies.length > 1 ? (
          <Pills
            options={currencies.map((c) => ({ value: c, label: c }))}
            value={cur}
            onChange={setPicked}
          />
        ) : null}
        {revenue.length ? (
          <LineChart
            labels={revenue.map((r) => r.day.slice(5))}
            series={[{ name: cur, values: revenue.map((r) => r.amountMinor) }]}
            format={(n) => money(n, cur)}
          />
        ) : (
          <Empty title="No revenue in this window" />
        )}
      </Section>
      <Section
        title="Cases by status"
        description="Every open case, from submitted to awaiting payment."
      >
        {statuses.length ? (
          <Bars data={statuses.map((s) => ({ label: titleCase(s.status), value: s.count }))} />
        ) : (
          <Empty title="No open cases" />
        )}
      </Section>
      <Section title="SLA health">
        <Bars
          hue={SERIES[2]}
          data={[
            { label: 'On track', value: k.sla.onTrack },
            { label: 'At risk', value: k.sla.atRisk },
            { label: 'Breached', value: k.sla.breached },
            { label: 'Paused', value: k.sla.paused },
          ]}
        />
      </Section>
      <Section
        title="Designer utilisation"
        description="Active cases vs. each designer's maximum."
        action={
          canDesigners ? (
            <Button
              label="Manage"
              size="md"
              variant="ghost"
              onPress={() => nav.navigate('Designers')}
            />
          ) : null
        }
      >
        {k.designerUtilisation.length ? (
          k.designerUtilisation.map((d) => {
            const pct = d.utilisationBps / 100;
            const name = d.name ?? d.userId;
            return (
              <View key={d.userId} style={styles.designer}>
                <Text variant="body" weight="600">
                  {name}
                </Text>
                <Text variant="small" color={color.inkMuted}>
                  {`${d.activeCases}/${d.maxActiveCases} · ${Math.round(pct)}% · ${d.completedLast7d} done in 7 days`}
                </Text>
                <Meter
                  value={d.activeCases}
                  max={d.maxActiveCases}
                  tone={pct >= 100 ? 'danger' : pct >= 80 ? 'warning' : 'brand'}
                  label={`${name} utilisation`}
                />
              </View>
            );
          })
        ) : (
          <Empty title="No designers set up" />
        )}
      </Section>
    </>
  );
}

const styles = StyleSheet.create({ designer: { gap: spacing[1] } });
