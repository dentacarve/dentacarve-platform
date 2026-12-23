'use client';
/**
 * Admin analytics (the earlier app app/(admin)/admin/analytics pattern: headline funnel,
 * daily trend, acquisition and an events explorer on one page). Data comes
 * from the first-party event layer (/v1/admin/analytics/*); conversions after
 * "visitors" are server events, so they count even without cookie consent.
 */
import type {
  AnalyticsAcquisition,
  AnalyticsOverview,
  AnalyticsRangeQuery,
  AnalyticsTop,
} from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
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
import { AXIS, GRID, SERIES, TOOLTIP } from '@/components/charts/theme';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, StatCard } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock, Skeleton } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { api } from '@/lib/api/client';
import { money } from '@/lib/format';
import { EventsExplorer } from './events-explorer';
import {
  CONSENT_NOTE,
  dayLabel,
  lastDays,
  matchingPreset,
  pctLabel,
  RANGE_PRESETS,
  signupsBySource,
  touchComparison,
} from './helpers';

type Platform = NonNullable<AnalyticsRangeQuery['platform']>;
const nf = new Intl.NumberFormat('en-US');
const num = (v: number) => nf.format(v);

export function Analytics() {
  const [range, setRange] = useState(() => lastDays(30));
  const [platform, setPlatform] = useState<Platform | ''>('');
  const q: AnalyticsRangeQuery = { ...range, ...(platform ? { platform } : {}) };
  const valid = !!range.from && !!range.to && range.from <= range.to;

  const overview = useQuery({
    queryKey: ['analytics', 'overview', q],
    queryFn: () => api.analytics.overview(q),
    enabled: valid,
  });
  const acquisition = useQuery({
    queryKey: ['analytics', 'acquisition', q],
    queryFn: () => api.analytics.acquisition(q),
    enabled: valid,
  });
  const top = useQuery({
    queryKey: ['analytics', 'top', q],
    queryFn: () => api.analytics.top(q),
    enabled: valid,
  });
  const preset = matchingPreset(range);

  return (
    <>
      <PageHeader eyebrow="Admin console · Insights" title="Analytics" />

      <Card className="relative mb-6">
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-small font-medium text-ink">Period</span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Quick ranges">
              {RANGE_PRESETS.map((d) => (
                <Button
                  key={d}
                  size="sm"
                  variant={preset === d ? 'dark' : 'secondary'}
                  aria-pressed={preset === d}
                  onClick={() => setRange(lastDays(d))}
                >
                  Last {d} days
                </Button>
              ))}
            </div>
          </div>
          <Field label="From" htmlFor="an-from" className="w-40">
            <Input
              id="an-from"
              type="date"
              value={range.from}
              max={range.to}
              onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))}
            />
          </Field>
          <Field label="To" htmlFor="an-to" className="w-40">
            <Input
              id="an-to"
              type="date"
              value={range.to}
              min={range.from}
              onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))}
            />
          </Field>
          <Field label="Platform" htmlFor="an-platform" className="w-36">
            <Select
              id="an-platform"
              value={platform}
              onChange={(e) => setPlatform(e.target.value as Platform | '')}
            >
              <option value="">All</option>
              <option value="web">Web</option>
              <option value="ios">iOS</option>
              <option value="android">Android</option>
            </Select>
          </Field>
        </div>
        <p className="mt-3 text-caption text-ink-muted">
          Days are UTC. Staff pages (/admin, /designer) are left out of visitor and page counts.
        </p>
      </Card>

      {!valid ? (
        <Card className="relative mb-6">
          <EmptyState title="Pick a valid period">“From” must be on or before “To”.</EmptyState>
        </Card>
      ) : overview.isPending ? (
        <div className="relative mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-28 rounded-card-lg" />
          ))}
        </div>
      ) : overview.isError ? (
        <Card className="relative mb-6">
          <ErrorState error={overview.error} onRetry={() => overview.refetch()} />
        </Card>
      ) : (
        <>
          {overview.data.totals.events === 0 ? (
            <Card className="relative mb-6">
              <EmptyState
                title="No events in this period yet"
                icon={<ShieldCheck className="size-5" aria-hidden />}
              >
                {CONSENT_NOTE}
              </EmptyState>
            </Card>
          ) : null}
          <Kpis data={overview.data} />
          <div className="relative mb-6 grid gap-6 xl:grid-cols-2">
            <FunnelCard data={overview.data} />
            <TrendCard data={overview.data} />
          </div>
        </>
      )}

      {valid ? (
        <>
          <AcquisitionCard q={acquisition} />
          <TopCards q={top} />
          <EventsExplorer range={range} />
        </>
      ) : null}
    </>
  );
}

