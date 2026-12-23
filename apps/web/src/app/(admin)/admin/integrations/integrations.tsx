'use client';
/** Phase 4 (integrations-ai): admin — enable scanner connectors, polling, connections and sync logs. */
import type {
  AdminIntegrationsOverview,
  ConnectorInfo,
  IntegrationSyncLogDto,
  UpdateConnectorRequest,
} from '@dd/shared';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shell/page-header';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, StatCard } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { EmptyState, ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { admin } from '@/lib/api/adapter';
import { api } from '@/lib/api/client';
import { ago, dateTime } from '@/lib/format';

const AVAIL: Record<ConnectorInfo['availability'], { label: string; tone: BadgeTone }> = {
  AVAILABLE: { label: 'Available', tone: 'success' },
  PARTNER_REQUIRED: { label: 'Partner agreement needed', tone: 'warning' },
  DEV_ONLY: { label: 'Dev / test only', tone: 'neutral' },
};
const LOG_TONE: Record<string, BadgeTone> = {
  SUCCEEDED: 'success',
  FAILED: 'danger',
  SKIPPED: 'neutral',
  RUNNING: 'lime',
  PARTIAL: 'warning',
};

export function Integrations() {
  const qc = useQueryClient();
  const o = useQuery({
    queryKey: ['admin', 'integrations'],
    queryFn: () => api.admin.integrations(),
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<{ connector?: string; status?: string }>({});
  const logs = useInfiniteQuery({
    queryKey: ['admin', 'integration-logs', filter],
    queryFn: ({ pageParam }) =>
      api.admin.integrationSyncLogs({ ...filter, cursor: pageParam, limit: 50 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });

  async function patch(key: string, body: UpdateConnectorRequest) {
    setBusy(key);
    try {
      qc.setQueryData(['admin', 'integrations'], await api.admin.updateIntegrations(body));
      toast.success('Saved (audited)');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  const rows: IntegrationSyncLogDto[] = logs.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <PageHeader
        eyebrow="Admin console · Configuration"
        title="Scanner integrations"
        description="Which scanner clouds customers can connect, background polling, and every sync attempt."
      />
      {o.isPending ? (
        <LoadingBlock />
      ) : o.isError ? (
        <ErrorState error={o.error} onRetry={() => o.refetch()} />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <StatCard label="Active connections" value={o.data.totals.connections} />
            <StatCard label="Scans imported (7 days)" value={o.data.totals.importsLast7d} />
            <StatCard
              label="Failed syncs (24 h)"
              value={o.data.totals.failedSyncsLast24h}
              tone={o.data.totals.failedSyncsLast24h ? 'warning' : 'default'}
            />
          </div>

          <Card className="mb-6">
            <CardHeader
              title="Connectors"
              description="Partner-gated clouds stay off for customers until their credentials are set on the API (see docs/INTEGRATIONS-AI.md)."
            />
            <ul className="divide-y divide-border">
              {o.data.connectors.map((c) => (
                <li key={c.code} className="flex flex-wrap items-center gap-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {c.name} <span className="font-normal text-ink-muted">· {c.vendor}</span>
                    </p>
                    <p className="text-caption text-ink-muted">{c.description}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Badge tone={AVAIL[c.availability].tone}>{AVAIL[c.availability].label}</Badge>
                      <Badge tone={c.configured ? 'success' : 'neutral'}>
                        {c.configured ? 'Credentials set' : 'No credentials'}
                      </Badge>
                      <Badge tone="outline">
                        {c.auth === 'NONE' ? 'no login' : c.auth.toLowerCase().replace('_', ' ')}
                      </Badge>
                      {c.supportsWebhooks ? <Badge tone="outline">webhooks</Badge> : null}
                      {c.supportsPushBack ? <Badge tone="outline">push back</Badge> : null}
                      {c.docsUrl ? (
                        <a
                          href={c.docsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-caption"
                        >
                          Docs <ExternalLink className="size-3" aria-hidden />
                        </a>
                      ) : null}
                    </div>
                  </div>
                  <Switch
                    label={`Enable ${c.name}`}
                    checked={c.enabled}
                    disabled={!!busy}
                    onCheckedChange={(v) =>
                      void patch(`c-${c.code}`, { connector: c.code, enabled: v })
                    }
                  />
                </li>
              ))}
            </ul>
          </Card>

          <Card className="mb-6">
            <CardHeader title="Sync options" />
            <div className="flex flex-col gap-3">
              <label className="flex items-center justify-between gap-4 text-small">
                <span>
                  <span className="font-semibold">Hourly polling</span>
                  <span className="block text-caption text-ink-muted">
                    Checks every connected account once an hour (database wake-up rule: never more
                    often).
                  </span>
                </span>
                <Switch
                  label="Hourly polling"
                  checked={o.data.settings.pollEnabled}
                  disabled={!!busy}
                  onCheckedChange={(v) => void patch('poll', { pollEnabled: v })}
                />
              </label>
              <label className="flex items-center justify-between gap-4 text-small">
                <span>
                  <span className="font-semibold">Create draft orders automatically</span>
                  <span className="block text-caption text-ink-muted">
                    New imports become {o.data.settings.defaultCaseTypeCode.toLowerCase()} /{' '}
                    {o.data.settings.defaultTierCode.toLowerCase()} drafts (when the scanner sent
                    the teeth).
                  </span>
                </span>
                <Switch
                  label="Auto-create drafts"
                  checked={o.data.settings.autoCreateDraft}
                  disabled={!!busy}
                  onCheckedChange={(v) => void patch('auto', { autoCreateDraft: v })}
                />
              </label>
              <ImportDefaults
                key={JSON.stringify(o.data.settings)}
                settings={o.data.settings}
                busy={!!busy}
                onSave={(body) => patch('defaults', body)}
              />
            </div>
          </Card>

          <Card className="mb-6">
            <CardHeader title="Connections" />
            {o.data.connections.length === 0 ? (
              <EmptyState title="No customer has connected a scanner yet" />
            ) : (
              <TableWrap>
                <Table>
                  <THead>
                    <Tr>
                      <Th>Customer</Th>
                      <Th>Connector</Th>
                      <Th>Status</Th>
                      <Th>Last sync</Th>
                      <Th>Scans</Th>
                      <Th />
                    </Tr>
                  </THead>
                  <tbody>
                    {o.data.connections.map((c) => (
                      <Tr key={c.id}>
                        <Td>{c.organizationName}</Td>
                        <Td>
                          {c.connectorName}
                          <span className="block text-caption text-ink-muted">
                            {c.displayName ?? c.externalAccountId}
                          </span>
                        </Td>
                        <Td>
                          <Badge tone={c.status === 'ACTIVE' ? 'success' : 'warning'}>
                            {c.status.toLowerCase()}
                          </Badge>
                          {c.lastError ? (
                            <span
                              className="block max-w-xs truncate text-caption text-danger"
                              title={c.lastError}
                            >
                              {c.lastError}
                            </span>
                          ) : null}
                        </Td>
                        <Td>
                          {c.lastSyncAt
                            ? `${ago(c.lastSyncAt)} · ${c.lastSyncStatus?.toLowerCase() ?? ''}`
                            : '—'}
                        </Td>
                        <Td>{c.importsCount}</Td>
                        <Td>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={!!busy}
                            onClick={async () => {
                              setBusy(c.id);
                              try {
                                const r = await api.admin.syncScannerConnection(c.id);
                                toast.success(`Sync ${r.status.toLowerCase()} · ${r.imported} new`);
                                await qc.invalidateQueries({ queryKey: ['admin'] });
                              } catch (e) {
                                toast.error(errorMessage(e));
                              } finally {
                                setBusy(null);
                              }
                            }}
                          >
                            <RefreshCw className="size-3.5" aria-hidden /> Sync
                          </Button>
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            )}
          </Card>
        </>
      )}

      <Card>
        <CardHeader
          title="Sync log"
          actions={
            <>
              <Select
                aria-label="Connector"
                value={filter.connector ?? ''}
                onChange={(e) =>
                  setFilter((f) => ({ ...f, connector: e.target.value || undefined }))
                }
              >
                <option value="">All connectors</option>
                {(o.data?.connectors ?? []).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Status"
                value={filter.status ?? ''}
                onChange={(e) => setFilter((f) => ({ ...f, status: e.target.value || undefined }))}
              >
                <option value="">All results</option>
                {['SUCCEEDED', 'FAILED', 'SKIPPED', 'RUNNING'].map((s) => (
                  <option key={s} value={s}>
                    {s.toLowerCase()}
                  </option>
                ))}
              </Select>
            </>
          }
        />
        {logs.isPending ? (
          <LoadingBlock />
        ) : logs.isError ? (
          <ErrorState error={logs.error} onRetry={() => logs.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState title="No sync attempts yet" />
        ) : (
          <>
            <TableWrap>
              <Table>
                <THead>
                  <Tr>
                    <Th>When</Th>
                    <Th>Customer</Th>
                    <Th>Connector</Th>
                    <Th>Trigger</Th>
                    <Th>Result</Th>
                    <Th>Found / new / dupes</Th>
                    <Th>Time</Th>
                  </Tr>
                </THead>
                <tbody>
                  {rows.map((l) => (
                    <Tr key={l.id}>
                      <Td>{dateTime(l.startedAt)}</Td>
                      <Td>{l.organizationName ?? '—'}</Td>
                      <Td>{l.connector}</Td>
                      <Td>{l.trigger.toLowerCase()}</Td>
                      <Td>
                        <Badge tone={LOG_TONE[l.status] ?? 'neutral'}>
                          {l.status.toLowerCase()}
                        </Badge>
                        {l.error ? (
                          <span
                            className="block max-w-xs truncate text-caption text-danger"
                            title={l.error}
                          >
                            {l.error}
                          </span>
                        ) : null}
                      </Td>
                      <Td>
                        {l.found} / {l.imported} / {l.deduped}
                      </Td>
                      <Td>{l.durationMs !== null ? `${l.durationMs} ms` : '—'}</Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
            {logs.hasNextPage ? (
              <Button
                variant="ghost"
                className="mt-3"
                disabled={logs.isFetchingNextPage}
                onClick={() => void logs.fetchNextPage()}
              >
                Load more
              </Button>
            ) : null}
          </>
        )}
      </Card>
    </>
  );
}

/** Case type / tier for drafts made from imports, and the per-sync cap (rest of integrations.scanners). */
function ImportDefaults({
  settings,
  busy,
  onSave,
}: {
  settings: AdminIntegrationsOverview['settings'];
  busy: boolean;
  onSave: (b: UpdateConnectorRequest) => Promise<void>;
}) {
  const [v, setV] = useState({
    defaultCaseTypeCode: settings.defaultCaseTypeCode,
    defaultTierCode: settings.defaultTierCode,
    maxPerSync: settings.maxPerSync,
  });
  const caseTypes = useQuery({ queryKey: ['admin-case-types'], queryFn: admin.caseTypes });
  const tiers = useQuery({ queryKey: ['admin-tiers'], queryFn: admin.tiers });
  const dirty =
    v.defaultCaseTypeCode !== settings.defaultCaseTypeCode ||
    v.defaultTierCode !== settings.defaultTierCode ||
    v.maxPerSync !== settings.maxPerSync;
  const badMax = !Number.isInteger(v.maxPerSync) || v.maxPerSync < 1 || v.maxPerSync > 200;
  return (
    <div className="grid items-end gap-3 border-t border-border pt-3 sm:grid-cols-[1fr_1fr_0.7fr_auto]">
      <Field label="Draft case type" htmlFor="ig-ct">
        <Select
          id="ig-ct"
          value={v.defaultCaseTypeCode}
          onChange={(e) => setV({ ...v, defaultCaseTypeCode: e.target.value })}
        >
          {!(caseTypes.data?.data ?? []).some((c) => c.code === v.defaultCaseTypeCode) ? (
            <option value={v.defaultCaseTypeCode}>{v.defaultCaseTypeCode}</option>
          ) : null}
          {(caseTypes.data?.data ?? []).map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Draft turnaround" htmlFor="ig-tier">
        <Select
          id="ig-tier"
          value={v.defaultTierCode}
          onChange={(e) => setV({ ...v, defaultTierCode: e.target.value })}
        >
          {!(tiers.data?.data ?? []).some((t) => t.code === v.defaultTierCode) ? (
            <option value={v.defaultTierCode}>{v.defaultTierCode}</option>
          ) : null}
          {(tiers.data?.data ?? []).map((t) => (
            <option key={t.code} value={t.code}>
              {t.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Max scans per sync" htmlFor="ig-max" error={badMax ? '1 to 200' : undefined}>
        <Input
          id="ig-max"
          type="number"
          min={1}
          max={200}
          value={Number.isFinite(v.maxPerSync) ? v.maxPerSync : ''}
          onChange={(e) => setV({ ...v, maxPerSync: Math.trunc(Number(e.target.value)) })}
        />
      </Field>
      <Button
        className={badMax ? 'mb-6' : undefined}
        disabled={busy || !dirty || badMax}
        onClick={() => void onSave(v)}
      >
        Save defaults
      </Button>
    </div>
  );
}
