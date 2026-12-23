'use client';
/**
 * Phase 4 (integrations-ai): "Connected scanners" — connect a scanner cloud
 * (demo scanner locally; 3Shape / Medit / iTero once partner access exists),
 * paste a share link or email scans in, then turn an imported scan into an order.
 * Same flows as the app's ConnectedScannersScreen.
 */
import type { ConnectorInfo, ScannerConnectionDto, ScannerImportDto } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Link2, Plug, RefreshCw, ScanLine, Unplug, Wand2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shell/page-header';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { EmptyState, ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { api } from '@/lib/api/client';
import { bytes } from '@/lib/format';
import { fmt, plural, useFormat, useLocale, useT } from '@/lib/i18n/client';

const k = {
  connectors: ['integrations', 'connectors'] as const,
  connections: ['integrations', 'connections'] as const,
  imports: ['integrations', 'imports'] as const,
};

const IMPORT_TONE: Record<ScannerImportDto['status'], BadgeTone> = {
  NEW: 'mint',
  IMPORTING: 'neutral',
  IMPORTED: 'success',
  ATTACHED: 'success',
  FAILED: 'danger',
  IGNORED: 'neutral',
};

/** "36, 37" → [36, 37]; null when any number isn't an FDI tooth. */
export function parseTeeth(text: string): number[] | null {
  const nums = text
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((t) => Number(t));
  if (!nums.length) return null;
  return nums.every((n) => Number.isInteger(n) && n >= 11 && n <= 48 && n % 10 >= 1 && n % 10 <= 8)
    ? nums
    : null;
}

