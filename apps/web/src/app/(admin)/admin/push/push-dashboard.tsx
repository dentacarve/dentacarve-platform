'use client';
/**
 * Push notifications (the earlier app /admin/push + /admin/analytics/push):
 * reach tiles, broadcast composer, campaign history, device registry, analytics.
 */
import type { PushBroadcastRequest } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/ui/card';
import { StubBadge } from '@/components/ui/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PushAnalyticsPanel } from './analytics';
import { Campaigns } from './campaigns';
import { Composer } from './composer';
import { Devices } from './devices';
import { pushAdmin } from './push-api';

export function PushDashboard() {
  const stats = useQuery({ queryKey: ['push', 'stats'], queryFn: pushAdmin.stats });
  const s = stats.data?.data;
  const [tab, setTab] = useState('compose');
  const [seed, setSeed] = useState<{ n: number; draft: Partial<PushBroadcastRequest> } | null>(
    null,
  );

  return (
    <>
      <PageHeader
        eyebrow="Admin console · Mobile app"
        title="Push notifications"
        actions={<StubBadge show={stats.data?.source === 'stub'} />}
      />

      {s?.provider === 'LOG' ? (
        <div
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-card border border-warning/30 bg-warning-bg px-4 py-3 text-small text-ink"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <span>
            <strong>Firebase is not configured on the API</strong> — pushes are written to the API
            log instead of being delivered. Set <code>FIREBASE_SERVICE_ACCOUNT_JSON</code> (see
            docs/PUSH-OTA.md). Campaigns, counts and the device registry still work.
          </span>
        </div>
      ) : null}

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard
          label="Registered devices"
          value={s?.totalDevices ?? '—'}
          hint={s ? `iOS ${s.iosDevices} · Android ${s.androidDevices}` : undefined}
        />
        <StatCard
          label="Reachable users"
          value={s?.reachableUsers ?? '—'}
          hint="Users with at least one device"
        />
        <StatCard
          label="Pushes sent · 7 days"
          value={s?.sent7d ?? '—'}
          hint={
            s
              ? s.successRate7d === null
                ? 'No sends yet'
                : `${s.successRate7d}% accepted · ${s.failed7d} failed`
              : undefined
          }
          tone={s && s.successRate7d !== null && s.successRate7d < 80 ? 'warning' : 'default'}
        />
        <StatCard
          label="Broadcasts · 30 days"
          value={s?.campaigns30d ?? '—'}
          badge={s?.scheduled ? <Badge tone="lime">{s.scheduled} scheduled</Badge> : undefined}
        />
        <StatCard
          label="Stale devices"
          value={s?.staleDevices ?? '—'}
          hint="Not seen for 30+ days"
          tone={s && s.staleDevices > 0 ? 'warning' : 'default'}
        />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList label="Push sections" className="mb-5">
          <TabsTrigger value="compose">Compose</TabsTrigger>
          <TabsTrigger value="campaigns">Campaigns</TabsTrigger>
          <TabsTrigger value="devices">Devices</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>
        <TabsContent value="compose">
          <Composer key={seed?.n ?? 0} initial={seed?.draft} onSent={() => setTab('campaigns')} />
        </TabsContent>
        <TabsContent value="campaigns">
          <Campaigns
            onDuplicate={(draft) => {
              setSeed((p) => ({ n: (p?.n ?? 0) + 1, draft }));
              setTab('compose');
            }}
          />
        </TabsContent>
        <TabsContent value="devices">
          <Devices />
        </TabsContent>
        <TabsContent value="analytics">
          <PushAnalyticsPanel />
        </TabsContent>
      </Tabs>
    </>
  );
}
