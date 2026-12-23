import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { AnalyticsRangeQuery } from '@dd/shared';
import { AdminPage, Loaded, Pills } from '../kit';
import { adminApi } from '../session';
import { Acquisition } from './analytics/Acquisition';
import { EventsExplorer } from './analytics/EventsExplorer';
import { lastDays, rangeProblem } from './analytics/helpers';
import { Overview } from './analytics/Overview';
import { type AnalyticsPlatform, PeriodFilter } from './analytics/PeriodFilter';
import { Top } from './analytics/Top';

const TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'acquisition', label: 'Acquisition' },
  { value: 'top', label: 'Top' },
  { value: 'events', label: 'Events' },
] as const;
type Tab = (typeof TABS)[number]['value'];

export function AnalyticsScreen() {
  const [tab, setTab] = useState<Tab>('overview');
  const [range, setRange] = useState(() => lastDays(30));
  const [platform, setPlatform] = useState<AnalyticsPlatform>('');
  const problem = rangeProblem(range);
  const q: AnalyticsRangeQuery = { ...range, ...(platform ? { platform } : {}) };

  const overview = useQuery({
    queryKey: ['admin', 'analytics', 'overview', q],
    queryFn: () => adminApi().analytics.overview(q),
    enabled: !problem && tab === 'overview',
  });
  const acquisition = useQuery({
    queryKey: ['admin', 'analytics', 'acquisition', q],
    queryFn: () => adminApi().analytics.acquisition(q),
    enabled: !problem && tab === 'acquisition',
  });
  const top = useQuery({
    queryKey: ['admin', 'analytics', 'top', q],
    queryFn: () => adminApi().analytics.top(q),
    enabled: !problem && tab === 'top',
  });

  const frame = {
    title: 'Analytics',
    below: <Pills options={TABS} value={tab} onChange={setTab} />,
  };
  const period = (
    <PeriodFilter
      range={range}
      onRange={setRange}
      platform={platform}
      onPlatform={tab === 'events' ? undefined : setPlatform}
      problem={problem}
    />
  );
  if (tab === 'events' && !problem)
    return <EventsExplorer {...frame} range={range} period={period} />;

  const active = tab === 'overview' ? overview : tab === 'acquisition' ? acquisition : top;
  return (
    <AdminPage {...frame} onRefresh={problem ? undefined : () => active.refetch()}>
      {period}
      {problem ? null : tab === 'overview' ? (
        <Loaded query={overview}>{(d) => <Overview data={d} />}</Loaded>
      ) : tab === 'acquisition' ? (
        <Loaded query={acquisition}>{(d) => <Acquisition data={d} />}</Loaded>
      ) : (
        <Loaded query={top}>{(d) => <Top data={d} />}</Loaded>
      )}
    </AdminPage>
  );
}
