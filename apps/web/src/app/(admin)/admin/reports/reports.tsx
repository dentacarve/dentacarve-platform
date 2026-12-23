'use client';
/**
 * Admin reports (the earlier app app/(admin)/admin/reports pattern: pick a report + period,
 * view on screen, export; long ranges go to the background queue and land in
 * "Recent runs" + an email when ready).
 */
import { isApiError, reportPaths } from '@dd/api-client';
import {
  type AdminReportType,
  type ReportFormat,
  type ReportGroupBy,
  type ReportQueryInput,
  toIsoDay,
} from '@dd/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Download, FileSpreadsheet, FileText, Play } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ReportView } from '@/components/reports/report-view';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { api, browserUrl } from '@/lib/api/client';
import { bytes, dateTime, titleCase } from '@/lib/format';
import { track } from '@/lib/analytics';

const RUN_TONE = {
  QUEUED: 'neutral',
  RUNNING: 'mint',
  READY: 'success',
  FAILED: 'danger',
  EXPIRED: 'outline',
} as const;

function defaultRange(): { from: string; to: string } {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1));
  return { from: toIsoDay(start), to: toIsoDay(now) };
}

function isTooLarge(e: unknown) {
  return (
    isApiError(e) &&
    e.status === 422 &&
    (e.details as { reason?: string } | undefined)?.reason === 'REPORT_TOO_LARGE'
  );
}