function Kpis({ data }: { data: AnalyticsOverview }) {
  const step = (k: string) => data.funnel.find((s) => s.key === k);
  const signups = step('signups');
  const paid = step('paid');
  return (
    <div className="relative mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <StatCard
        label="Visitors"
        value={num(data.totals.visitors)}
        hint={`${num(data.totals.pageViews)} page views (consented)`}
      />
      <StatCard
        label="Sessions"
        value={num(data.totals.sessions)}
        hint={`${num(data.totals.events)} events`}
      />
      <StatCard
        label="Sign-ups"
        value={num(signups?.count ?? 0)}
        hint={data.totals.visitors ? `${pctLabel(signups?.ratePct)} of visitors` : 'New accounts'}
      />
      <StatCard
        label="Paid orders"
        value={num(paid?.count ?? 0)}
        hint={
          data.totals.visitors ? `${pctLabel(paid?.ratePct)} of visitors` : 'Captured case payments'
        }
      />
      {data.totals.revenue.length === 0 ? (
        <StatCard label="Revenue" value="—" hint="No captured payments" />
      ) : (
        <StatCard
          label="Revenue"
          value={
            <span className="flex flex-col">
              {data.totals.revenue.map((r) => (
                <span key={r.currency}>{money(r.valueMinor, r.currency)}</span>
              ))}
            </span>
          }
          hint="Captured payments, per currency"
        />
      )}
    </div>
  );
}

