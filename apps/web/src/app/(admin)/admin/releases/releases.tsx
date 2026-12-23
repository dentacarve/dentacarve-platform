'use client';
import type { AppVersionGateDto, OtaReleaseDto, PutAppVersionGateRequest } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ChevronLeft, ChevronRight, Pause, Rocket, Smartphone, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, Meter } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Textarea } from '@/components/ui/field';
import { ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Segmented } from '@/components/ui/tabs';
import { admin } from '@/lib/api/adapter';
import { notify } from '@/lib/api/hooks';
import { ago } from '@/lib/format';
import { otaExtra, slotRows } from './releases-api';

/** the earlier app rollout ladder: step up through fixed percentages; pause = 0 %. */
const LADDER = [20, 40, 60, 80, 100];
const PLATFORMS = ['ios', 'android'] as const;

type Platform = (typeof PLATFORMS)[number];
const PAGE_SIZE = 6;

type Pending =
  | { kind: 'rollout'; r: OtaReleaseDto; pct: number }
  | { kind: 'rollback'; r: OtaReleaseDto; prev: number | null }
  | { kind: 'archive'; r: OtaReleaseDto }
  | null;

export function Releases() {
  const qc = useQueryClient();
  const ota = useQuery({ queryKey: ['ota'], queryFn: admin.otaReleases });
  const gates = useQuery({ queryKey: ['version-gates'], queryFn: admin.versionGates });
  const [pending, setPending] = useState<Pending>(null);
  const releases = useMemo(() => ota.data?.data ?? [], [ota.data]);
  const channels = useMemo(
    () => [
      ...new Set([
        'production',
        ...releases.map((r) => r.channel),
        ...(gates.data?.data ?? []).map((g) => g.channel),
      ]),
    ],
    [releases, gates.data],
  );
  const [channel, setChannel] = useState('production');
  const [platformFilter, setPlatformFilter] = useState<'all' | Platform>('all');
  const platforms = platformFilter === 'all' ? PLATFORMS : ([platformFilter] as const);

  return (
    <>
      <PageHeader eyebrow="Admin console · Mobile app" title="App releases" />
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented
          label="Channel"
          value={channel}
          onChange={setChannel}
          options={channels.map((c) => ({ value: c, label: c }))}
        />
        <Segmented
          label="Platform"
          value={platformFilter}
          onChange={setPlatformFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'ios', label: 'iOS' },
            { value: 'android', label: 'Android' },
          ]}
        />
      </div>

      <Card className="relative mb-6">
        <CardHeader
          title={`Over-the-air updates · ${channel}`}
          description="JS-only updates published from CI. Step a release up the rollout ladder, pause it, roll back, or archive it. Phones pick changes up on their next launch."
          actions={<StubBadge show={ota.data?.source === 'stub'} />}
        />
        {ota.isPending ? (
          <LoadingBlock />
        ) : ota.isError ? (
          <ErrorState error={ota.error} onRetry={() => ota.refetch()} />
        ) : (
          <div className="space-y-5">
            {platforms.map((pl) => (
              <SlotCard
                key={`${channel}-${pl}`}
                channel={channel}
                platform={pl}
                rows={slotRows(releases, channel, pl)}
                onAction={setPending}
              />
            ))}
          </div>
        )}
      </Card>

      <Card className="relative mb-6">
        <CardHeader
          title={`Native version gate · ${channel}`}
          description="Store builds per platform: a soft “update available” prompt below the latest live build, and a blocking Update Required screen below the minimum. Raise the minimum only after the new build is live in the store."
          actions={<StubBadge show={gates.data?.source === 'stub'} />}
        />
        {gates.isPending ? (
          <LoadingBlock />
        ) : gates.isError ? (
          <ErrorState error={gates.error} onRetry={() => gates.refetch()} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {platforms.map((pl) => (
              <GateEditor
                key={`${channel}-${pl}`}
                platform={pl}
                channel={channel}
                gate={gates.data.data.find((g) => g.platform === pl && g.channel === channel)}
              />
            ))}
          </div>
        )}
      </Card>

      <ReleaseFlow />

      <ConfirmDialog
        open={!!pending}
        onOpenChange={(v) => !v && setPending(null)}
        danger={
          pending?.kind === 'rollback' ||
          pending?.kind === 'archive' ||
          (pending?.kind === 'rollout' && pending.pct === 0)
        }
        title={pending ? confirmTitle(pending) : ''}
        description={
          pending?.kind === 'rollback'
            ? pending.prev
              ? `Archives #${pending.r.sequence} and puts #${pending.prev} back live at 100%. Phones switch on their next launch.`
              : `Archives #${pending.r.sequence}. There is no earlier update, so phones keep the bundle they have (publish a ROLLBACK release from CI to return to the store build).`
            : pending?.kind === 'archive'
              ? pending.r.status === 'PUBLISHED'
                ? 'It stops being served. Phones already on it keep it until a newer release or a rollback.'
                : 'It will never be served.'
              : pending?.kind === 'rollout' && pending.pct === 0
                ? 'Stays live but is served to no new phones. Phones that already updated keep it — use Roll back to undo that.'
                : 'Phones in the canary pick this up on their next launch.'
        }
        confirmLabel={
          pending?.kind === 'rollback'
            ? 'Roll back'
            : pending?.kind === 'archive'
              ? 'Archive'
              : 'Apply'
        }
        onConfirm={async (reason) => {
          if (!pending) return;
          if (pending.kind === 'archive') {
            await otaExtra.archive(pending.r.id, reason);
            toast.success('Release archived');
          } else {
            const r =
              pending.kind === 'rollback'
                ? await admin.rollback(pending.r, reason)
                : await admin.setRollout(pending.r, pending.pct, reason);
            notify(r, pending.kind === 'rollback' ? 'Rolled back' : 'Rollout updated');
          }
          await qc.invalidateQueries({ queryKey: ['ota'] });
        }}
      />
    </>
  );
}

