'use client';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AXIS, GRID, SERIES, TOOLTIP, LEGEND } from '@/components/charts/theme';
import { PageHeader } from '@/components/shell/page-header';
import { Card, CardHeader, Meter, StatCard } from '@/components/ui/card';
import { ErrorState, LoadingBlock, StubBadge, EmptyState } from '@/components/ui/states';
import { Segmented } from '@/components/ui/tabs';
import { admin } from '@/lib/api/adapter';
import { money, titleCase, toMajor, toMinor } from '@/lib/format';

export function Overview() {
  const [days, setDays] = useState<'7' | '14' | '30'>('14');
  const q = useQuery({
    queryKey: ['kpis', days],
    queryFn: () => admin.kpis(Number(days)),
    refetchInterval: 60_000,
  });
  const k = q.data?.data;

  const currencies = useMemo(
    () => [...new Set((k?.revenueByDay ?? []).map((r) => r.currency))],
    [k],
  );
  const [currency, setCurrency] = useState<string | null>(null);
  const cur = currency ?? currencies[0] ?? 'USD';
  const revenue = useMemo(
    () =>
      (k?.revenueByDay ?? [])
        .filter((r) => r.currency === cur)
        .map((r) => ({ day: r.day.slice(5), amount: toMajor(r.amountMinor, cur) })),
    [k, cur],
  );
  const statuses = (k?.casesByStatus ?? [])
    .filter((s) => s.count > 0)
    .map((s) => ({ status: titleCase(s.status), count: s.count }));
  const active = (k?.casesByStatus ?? []).reduce((a, b) => a + b.count, 0);
  const total = revenue.reduce((a, b) => a + b.amount, 0);

  return (
    <>
      <PageHeader
        eyebrow="Admin console · Operations"
        title="Overview"
        actions={
          <Segmented
            label="Window"
            value={days}
            onChange={setDays}
            options={[
              { value: '7', label: '7 days' },
              { value: '14', label: '14 days' },
              { value: '30', label: '30 days' },
            ]}
          />
        }
      />
      {q.isPending ? (
        <LoadingBlock rows={8} />
      ) : q.isError || !k ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <>
          <div className="relative mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Open cases"
              value={String(active)}
              badge={<StubBadge show={q.data?.source === 'stub'} />}
            />
            <StatCard
              label="SLA at risk"
              value={String(k.sla.atRisk)}
              tone={k.sla.atRisk ? 'warning' : 'default'}
              hint={`${k.sla.breached} breached · ${k.sla.paused} paused`}
            />
            <StatCard
              label={`Revenue · ${days} days`}
              value={money(toMinor(total, cur), cur)}
              hint={currencies.length > 1 ? `Showing ${cur}` : undefined}
            />
            <StatCard
              label="Bank transfers to verify"
              value={String(k.pendingBankTransfers)}
              tone={k.pendingBankTransfers ? 'warning' : 'default'}
              hint={
                <Link href="/admin/payments" className="font-semibold text-link underline">
                  Open queue
                </Link>
              }
            />
          </div>
          <div className="grid gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader
                title="Revenue per day"
                description="Captured payments, by currency (never summed across currencies)."
                actions={
                  currencies.length > 1 ? (
                    <Segmented
                      label="Currency"
                      value={cur}
                      onChange={setCurrency}
                      options={currencies.map((c) => ({ value: c, label: c }))}
                    />
                  ) : null
                }
              />
              {revenue.length === 0 ? (
                <EmptyState title="No revenue in this window" />
              ) : (
                <div className="h-72" role="img" aria-label={`Revenue per day in ${cur}`}>
                  <ResponsiveContainer>
                    <LineChart data={revenue} margin={{ left: 8, right: 8, top: 8 }}>
                      <CartesianGrid stroke={GRID} vertical={false} />
                      <XAxis dataKey="day" {...AXIS} />
                      <YAxis
                        {...AXIS}
                        width={70}
                        tickFormatter={(v: number) => money(toMinor(v, cur), cur, true)}
                      />
                      <Tooltip
                        {...TOOLTIP}
                        formatter={(v) => money(toMinor(Number(v), cur), cur)}
                      />
                      <Line
                        type="monotone"
                        dataKey="amount"
                        name={cur}
                        stroke={SERIES[0]}
                        strokeWidth={2.5}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
            <Card>
              <CardHeader
                title="Cases by status"
                description="Every open case, from submitted to awaiting payment."
              />
              {statuses.length === 0 ? (
                <EmptyState title="No open cases" />
              ) : (
                <div
                  role="img"
                  aria-label={`Cases by status: ${statuses.map((s) => `${s.status} ${s.count}`).join(', ')}`}
                  // One row per status (28 px each) so every label fits — recharts drops alternate
                  // category ticks when rows are tighter than the label height.
                  style={{ height: Math.max(180, statuses.length * 30 + 40) }}
                >
                  <ResponsiveContainer>
                    <BarChart
                      data={statuses}
                      layout="vertical"
                      margin={{ left: 8, right: 16 }}
                      barCategoryGap={6}
                    >
                      <CartesianGrid stroke={GRID} horizontal={false} />
                      <XAxis type="number" allowDecimals={false} {...AXIS} />
                      <YAxis type="category" dataKey="status" width={170} interval={0} {...AXIS} />
                      <Tooltip {...TOOLTIP} />
                      <Bar dataKey="count" name="Cases" fill={SERIES[0]} radius={[0, 8, 8, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
            <Card>
              <CardHeader title="SLA health" />
              <div className="h-56" role="img" aria-label="SLA health">
                <ResponsiveContainer>
                  <BarChart
                    data={[
                      { name: 'On track', n: k.sla.onTrack },
                      { name: 'At risk', n: k.sla.atRisk },
                      { name: 'Breached', n: k.sla.breached },
                      { name: 'Paused', n: k.sla.paused },
                    ]}
                  >
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis dataKey="name" {...AXIS} />
                    <YAxis allowDecimals={false} {...AXIS} />
                    <Tooltip {...TOOLTIP} />
                    <Legend {...LEGEND} />
                    <Bar dataKey="n" name="Cases" fill={SERIES[2]} radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <CardHeader
                title="Designer utilisation"
                description="Active cases vs. each designer's maximum."
                actions={
                  <Link
                    href="/admin/designers"
                    className="text-small font-semibold text-link underline"
                  >
                    Manage
                  </Link>
                }
              />
              {k.designerUtilisation.length === 0 ? (
                <EmptyState title="No designers set up" />
              ) : (
                <ul className="flex flex-col gap-3">
                  {k.designerUtilisation.map((d) => {
                    const pct = d.utilisationBps / 100;
                    return (
                      <li key={d.userId}>
                        <div className="mb-1 flex justify-between text-small">
                          <span className="font-semibold">{d.name ?? d.userId}</span>
                          <span className="text-ink-muted">
                            {d.activeCases}/{d.maxActiveCases} · {Math.round(pct)}% ·{' '}
                            {d.completedLast7d} done in 7 days
                          </span>
                        </div>
                        <Meter
                          value={d.activeCases}
                          max={d.maxActiveCases || 1}
                          tone={pct >= 100 ? 'danger' : pct >= 80 ? 'warning' : 'brand'}
                          label={`${d.name} utilisation`}
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  );
}
