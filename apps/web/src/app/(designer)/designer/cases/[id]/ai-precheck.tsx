'use client';
/**
 * Phase 4 (integrations-ai): designer "AI pre-check" panel — scan quality with the
 * full report, suggested case type, estimated minutes and the AI prep package
 * (oriented, cleaned scans) to start the design from.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ScanQualitySummary } from '@/components/customer/scan-quality-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { errorMessage, LoadingBlock } from '@/components/ui/states';
import { api, browserUrl } from '@/lib/api/client';
import { fmt, useT } from '@/lib/i18n/client';

export function AiPrecheckPanel({
  caseId,
  caseTypeCode,
}: {
  caseId: string;
  caseTypeCode: string;
}) {
  const qc = useQueryClient();
  const dz = useT('designer');
  const t = dz.ai;
  const key = ['ai-precheck', caseId];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.designer.aiPrecheck(caseId),
    retry: false,
    refetchInterval: (s) =>
      s.state.data &&
      (s.state.data.quality.pending ||
        s.state.data.draft?.status === 'PENDING' ||
        s.state.data.draft?.status === 'RUNNING')
        ? 4_000
        : false,
  });
  const [busy, setBusy] = useState(false);
  if (q.isError) return null; // API without Phase 4 or no access: hide quietly
  const d = q.data;
  const running = d?.draft && (d.draft.status === 'PENDING' || d.draft.status === 'RUNNING');
  return (
    <Card>
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <Sparkles className="size-4 text-success" aria-hidden /> {t.title}
          </span>
        }
        description={
          d
            ? fmt(d.aiEnabledForCaseType ? t.provider : t.offForType, {
                provider: d.aiEnabledForCaseType
                  ? d.provider.toLowerCase().replace('_', ' ')
                  : fmt(t.provider, { provider: d.provider.toLowerCase().replace('_', ' ') }),
              })
            : undefined
        }
        actions={
          <Button
            size="sm"
            variant="secondary"
            disabled={busy || !!running}
            onClick={async () => {
              setBusy(true);
              try {
                qc.setQueryData(key, await api.designer.buildAiDraft(caseId));
                toast.success(t.building);
              } catch (e) {
                toast.error(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {d?.draft ? t.rebuild : t.build}
          </Button>
        }
      />
      {!d ? (
        <LoadingBlock rows={3} />
      ) : (
        <div className="space-y-4">
          {d.quality.files.length ? (
            <ScanQualitySummary q={d.quality} staff />
          ) : (
            <p className="text-small text-ink-muted">{t.noScans}</p>
          )}
          {d.quality.suggestedCaseTypeCode && d.quality.suggestedCaseTypeCode !== caseTypeCode ? (
            <p className="rounded-card bg-mint-200 p-2 text-small text-ink">
              {fmt(t.mismatch, {
                suggested: d.quality.suggestedCaseTypeCode.toLowerCase().replace(/_/g, ' '),
                ordered: caseTypeCode.toLowerCase().replace(/_/g, ' '),
              })}
            </p>
          ) : null}
          {d.quality.estimatedDesignerMinutes !== null ? (
            <p className="text-small">
              {t.estimated}{' '}
              <strong>{fmt(t.minutes, { n: d.quality.estimatedDesignerMinutes })}</strong>
            </p>
          ) : null}
          {d.draft ? (
            <div className="border-t border-border pt-3">
              <div className="mb-2 flex items-center gap-2">
                <p className="text-small font-semibold">{t.prepPackage}</p>
                <Badge
                  tone={
                    d.draft.status === 'READY'
                      ? 'success'
                      : d.draft.status === 'FAILED'
                        ? 'danger'
                        : 'neutral'
                  }
                >
                  {(t.status as Record<string, string>)[d.draft.status] ??
                    d.draft.status.toLowerCase()}
                </Badge>
              </div>
              {d.draft.files.length ? (
                <ul className="space-y-1">
                  {d.draft.files.map((f) => (
                    <li
                      key={f.fileId}
                      className="flex items-center justify-between gap-2 text-small"
                    >
                      <span className="truncate" title={f.name}>
                        {f.name}
                      </span>
                      <Button
                        size="iconSm"
                        variant="ghost"
                        aria-label={fmt(dz.common.download, { name: f.name })}
                        onClick={async () => {
                          try {
                            const r = await api.files.downloadLink(f.fileId);
                            window.open(browserUrl(r.url), '_blank', 'noopener');
                          } catch (e) {
                            toast.error(errorMessage(e));
                          }
                        }}
                      >
                        <Download className="size-4" />
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {d.draft.notes.length ? (
                <ul className="mt-2 list-disc space-y-0.5 ps-5 text-caption text-ink-muted">
                  {[...new Set(d.draft.notes)].map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              ) : null}
              {d.draft.error ? (
                <p className="mt-1 text-caption text-danger">{d.draft.error}</p>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </Card>
  );
}
