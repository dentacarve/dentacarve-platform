'use client';
/**
 * Phase 4 (integrations-ai): automatic scan pre-check feedback, shown right after
 * upload (new order), on draft case detail and (with the full report) in the
 * designer workbench. Polls while a check is running.
 */
import type { CaseScanQuality, ScanAnalysisDto, ScanVerdict } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, Meter } from '@/components/ui/card';
import { errorMessage } from '@/components/ui/states';
import { useTrackOnce } from '@/lib/analytics';
import { api } from '@/lib/api/client';
import { notify } from '@/lib/api/hooks';
import { fmt, useT } from '@/lib/i18n/client';

export const scanQualityKey = (caseId: string) => ['scan-quality', caseId] as const;

/** English labels + tones (tones are used everywhere; UI text comes from caseKit.scan.verdict). */
export const VERDICT: Record<ScanVerdict, { label: string; tone: BadgeTone }> = {
  OK: { label: 'Scans look good', tone: 'success' },
  WARN: { label: 'Check these scans', tone: 'warning' },
  BLOCK: { label: 'Scan quality too low', tone: 'danger' },
};

export function useScanQuality(
  caseId: string | null | undefined,
  opts: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: scanQualityKey(caseId ?? ''),
    queryFn: () => api.scanQuality.get(caseId!),
    enabled: !!caseId && opts.enabled !== false,
    retry: false,
    refetchInterval: (q) => (q.state.data?.pending ? 3_000 : false),
  });
}

function scoreTone(f: ScanAnalysisDto): 'forest' | 'warning' | 'danger' {
  return f.verdict === 'BLOCK' ? 'danger' : f.verdict === 'WARN' ? 'warning' : 'forest';
}

function FileRow({ f, staff }: { f: ScanAnalysisDto; staff: boolean }) {
  const t = useT('caseKit').scan;
  const running = f.status === 'PENDING' || f.status === 'RUNNING';
  return (
    <li className="rounded-card border border-border bg-surface-raised p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 truncate text-small font-semibold" title={f.fileName}>
          {f.fileName}
          <span className="ms-2 font-normal text-ink-muted">
            {(f.slot ?? f.kind).toLowerCase().replace(/_/g, ' ')}
          </span>
        </p>
        {running ? (
          <span className="flex items-center gap-1 text-caption text-ink-muted">
            <Loader2 className="size-3.5 animate-spin" aria-hidden /> {t.checking}
          </span>
        ) : f.status === 'DONE' && f.score !== null ? (
          <span className="flex items-center gap-2">
            {f.verdict ? <Badge tone={VERDICT[f.verdict].tone}>{f.score}/100</Badge> : null}
          </span>
        ) : f.status === 'SKIPPED' ? (
          <Badge tone="neutral">{t.notChecked}</Badge>
        ) : (
          <Badge tone="neutral">{t.checkFailed}</Badge>
        )}
      </div>
      {f.status === 'DONE' && f.score !== null ? (
        <div className="mt-2">
          <Meter
            value={f.score}
            max={100}
            tone={scoreTone(f)}
            label={fmt(t.scoreOf, { file: f.fileName })}
          />
        </div>
      ) : null}
      {f.summary && !running ? <p className="mt-2 text-small">{f.summary}</p> : null}
      {f.issues.length && !running ? (
        <ul className="mt-1 list-disc space-y-0.5 ps-5 text-small text-ink-muted">
          {f.issues
            .filter((i) => staff || i.severity !== 'info')
            .map((i) => (
              <li key={i.code}>{i.message}</li>
            ))}
        </ul>
      ) : null}
      {f.status === 'SKIPPED' || f.status === 'FAILED' ? (
        <p className="mt-1 text-caption text-ink-muted">
          {f.status === 'SKIPPED' ? t.skipped : t.failed}
        </p>
      ) : null}
      {staff && f.status === 'DONE' ? (
        <p className="mt-1 text-caption text-ink-muted">
          {fmt(t.staffMeta, {
            jaw: f.jaw?.toLowerCase() ?? '—',
            regions: f.toothRegions ?? '—',
            engine: f.engine ?? '—',
          })}
        </p>
      ) : null}
    </li>
  );
}

export function ScanQualitySummary({ q, staff = false }: { q: CaseScanQuality; staff?: boolean }) {
  const t = useT('caseKit').scan;
  return (
    <div className="space-y-3">
      {q.verdict ? (
        <div className="flex flex-wrap items-center gap-2">
          {q.verdict === 'OK' ? (
            <CheckCircle2 className="size-4 text-success" aria-hidden />
          ) : q.verdict === 'WARN' ? (
            <AlertTriangle className="size-4 text-warning" aria-hidden />
          ) : (
            <ShieldAlert className="size-4 text-danger" aria-hidden />
          )}
          <Badge tone={VERDICT[q.verdict].tone}>{t.verdict[q.verdict]}</Badge>
          {q.estimatedDesignerMinutes !== null && staff ? (
            <span className="text-caption text-ink-muted">
              {fmt(t.designTime, { minutes: q.estimatedDesignerMinutes })}
            </span>
          ) : null}
        </div>
      ) : null}
      {q.submitBlocked ? (
        <p role="alert" className="rounded-card bg-danger-bg p-3 text-small text-danger">
          {t.blocked}
        </p>
      ) : q.verdict === 'BLOCK' ? (
        <p className="rounded-card bg-warning-bg p-3 text-small text-warning">
          {staff ? t.staffWarn : t.blockWarn}
        </p>
      ) : null}
      <ul className="space-y-2">
        {q.files.map((f) => (
          <FileRow key={f.fileId} f={f} staff={staff} />
        ))}
      </ul>
    </div>
  );
}

/** Customer card: hidden when there is nothing to check (or the API predates the feature). */
export function ScanQualityPanel({
  caseId,
  className,
  watch,
}: {
  caseId: string | null | undefined;
  className?: string;
  /** Refetch when this changes (e.g. finished uploads). */ watch?: number;
}) {
  const qc = useQueryClient();
  const t = useT('caseKit').scan;
  const q = useScanQuality(caseId);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (caseId && watch) void qc.invalidateQueries({ queryKey: scanQualityKey(caseId) });
  }, [caseId, watch, qc]);
  // Once per case + verdict, when a settled pre-check result is on screen (no file names / text).
  const settled = q.data && !q.data.pending && q.data.verdict ? q.data : null;
  useTrackOnce(
    'scan_check_result',
    settled ? `${settled.caseId}:${settled.verdict}` : null,
    () => ({
      case_id: settled?.caseId,
      verdict: settled?.verdict ?? undefined,
      issues: settled?.files.reduce(
        (n, f) => n + f.issues.filter((i) => i.severity !== 'info').length,
        0,
      ),
    }),
  );
  if (!caseId || q.isError || !q.data || q.data.files.length === 0) return null;
  return (
    <Card className={className}>
      <CardHeader
        title={t.title}
        description={q.data.pending ? t.pending : t.description}
        actions={
          <Button
            size="sm"
            variant="ghost"
            disabled={busy || q.data.pending}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await api.scanQuality.rerun(caseId);
                qc.setQueryData(scanQualityKey(caseId), r);
                notify(r, t.checkingAgain);
              } catch (e) {
                toast.error(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <RefreshCw className="size-3.5" aria-hidden /> {t.checkAgain}
          </Button>
        }
      />
      <ScanQualitySummary q={q.data} />
    </Card>
  );
}