export function Reports() {
  const qc = useQueryClient();
  const catalog = useQuery({ queryKey: ['report-catalog'], queryFn: () => api.reports.catalog() });
  const [type, setType] = useState<AdminReportType | null>(null);
  const [range, setRange] = useState(defaultRange);
  const [groupBy, setGroupBy] = useState<ReportGroupBy>('month');
  const [currency, setCurrency] = useState('');
  const [submitted, setSubmitted] = useState<{ type: AdminReportType; q: ReportQueryInput } | null>(
    null,
  );

  const active = type ?? catalog.data?.reports[0]?.type ?? null;
  const def = catalog.data?.reports.find((r) => r.type === active);
  const query: ReportQueryInput = { ...range, groupBy, ...(currency ? { currency } : {}) };

  const result = useQuery({
    queryKey: ['report', submitted],
    queryFn: () => api.reports.view(submitted!.type, submitted!.q),
    enabled: !!submitted,
    retry: false,
  });
  const runs = useQuery({
    queryKey: ['report-runs'],
    queryFn: () => api.reports.runs({ limit: 20 }),
    refetchInterval: (q) =>
      q.state.data?.some((r) => r.status === 'QUEUED' || r.status === 'RUNNING') ? 4000 : false,
  });
  const background = useMutation({
    mutationFn: (format: ReportFormat) =>
      api.reports.createRun({ type: active!, ...query, format }),
    onSuccess: (_run, format) => {
      if (active) track('admin_export', { report: active, format });
      toast.success("Report queued — we'll email you when it's ready.");
      void qc.invalidateQueries({ queryKey: ['report-runs'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const download = (format: ReportFormat) => {
    if (!active) return;
    track('admin_export', { report: active, format });
    // Authenticated download through the BFF (cookie → bearer); attachment disposition.
    window.open(`/api/bff${reportPaths.export(active, query, format)}`, '_blank', 'noopener');
  };

  return (
    <>
      <PageHeader eyebrow="Admin console · Insights" title="Reports" />
      <Card className="relative mb-6">
        <CardHeader
          title="Run a report"
          description={
            catalog.data
              ? `Times are UTC. Ranges up to ${catalog.data.syncMaxDays} days show on screen; longer ones run in the background (kept ${catalog.data.keepDays} days).`
              : undefined
          }
        />
        {catalog.isPending ? (
          <LoadingBlock rows={2} />
        ) : catalog.isError ? (
          <ErrorState error={catalog.error} onRetry={() => catalog.refetch()} />
        ) : (
          <div className="flex flex-col gap-4 px-5 pb-5">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Report">
              {catalog.data.reports.map((r) => (
                <Button
                  key={r.type}
                  role="tab"
                  aria-selected={r.type === active}
                  size="sm"
                  variant={r.type === active ? 'dark' : 'secondary'}
                  onClick={() => setType(r.type)}
                >
                  {r.title}
                </Button>
              ))}
            </div>
            {def ? <p className="text-small text-ink-muted">{def.description}</p> : null}
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (active) setSubmitted({ type: active, q: query });
              }}
            >
              <Field label="From" htmlFor="r-from" className="w-44">
                <Input
                  id="r-from"
                  type="date"
                  value={range.from}
                  max={range.to}
                  onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
                  required
                />
              </Field>
              <Field label="To" htmlFor="r-to" className="w-44">
                <Input
                  id="r-to"
                  type="date"
                  value={range.to}
                  min={range.from}
                  onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
                  required
                />
              </Field>
              <Field label="Group by" htmlFor="r-group" className="w-36">
                <Select
                  id="r-group"
                  value={groupBy}
                  onChange={(e) => setGroupBy(e.target.value as ReportGroupBy)}
                >
                  <option value="day">Day</option>
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                </Select>
              </Field>
              {active === 'REVENUE' ? (
                <Field label="Currency" htmlFor="r-cur" className="w-32">
                  <Select id="r-cur" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                    <option value="">All</option>
                    <option value="INR">INR</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                  </Select>
                </Field>
              ) : null}
              <Button type="submit" loading={result.isFetching}>
                <Play className="size-4" /> Run
              </Button>
              <Button variant="secondary" onClick={() => download('csv')}>
                <FileSpreadsheet className="size-4" /> CSV
              </Button>
              {def?.pdf ? (
                <Button variant="secondary" onClick={() => download('pdf')}>
                  <FileText className="size-4" /> PDF
                </Button>
              ) : null}
              <Button
                variant="ghost"
                loading={background.isPending}
                onClick={() => background.mutate(def?.pdf ? 'pdf' : 'csv')}
              >
                <Clock className="size-4" /> Run in background
              </Button>
            </form>
          </div>
        )}
      </Card>

      {!submitted ? null : result.isPending ? (
        <LoadingBlock rows={6} label="Building report" />
      ) : result.isError ? (
        isTooLarge(result.error) ? (
          <Card className="relative mb-6">
            <EmptyState
              title="That range is too long to show on screen"
              action={
                <Button
                  loading={background.isPending}
                  onClick={() => background.mutate(def?.pdf ? 'pdf' : 'csv')}
                >
                  <Clock className="size-4" /> Run in background
                </Button>
              }
            >
              {errorMessage(result.error)}
            </EmptyState>
          </Card>
        ) : (
          <Card className="relative mb-6">
            <ErrorState error={result.error} onRetry={() => result.refetch()} />
          </Card>
        )
      ) : (
        <ReportView result={result.data} />
      )}

      <Card className="relative">
        <CardHeader
          title="Recent runs"
          description="Background reports. Links are short-lived; files are removed after the retention period."
        />
        {runs.isPending ? (
          <LoadingBlock rows={3} />
        ) : runs.isError ? (
          <ErrorState error={runs.error} onRetry={() => runs.refetch()} />
        ) : runs.data.length === 0 ? (
          <EmptyState title="No background runs yet">
            Use “Run in background” for long ranges.
          </EmptyState>
        ) : (
          <TableWrap className="border-0 bg-transparent">
            <Table>
              <THead>
                <tr>
                  <Th>Report</Th>
                  <Th>Period</Th>
                  <Th>Requested</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Size</Th>
                  <Th className="text-right">File</Th>
                </tr>
              </THead>
              <tbody>
                {runs.data.map((r) => (
                  <Tr key={r.id}>
                    <Td>
                      {catalog.data?.reports.find((d) => d.type === r.type)?.title ??
                        titleCase(r.type)}{' '}
                      <Badge tone="outline">{r.format.toUpperCase()}</Badge>
                    </Td>
                    <Td className="tabular-nums">
                      {r.from} → {r.to}
                    </Td>
                    <Td>
                      {dateTime(r.createdAt)}
                      {r.requestedByName ? (
                        <span className="text-ink-muted"> · {r.requestedByName}</span>
                      ) : null}
                    </Td>
                    <Td>
                      <Badge tone={RUN_TONE[r.status]}>{titleCase(r.status)}</Badge>
                      {r.error ? (
                        <span className="ml-2 text-caption text-danger">{r.error}</span>
                      ) : null}
                    </Td>
                    <Td className="text-right tabular-nums">
                      {r.sizeBytes ? bytes(r.sizeBytes) : '—'}
                    </Td>
                    <Td className="text-right">
                      <Button
                        size="iconSm"
                        variant="secondary"
                        aria-label={`Download ${r.fileName ?? 'report'}`}
                        disabled={!r.downloadUrl}
                        onClick={() =>
                          r.downloadUrl &&
                          window.open(browserUrl(r.downloadUrl), '_blank', 'noopener')
                        }
                      >
                        <Download className="size-4" />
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
  );
}