export function Scanners({ justConnected }: { justConnected: boolean }) {
  const tAll = useT('account');
  const t = tAll.scanners;
  const locale = useLocale();
  const { ago } = useFormat();
  const qc = useQueryClient();
  const connectors = useQuery({
    queryKey: k.connectors,
    queryFn: () => api.integrations.connectors(),
  });
  const connections = useQuery({
    queryKey: k.connections,
    queryFn: () => api.integrations.connections(),
  });
  const imports = useQuery({
    queryKey: k.imports,
    queryFn: () => api.integrations.imports(),
    refetchInterval: 60_000,
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [inbound, setInbound] = useState<string | null>(null);
  const [disconnect, setDisconnect] = useState<ScannerConnectionDto | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['integrations'] });

  useEffect(() => {
    if (justConnected) toast.success(t.connectedToast);
  }, [justConnected, t.connectedToast]);

  async function act<T>(key: string, fn: () => Promise<T>, ok?: (r: T) => string | null) {
    setBusy(key);
    try {
      const r = await fn();
      const msg = ok?.(r);
      if (msg) toast.success(msg);
      await refresh();
      return r;
    } catch (e) {
      toast.error(errorMessage(e));
      return undefined;
    } finally {
      setBusy(null);
    }
  }

  async function connect(c: ConnectorInfo) {
    const r = await act(`connect-${c.code}`, () =>
      api.integrations.connect({
        connector: c.code,
        ...(c.auth === 'OAUTH2' ? { redirectUri: `${window.location.origin}/app/scanners` } : {}),
        ...(c.code === 'MOCK' ? { accountLabel: t.demoScanner } : {}),
      }),
    );
    if (!r) return;
    if (r.authorizeUrl) window.location.assign(r.authorizeUrl);
    else {
      if (r.connection?.inboundAddress) setInbound(r.connection.inboundAddress);
      toast.success(fmt(t.connected, { name: c.name }));
    }
  }

  const linked = new Set((connections.data ?? []).map((c) => c.connector));

  return (
    <>
      <PageHeader eyebrow={t.eyebrow} title={t.title} description={t.body} />
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader
              title={t.imported}
              description={t.importedBody}
              actions={
                <Button size="sm" variant="ghost" onClick={() => void refresh()}>
                  <RefreshCw className="size-3.5" aria-hidden /> {tAll.common.refresh}
                </Button>
              }
            />
            {imports.isPending ? (
              <LoadingBlock rows={3} />
            ) : imports.isError ? (
              <ErrorState error={imports.error} onRetry={() => imports.refetch()} />
            ) : imports.data.length === 0 ? (
              <EmptyState title={t.noScans} icon={<ScanLine className="size-6" aria-hidden />}>
                {t.noScansBody}
              </EmptyState>
            ) : (
              <ul className="flex flex-col gap-3">
                {imports.data.map((i) => (
                  <ImportRow key={i.id} i={i} busy={busy} act={act} />
                ))}
              </ul>
            )}
          </Card>

          <ShareLink busy={busy} act={act} />
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title={t.yourConnections} />
            {connections.isPending ? (
              <LoadingBlock rows={2} />
            ) : connections.isError ? (
              <ErrorState error={connections.error} onRetry={() => connections.refetch()} />
            ) : connections.data.length === 0 ? (
              <p className="text-small text-ink-muted">{t.nothingConnected}</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {connections.data.map((c) => (
                  <li
                    key={c.id}
                    className="rounded-card border border-border bg-surface-raised p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold">{c.connectorName}</p>
                      <Badge
                        tone={
                          c.status === 'ACTIVE'
                            ? 'success'
                            : c.status === 'NEEDS_REAUTH'
                              ? 'warning'
                              : 'danger'
                        }
                      >
                        {c.status === 'NEEDS_REAUTH'
                          ? t.reconnect
                          : ((t.connectionStatus as Record<string, string>)[c.status] ??
                            c.status.toLowerCase())}
                      </Badge>
                    </div>
                    <p className="text-caption text-ink-muted">
                      {c.displayName ?? c.externalAccountId} ·{' '}
                      {plural(locale, c.importsCount, t.scans)}
                      {c.lastSyncAt ? ` · ${fmt(t.synced, { ago: ago(c.lastSyncAt) })}` : ''}
                    </p>
                    {c.lastError ? (
                      <p className="mt-1 text-caption text-danger">{c.lastError}</p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {c.connector !== 'SHARE_LINK' && c.connector !== 'DEXIS' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!!busy}
                          onClick={() =>
                            void act(
                              `sync-${c.id}`,
                              () => api.integrations.sync(c.id),
                              (r) =>
                                r.imported
                                  ? plural(locale, r.imported, t.newScans)
                                  : r.status === 'FAILED'
                                    ? null
                                    : t.noNewScans,
                            )
                          }
                        >
                          <RefreshCw className="size-3.5" aria-hidden /> {t.syncNow}
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!!busy}
                          onClick={async () => {
                            const r = await act(`rot-${c.id}`, () =>
                              api.integrations.rotateInboundAddress(c.id),
                            );
                            if (r?.inboundAddress) setInbound(r.inboundAddress);
                          }}
                        >
                          {t.newEmail}
                        </Button>
                      )}
                      {c.connector === 'MOCK' ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={!!busy}
                          onClick={() =>
                            void act(
                              `sim-${c.id}`,
                              () => api.integrations.simulateMock(c.id),
                              () => t.demoSent,
                            )
                          }
                        >
                          <Wand2 className="size-3.5" aria-hidden /> {t.simulate}
                        </Button>
                      ) : null}
                      <Button size="sm" variant="ghost" onClick={() => setDisconnect(c)}>
                        <Unplug className="size-3.5" aria-hidden /> {t.disconnect}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {inbound ? (
              <div className="mt-3 rounded-card bg-mint-200 p-3 text-small text-ink" role="status">
                <p className="font-semibold">{t.inboundTitle}</p>
                <p className="break-all font-mono" dir="ltr">
                  {inbound}
                </p>
                <Button
                  size="sm"
                  variant="ghost"
                  className="mt-1"
                  onClick={() => {
                    void navigator.clipboard?.writeText(inbound);
                    toast.success(tAll.common.copied);
                  }}
                >
                  <Copy className="size-3.5" aria-hidden /> {tAll.common.copy}
                </Button>
                <p className="text-caption">{t.inboundBody}</p>
              </div>
            ) : null}
          </Card>

          <Card>
            <CardHeader title={t.addScanner} />
            {connectors.isPending ? (
              <LoadingBlock rows={3} />
            ) : connectors.isError ? (
              <ErrorState error={connectors.error} onRetry={() => connectors.refetch()} />
            ) : (
              <ul className="flex flex-col gap-3">
                {connectors.data.map((c) => {
                  const soon = c.availability === 'PARTNER_REQUIRED' && !c.configured;
                  return (
                    <li key={c.code} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold">{c.name}</p>
                        <p className="text-caption text-ink-muted">{c.description}</p>
                      </div>
                      {soon ? (
                        <Badge tone="neutral">{t.comingSoon}</Badge>
                      ) : linked.has(c.code) && c.code !== 'MOCK' ? (
                        <Badge tone="success">{t.connectedBadge}</Badge>
                      ) : (
                        <Button size="sm" disabled={!!busy} onClick={() => void connect(c)}>
                          <Plug className="size-3.5" aria-hidden /> {t.connect}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={!!disconnect}
        onOpenChange={(v) => !v && setDisconnect(null)}
        danger
        requireReason={false}
        title={fmt(t.disconnectTitle, { name: disconnect?.connectorName ?? '' })}
        description={t.disconnectBody}
        confirmLabel={t.disconnect}
        onConfirm={async () => {
          if (!disconnect) return;
          await act(
            `dis-${disconnect.id}`,
            () => api.integrations.disconnect(disconnect.id),
            () => t.disconnected,
          );
          setDisconnect(null);
        }}
      />
    </>
  );
}

type Act = <T>(
  key: string,
  fn: () => Promise<T>,
  ok?: (r: T) => string | null,
) => Promise<T | undefined>;

function ImportRow({ i, busy, act }: { i: ScannerImportDto; busy: string | null; act: Act }) {
  const t = useT('account').scanners;
  const { ago } = useFormat();
  const router = useRouter();
  const [teeth, setTeeth] = useState(i.teeth.join(', '));
  const [err, setErr] = useState<string | null>(null);
  const open = i.status === 'NEW' || i.status === 'FAILED';
  return (
    <li className="rounded-card border border-border bg-surface-raised p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{i.title ?? i.externalId}</p>
          <p className="text-caption text-ink-muted">
            {i.connector.replace('_', ' ').toLowerCase()} ·{' '}
            {i.scannedAt ? ago(i.scannedAt) : ago(i.createdAt)}
            {i.patientRef ? ` · ${i.patientRef}` : ''}
          </p>
        </div>
        <Badge tone={IMPORT_TONE[i.status]}>
          {(t.importStatus as Record<string, string>)[i.status] ?? i.status.toLowerCase()}
        </Badge>
      </div>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {i.files.map((f) => (
          <li key={f.externalFileId}>
            <Badge tone="outline">
              {f.name}
              {f.sizeBytes ? ` · ${bytes(f.sizeBytes)}` : ''}
            </Badge>
          </li>
        ))}
      </ul>
      {i.error ? <p className="mt-2 text-caption text-danger">{i.error}</p> : null}
      {open ? (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label={t.teethFdi} htmlFor={`teeth-${i.id}`} error={err} className="w-48">
            <Input
              id={`teeth-${i.id}`}
              value={teeth}
              placeholder={t.teethPlaceholder}
              onChange={(e) => setTeeth(e.target.value)}
            />
          </Field>
          <Button
            disabled={!!busy}
            onClick={async () => {
              const teethList = parseTeeth(teeth);
              if (!teethList) return setErr(t.teethError);
              setErr(null);
              const r = await act(
                `imp-${i.id}`,
                () => api.integrations.importToCase(i.id, { teeth: teethList }),
                () => t.draftCreated,
              );
              if (r?.caseId) router.push(`/app/new?draft=${r.caseId}`);
            }}
          >
            {t.createOrder}
          </Button>
          <Button
            variant="ghost"
            disabled={!!busy}
            onClick={() =>
              void act(
                `ign-${i.id}`,
                () => api.integrations.ignore(i.id),
                () => t.hidden,
              )
            }
          >
            {t.ignore}
          </Button>
        </div>
      ) : i.caseId ? (
        <Button
          size="sm"
          variant="secondary"
          className="mt-3"
          onClick={() => router.push(`/app/cases/${i.caseId}`)}
        >
          {fmt(t.openCase, { ref: i.caseReference ?? t.caseWord })}
        </Button>
      ) : null}
    </li>
  );
}

function ShareLink({ busy, act }: { busy: string | null; act: Act }) {
  const t = useT('account').scanners;
  const [url, setUrl] = useState('');
  return (
    <Card>
      <CardHeader title={t.linkTitle} description={t.linkBody} />
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await act(
            'share',
            () => api.integrations.shareLink({ url: url.trim() }),
            () => t.scanImported,
          );
          if (r) setUrl('');
        }}
      >
        <Field label={t.downloadLink} htmlFor="share-url" className="min-w-0 flex-1">
          <Input
            id="share-url"
            type="url"
            required
            placeholder="https://…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </Field>
        <Button type="submit" disabled={!!busy || !url.trim()}>
          <Link2 className="size-4" aria-hidden /> {t.import}
        </Button>
      </form>
    </Card>
  );
}