function FunnelCard({ data }: { data: AnalyticsOverview }) {
  const max = Math.max(1, ...data.funnel.map((s) => s.count));
  const empty = data.funnel.every((s) => s.count === 0);
  return (
    <Card className="relative min-w-0">
      <CardHeader
        title="Conversion funnel"
        description="Distinct visitors → new accounts → first orders → approved designs → paid."
      />
      {empty ? (
        <EmptyState title="Nothing to show yet">{CONSENT_NOTE}</EmptyState>
      ) : (
        <ol className="flex flex-col gap-3.5" aria-label="Funnel steps">
          {data.funnel.map((s, i) => (
            <li key={s.key} className="min-w-0">
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <span className="text-small font-semibold text-ink">
                  {i + 1}. {s.label}
                </span>
                <span className="flex items-baseline gap-2 text-small tabular-nums">
                  <span className="font-heading font-semibold text-ink">{num(s.count)}</span>
                  {i > 0 ? (
                    <>
                      <span className="text-ink-muted">{pctLabel(s.ratePct)} of visitors</span>
                      {s.dropOffPct > 0 ? (
                        <Badge tone="warning">−{pctLabel(s.dropOffPct)}</Badge>
                      ) : null}
                    </>
                  ) : null}
                </span>
              </div>
              <div className="h-7 w-full overflow-hidden rounded-pill bg-ground">
                <div
                  className={
                    i === 0 ? 'h-full rounded-pill bg-forest-700' : 'h-full rounded-pill bg-pill'
                  }
                  style={{ width: `${Math.max(s.count > 0 ? 2 : 0, (s.count / max) * 100)}%` }}
                  role="meter"
                  aria-valuenow={s.count}
                  aria-valuemin={0}
                  aria-valuemax={max}
                  aria-label={s.label}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 text-caption text-ink-muted">
        Badges show the drop-off from the previous step.
      </p>
    </Card>
  );
}

const TREND = [
  { key: 'visitors', label: 'Visitors', axis: 'left' },
  { key: 'signups', label: 'Sign-ups', axis: 'right' },
  { key: 'orders', label: 'Orders', axis: 'right' },
  { key: 'paid', label: 'Paid', axis: 'right' },
] as const;

function TrendCard({ data }: { data: AnalyticsOverview }) {
  const rows = data.daily.map((d) => ({ ...d, label: dayLabel(d.date) }));
  return (
    <Card className="relative min-w-0">
      <CardHeader
        title="Daily trend"
        description="Visitors on the left axis; conversions on the right."
      />
      <div className="h-72">
        <ResponsiveContainer>
          <LineChart data={rows} margin={{ left: 0, right: 4, top: 8 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="label" {...AXIS} minTickGap={16} />
            <YAxis yAxisId="left" {...AXIS} width={44} allowDecimals={false} />
            <YAxis yAxisId="right" orientation="right" {...AXIS} width={36} allowDecimals={false} />
            <Tooltip {...TOOLTIP} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {TREND.map((s, i) => (
              <Line
                key={s.key}
                yAxisId={s.axis}
                dataKey={s.key}
                name={s.label}
                stroke={SERIES[i % SERIES.length]}
                strokeWidth={2}
                dot={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

type Q<D> = {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  data: D | undefined;
  refetch: () => unknown;
};

function AcquisitionCard({ q }: { q: Q<AnalyticsAcquisition> }) {
  return (
    <Card className="relative mb-6">
      <CardHeader
        title="Acquisition"
        description="Sessions by the visit's source; sign-ups and orders by the account's first touch (UTM / referrer)."
      />
      {q.isPending ? (
        <LoadingBlock rows={4} />
      ) : q.isError || !q.data ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.data.rows.length === 0 && q.data.lastTouch.length === 0 ? (
        <EmptyState title="No traffic sources yet">{CONSENT_NOTE}</EmptyState>
      ) : (
        <AcquisitionBody data={q.data} />
      )}
    </Card>
  );
}

function AcquisitionBody({ data }: { data: AnalyticsAcquisition }) {
  const bySource = signupsBySource(data);
  const touches = touchComparison(data).slice(0, 10);
  return (
    <>
      <div className="mb-5 grid gap-6 lg:grid-cols-2">
        <figure className="min-w-0">
          <figcaption className="mb-2 text-small font-semibold text-ink">
            Sign-ups by source
          </figcaption>
          {bySource.length === 0 ? (
            <p className="text-small text-ink-muted">No sign-ups in this period.</p>
          ) : (
            <div className="h-60">
              <ResponsiveContainer>
                <BarChart data={bySource} layout="vertical" margin={{ left: 4, right: 12 }}>
                  <CartesianGrid stroke={GRID} horizontal={false} />
                  <XAxis type="number" {...AXIS} allowDecimals={false} />
                  <YAxis type="category" dataKey="source" {...AXIS} width={96} />
                  <Tooltip {...TOOLTIP} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="first" name="First touch" fill={SERIES[0]} radius={[0, 6, 6, 0]} />
                  <Bar dataKey="last" name="Last touch" fill={SERIES[1]} radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </figure>
        <div className="min-w-0">
          <p className="mb-2 text-small font-semibold text-ink">First vs last touch</p>
          {touches.length === 0 ? (
            <p className="text-small text-ink-muted">No sign-ups in this period.</p>
          ) : (
            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <Th>Source / medium</Th>
                    <Th className="text-right">First touch</Th>
                    <Th className="text-right">Last touch</Th>
                    <Th className="text-right">Δ</Th>
                  </tr>
                </THead>
                <tbody>
                  {touches.map((r) => {
                    const delta = r.last - r.first;
                    return (
                      <Tr key={`${r.source}/${r.medium}`}>
                        <Td>
                          {r.source} <span className="text-ink-muted">/ {r.medium}</span>
                        </Td>
                        <Td className="text-right tabular-nums">{num(r.first)}</Td>
                        <Td className="text-right tabular-nums">{num(r.last)}</Td>
                        <Td className="text-right tabular-nums text-ink-muted">
                          {delta > 0 ? `+${delta}` : delta}
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </div>
      </div>
      <TableWrap>
        <Table>
          <THead>
            <tr>
              <Th>Source</Th>
              <Th>Medium</Th>
              <Th>Campaign</Th>
              <Th className="text-right">Sessions</Th>
              <Th className="text-right">Visitors</Th>
              <Th className="text-right">Sign-ups</Th>
              <Th className="text-right">Orders</Th>
            </tr>
          </THead>
          <tbody>
            {data.rows.map((r) => (
              <Tr key={`${r.source}/${r.medium}/${r.campaign}`}>
                <Td className="font-semibold">{r.source}</Td>
                <Td>{r.medium}</Td>
                <Td className="max-w-56 truncate" title={r.campaign}>
                  {r.campaign}
                </Td>
                <Td className="text-right tabular-nums">{num(r.sessions)}</Td>
                <Td className="text-right tabular-nums">{num(r.visitors)}</Td>
                <Td className="text-right tabular-nums">{num(r.signups)}</Td>
                <Td className="text-right tabular-nums">{num(r.orders)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </TableWrap>
    </>
  );
}

function TopTable({
  title,
  description,
  keyLabel,
  rows,
  countLabel = 'Count',
  visitorsLabel = 'Visitors',
  extra,
}: {
  title: string;
  description: string;
  keyLabel: string;
  rows: { key: string; count: number; visitors: number; placement?: string }[];
  countLabel?: string;
  visitorsLabel?: string;
  extra?: boolean;
}) {
  return (
    <Card className="relative min-w-0">
      <CardHeader title={title} description={description} as="h3" />
      {rows.length === 0 ? (
        <EmptyState title="Nothing recorded yet">{CONSENT_NOTE}</EmptyState>
      ) : (
        <TableWrap className="max-h-[28rem] overflow-y-auto">
          <Table>
            <THead>
              <tr>
                <Th>{keyLabel}</Th>
                {extra ? <Th>Placement</Th> : null}
                <Th className="text-right">{countLabel}</Th>
                <Th className="text-right">{visitorsLabel}</Th>
              </tr>
            </THead>
            <tbody>
              {rows.map((r) => (
                <Tr key={`${r.key}/${r.placement ?? ''}`}>
                  <Td className="max-w-64 truncate font-mono text-[12.5px]" title={r.key}>
                    {r.key}
                  </Td>
                  {extra ? (
                    <Td>
                      <Badge tone="outline">{r.placement}</Badge>
                    </Td>
                  ) : null}
                  <Td className="text-right tabular-nums">{num(r.count)}</Td>
                  <Td className="text-right tabular-nums">{num(r.visitors)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </Card>
  );
}

function TopCards({ q }: { q: Q<AnalyticsTop> }) {
  if (q.isPending)
    return (
      <Card className="relative mb-6">
        <LoadingBlock rows={4} />
      </Card>
    );
  if (q.isError || !q.data)
    return (
      <Card className="relative mb-6">
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </Card>
    );
  return (
    <div className="relative mb-6 grid gap-6 lg:grid-cols-2 2xl:grid-cols-3">
      <TopTable
        title="Top pages"
        description="Public pages by views."
        keyLabel="Path"
        countLabel="Views"
        rows={q.data.pages}
      />
      <TopTable
        title="Top CTAs"
        description="CTA, contact, outbound and pricing clicks."
        keyLabel="CTA"
        countLabel="Clicks"
        rows={q.data.ctas}
        extra
      />
      <TopTable
        title="Top events"
        description="All events, including server conversions."
        keyLabel="Event"
        visitorsLabel="Users"
        rows={q.data.events}
      />
    </div>
  );
}