function confirmTitle(p: NonNullable<Pending>): string {
  const slot = `${p.r.channel} ${p.r.platform === 'ios' ? 'iOS' : 'Android'} #${p.r.sequence}`;
  if (p.kind === 'rollback') return `Roll back ${slot}`;
  if (p.kind === 'archive') return `Archive ${slot}`;
  if (p.pct === 0) return `Pause ${slot}`;
  return p.r.status === 'PUBLISHED' ? `Move ${slot} to ${p.pct}%` : `Publish ${slot} at ${p.pct}%`;
}

const STATUS_TONE = { DRAFT: 'outline', PUBLISHED: 'success', ARCHIVED: 'neutral' } as const;

function SlotCard({
  channel,
  platform,
  rows,
  onAction,
}: {
  channel: string;
  platform: Platform;
  rows: ReturnType<typeof slotRows>;
  onAction: (p: Pending) => void;
}) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safe = Math.min(page, pages - 1);
  const shown = rows.slice(safe * PAGE_SIZE, safe * PAGE_SIZE + PAGE_SIZE);
  const lives = rows.filter((x) => x.live);
  return (
    <article className="overflow-hidden rounded-card border border-border bg-surface-raised">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
        <Smartphone className="size-4 text-ink-muted" aria-hidden />
        <p className="font-heading font-bold">{platform === 'ios' ? 'iOS' : 'Android'}</p>
        <Badge tone="outline">{channel}</Badge>
        {lives.map((l) => (
          <Badge key={l.r.id} tone="success">
            Live · OTA #{l.r.sequence} ·{' '}
            {l.r.rolloutPercent === 0 ? 'paused' : `${l.r.rolloutPercent}%`} · rt{' '}
            {l.r.runtimeVersion}
          </Badge>
        ))}
        <span className="ml-auto text-caption text-ink-muted">
          {rows.length} release{rows.length === 1 ? '' : 's'}
        </span>
      </div>
      {rows.length === 0 ? (
        <p className="px-4 py-8 text-center text-small text-ink-muted">
          No releases in this slot yet. Publish from CI (ota-publish workflow).
        </p>
      ) : (
        <ul className="divide-y divide-border/70">
          {shown.map(({ r, live, blocked, prevSequence }) => (
            <li key={r.id} className="px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold">OTA #{r.sequence}</span>
                <Badge tone={STATUS_TONE[r.status]}>{r.status.toLowerCase()}</Badge>
                {r.kind === 'ROLLBACK' ? (
                  <Badge tone="warning">rollback to store build</Badge>
                ) : null}
                {live ? (
                  <span className="flex w-28 items-center gap-2">
                    <Meter
                      value={r.rolloutPercent}
                      max={100}
                      label={`Rollout of #${r.sequence}`}
                      tone={r.rolloutPercent === 0 ? 'warning' : 'brand'}
                    />
                    <span className="text-caption tabular-nums">{r.rolloutPercent}%</span>
                  </span>
                ) : null}
                <span className="ml-auto text-caption text-ink-muted">
                  rt {r.runtimeVersion}
                  {r.gitCommit ? ` · ${r.gitCommit.slice(0, 7)}` : ''} · {r.assetCount} assets ·{' '}
                  {r.publishedAt
                    ? `published ${ago(r.publishedAt)}`
                    : `created ${ago(r.createdAt)}`}
                </span>
              </div>
              {r.message ? (
                <p className="mt-1 line-clamp-2 text-small text-ink-muted">{r.message}</p>
              ) : null}
              {r.status !== 'ARCHIVED' ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="mr-1 inline-flex items-center gap-1 text-caption text-ink-muted">
                    <Rocket className="size-3.5" aria-hidden /> {live ? 'Now at' : 'Publish at'}
                  </span>
                  {LADDER.map((p) => (
                    <Button
                      key={p}
                      size="sm"
                      variant={live && p === r.rolloutPercent ? 'primary' : 'secondary'}
                      disabled={!!blocked || (live && p === r.rolloutPercent)}
                      title={blocked ?? undefined}
                      onClick={() => onAction({ kind: 'rollout', r, pct: p })}
                    >
                      {p}%
                    </Button>
                  ))}
                  {live ? (
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={r.rolloutPercent === 0}
                        onClick={() => onAction({ kind: 'rollout', r, pct: 0 })}
                      >
                        <Pause className="size-3.5" aria-hidden /> Pause
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => onAction({ kind: 'rollback', r, prev: prevSequence })}
                        title={
                          prevSequence
                            ? `Back to #${prevSequence}`
                            : 'No earlier update — archives this one'
                        }
                      >
                        <Undo2 className="size-3.5" aria-hidden /> Roll back
                      </Button>
                    </>
                  ) : null}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => onAction({ kind: 'archive', r })}
                  >
                    <Archive className="size-3.5" aria-hidden /> Archive
                  </Button>
                  {blocked ? <span className="text-caption text-warning">{blocked}</span> : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-2.5 text-caption">
          <Button
            size="iconSm"
            variant="secondary"
            aria-label="Previous page"
            disabled={safe === 0}
            onClick={() => setPage(safe - 1)}
          >
            <ChevronLeft className="size-4" />
          </Button>
          Page {safe + 1} of {pages}
          <Button
            size="iconSm"
            variant="secondary"
            aria-label="Next page"
            disabled={safe >= pages - 1}
            onClick={() => setPage(safe + 1)}
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      ) : null}
    </article>
  );
}

/** the earlier app /admin/release-flow, condensed: which path a change takes and what each number means. */
function ReleaseFlow() {
  return (
    <Card>
      <details>
        <summary className="cursor-pointer font-heading text-h-3 font-semibold">
          Release flow — how a change reaches phones
        </summary>
        <div className="mt-4 grid gap-4 text-small md:grid-cols-2">
          <div>
            <p className="mb-1 font-semibold">JS / screens / copy only → OTA</p>
            <ol className="list-decimal space-y-1 pl-5 text-ink-muted">
              <li>
                Merge to main, run the <code>ota-publish</code> workflow (channel, rollout %).
              </li>
              <li>The release appears above as a draft or live at the chosen %.</li>
              <li>Watch Monitoring for errors, then step up 20 → 40 → 60 → 80 → 100.</li>
              <li>
                Something wrong: Pause (stops spreading) or Roll back (previous release at 100%).
              </li>
            </ol>
          </div>
          <div>
            <p className="mb-1 font-semibold">
              Native change (new module, permission, SDK) → store build
            </p>
            <ol className="list-decimal space-y-1 pl-5 text-ink-muted">
              <li>
                Run <code>native-ios</code> / <code>native-android</code>; the runtime version
                changes, so older OTAs never reach it.
              </li>
              <li>
                <code>post-native-release</code> records the build in the gate as not yet live.
              </li>
              <li>
                Once Apple / Google approve it, tick “Latest build is live” → users get the soft
                prompt.
              </li>
              <li>Only if old builds must stop working, raise the minimum supported build.</li>
            </ol>
          </div>
          <p className="text-caption text-ink-muted md:col-span-2">
            Version shown in the app: <code>1.4.0 · build 45 · OTA 7 · production</code> = store
            version · native build number · OTA sequence in this runtime · channel. Full steps:
            docs/PUSH-OTA.md.
          </p>
        </div>
      </details>
    </Card>
  );
}

function GateEditor({
  platform,
  channel,
  gate,
}: {
  platform: 'ios' | 'android';
  channel: string;
  gate?: AppVersionGateDto;
}) {
  const qc = useQueryClient();
  const init = (): PutAppVersionGateRequest => ({
    channel: gate?.channel ?? channel,
    latestBuild: gate?.latestBuild ?? 0,
    latestVersionName: gate?.latestVersionName ?? null,
    latestIsLive: gate?.latestIsLive ?? false,
    minSupportedBuild: gate?.minSupportedBuild ?? 0,
    storeUrl: gate?.storeUrl ?? null,
    message: gate?.message ?? null,
  });
  const [d, setD] = useState(init);
  const [confirm, setConfirm] = useState(false);
  const min = d.minSupportedBuild ?? 0;
  // The API stores 0 while the latest build is not live, so say so before saving.
  const effectiveMin = d.latestIsLive ? min : 0;
  const before = gate?.minSupportedBuild ?? 0;
  // the earlier app rules: min can't exceed latest; forcing everyone onto latest requires it to be live in the store.
  const errors = [
    min > d.latestBuild && 'Minimum build cannot be higher than the latest build.',
    min === d.latestBuild &&
      d.latestBuild > 0 &&
      !d.latestIsLive &&
      'You cannot force the latest build until it is live in the store.',
    effectiveMin > 0 && !d.storeUrl && 'Add the store link before you block older builds.',
  ].filter(Boolean) as string[];
  const dirty = JSON.stringify(d) !== JSON.stringify(init());
  return (
    <div className="rounded-card border border-border bg-surface-raised p-4">
      <p className="mb-3 font-heading font-bold">{platform === 'ios' ? 'iOS' : 'Android'}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Latest build" htmlFor={`g-${platform}-l`}>
          <Input
            id={`g-${platform}-l`}
            type="number"
            min={0}
            value={d.latestBuild}
            onChange={(e) => setD({ ...d, latestBuild: Number(e.target.value) })}
          />
        </Field>
        <Field label="Version name" htmlFor={`g-${platform}-n`}>
          <Input
            id={`g-${platform}-n`}
            value={d.latestVersionName ?? ''}
            onChange={(e) => setD({ ...d, latestVersionName: e.target.value || null })}
            placeholder="1.4.0"
          />
        </Field>
        <Field
          label="Minimum supported build"
          htmlFor={`g-${platform}-m`}
          hint="Older builds are blocked. Needs a store link."
        >
          <Input
            id={`g-${platform}-m`}
            type="number"
            min={0}
            value={min}
            onChange={(e) => setD({ ...d, minSupportedBuild: Number(e.target.value) })}
          />
        </Field>
        <Field label="Store link" htmlFor={`g-${platform}-u`}>
          <Input
            id={`g-${platform}-u`}
            type="url"
            value={d.storeUrl ?? ''}
            onChange={(e) => setD({ ...d, storeUrl: e.target.value || null })}
          />
        </Field>
        <Field
          label="Message on the update screen"
          htmlFor={`g-${platform}-msg`}
          className="sm:col-span-2"
        >
          <Textarea
            id={`g-${platform}-msg`}
            className="min-h-14"
            value={d.message ?? ''}
            onChange={(e) => setD({ ...d, message: e.target.value || null })}
            maxLength={300}
          />
        </Field>
        <Checkbox
          label="Latest build is live in the store"
          checked={!!d.latestIsLive}
          onChange={(e) => setD({ ...d, latestIsLive: e.target.checked })}
        />
      </div>
      {errors.length ? (
        <ul role="alert" className="mt-3 rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : min > 0 && !d.latestIsLive ? (
        <p
          className="mt-3 rounded-md bg-warning-bg px-3 py-2 text-small text-warning"
          role="status"
        >
          The minimum is saved as 0 until the latest build is live in the store.
        </p>
      ) : null}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-caption text-ink-muted">
          {gate ? `Updated ${ago(gate.updatedAt)}` : 'Not set yet'}
        </span>
        <Button size="sm" disabled={!dirty || errors.length > 0} onClick={() => setConfirm(true)}>
          Save gate
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        danger={effectiveMin > before}
        title={`Save ${platform === 'ios' ? 'iOS' : 'Android'} version gate`}
        description={
          effectiveMin > before
            ? `Builds below ${effectiveMin} will be blocked until they update.`
            : before > effectiveMin
              ? `The minimum goes from ${before} to ${effectiveMin}. Takes effect on the next version check.`
              : 'Takes effect on the next version check.'
        }
        confirmLabel="Save gate"
        onConfirm={async (reason) => {
          notify(await admin.saveVersionGate(platform, { ...d, reason }), 'Version gate saved');
          await qc.invalidateQueries({ queryKey: ['version-gates'] });
        }}
      />
    </div>
  );
}
