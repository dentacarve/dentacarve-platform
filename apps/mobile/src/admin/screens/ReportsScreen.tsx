import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isApiError } from '@dd/api-client';
import {
  type AdminReportType,
  MAX_REPORT_RANGE_DAYS,
  rangeDays,
  type ReportFormat,
  type ReportGroupBy,
  type ReportQueryInput,
  type ReportRunDto,
  type ReportRunStatus,
  toIsoDay,
} from '@dd/shared';
import { Button } from '../../components/ui';
import { reachableUrl } from '../../lib/api';
import type { Tone } from '../../theme';
import { bytes, dateTime, titleCase } from '../format';
import {
  Actions,
  AdminPage,
  DateRange,
  Empty,
  ErrorNote,
  errorMessage,
  KV,
  Loaded,
  Loading,
  Note,
  Pills,
  RowCard,
  Section,
  SelectField,
  shareBytes,
  useAction,
} from '../kit';
import { adminApi } from '../session';
import { ReportView } from './reports/ReportView';

const RUNS = ['admin', 'report-runs'];
const MIME: Record<ReportFormat, string> = { csv: 'text/csv', pdf: 'application/pdf' };
const RUN_TONE: Record<ReportRunStatus, Tone> = {
  QUEUED: 'neutral',
  RUNNING: 'review',
  READY: 'success',
  FAILED: 'danger',
  EXPIRED: 'neutral',
};
type Currency = '' | 'INR' | 'USD' | 'EUR' | 'GBP';

function defaultRange() {
  const now = new Date();
  return {
    from: toIsoDay(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 2, 1))),
    to: toIsoDay(now),
  };
}

function isTooLarge(e: unknown) {
  return (
    isApiError(e) &&
    e.status === 422 &&
    (e.details as { reason?: string } | undefined)?.reason === 'REPORT_TOO_LARGE'
  );
}

async function shareRun(id: string) {
  // The signed link in the list may have run out while the page was open: ask for a new one.
  const r = await adminApi().reports.run(id);
  if (!r.downloadUrl) throw new Error('This file is no longer available. Run the report again.');
  const res = await fetch(reachableUrl(r.downloadUrl));
  if (!res.ok) throw new Error(`The file could not be downloaded (${res.status}).`);
  await shareBytes(
    new Uint8Array(await res.arrayBuffer()),
    r.fileName ?? `report.${r.format}`,
    MIME[r.format],
  );
}

export function ReportsScreen() {
  const { run, busy } = useAction();
  const catalog = useQuery({
    queryKey: ['admin', 'report-catalog'],
    queryFn: () => adminApi().reports.catalog(),
  });
  const [picked, setPicked] = useState<AdminReportType | null>(null);
  const [range, setRange] = useState(defaultRange);
  const [groupBy, setGroupBy] = useState<ReportGroupBy>('month');
  const [currency, setCurrency] = useState<Currency>('');
  const [submitted, setSubmitted] = useState<{
    type: AdminReportType;
    q: ReportQueryInput;
    /** Makes "Run" build the report again when nothing else changed. */
    n: number;
  } | null>(null);

  const active = picked ?? catalog.data?.reports[0]?.type ?? null;
  const def = catalog.data?.reports.find((r) => r.type === active);
  const query: ReportQueryInput = {
    ...range,
    groupBy,
    ...(active === 'REVENUE' && currency ? { currency } : {}),
  };
  const rangeError =
    range.from > range.to
      ? '"From" must be on or before "To".'
      : rangeDays(range.from, range.to) > MAX_REPORT_RANGE_DAYS
        ? `Pick a period of at most ${MAX_REPORT_RANGE_DAYS} days.`
        : null;
  const blocked = !active || !!rangeError;

  const result = useQuery({
    queryKey: ['admin', 'report', submitted],
    queryFn: () => adminApi().reports.view(submitted!.type, submitted!.q),
    enabled: !!submitted,
    retry: false,
  });
  const runs = useQuery({
    queryKey: RUNS,
    queryFn: () => adminApi().reports.runs({ limit: 20 }),
    refetchInterval: (q) =>
      q.state.data?.some((r) => r.status === 'QUEUED' || r.status === 'RUNNING') ? 4000 : false,
  });

  const share = (format: ReportFormat) =>
    void run(format, async () => {
      if (!active) return;
      const data = await adminApi().reports.exportFile(active, query, format);
      await shareBytes(
        new Uint8Array(data),
        `${active.toLowerCase()}-${range.from}-${range.to}.${format}`,
        MIME[format],
      );
    });
  const queueRun = (type: AdminReportType, q: ReportQueryInput) => {
    const pdf = catalog.data?.reports.find((r) => r.type === type)?.pdf;
    void run(
      'background',
      () => adminApi().reports.createRun({ type, ...q, format: pdf ? 'pdf' : 'csv' }),
      { success: "Report queued. We'll email you when it's ready.", invalidate: [RUNS] },
    );
  };

  return (
    <AdminPage
      title="Reports"
      onRefresh={() =>
        Promise.all([catalog.refetch(), runs.refetch(), submitted ? result.refetch() : null])
      }
    >
      <Loaded query={catalog}>
        {(c) =>
          c.reports.length ? (
            <Section
              title="Run a report"
              description={`Times are UTC. Ranges up to ${c.syncMaxDays} days show on screen; longer ones run in the background (kept ${c.keepDays} days).`}
            >
              <Pills<AdminReportType>
                options={c.reports.map((r) => ({ value: r.type, label: r.title }))}
                value={active ?? c.reports[0]!.type}
                onChange={setPicked}
              />
              {def ? <Note>{def.description}</Note> : null}
              <DateRange from={range.from} to={range.to} onChange={setRange} />
              {rangeError ? <Note tone="danger">{rangeError}</Note> : null}
              <SelectField<ReportGroupBy>
                label="Group by"
                value={groupBy}
                onChange={setGroupBy}
                options={[
                  { value: 'day', label: 'Day' },
                  { value: 'week', label: 'Week' },
                  { value: 'month', label: 'Month' },
                ]}
              />
              {active === 'REVENUE' ? (
                <SelectField<Currency>
                  label="Currency"
                  value={currency}
                  onChange={setCurrency}
                  options={[
                    { value: '', label: 'All' },
                    { value: 'INR', label: 'INR' },
                    { value: 'USD', label: 'USD' },
                    { value: 'EUR', label: 'EUR' },
                    { value: 'GBP', label: 'GBP' },
                  ]}
                />
              ) : null}
              <Button
                label="Run"
                loading={result.isFetching}
                disabled={blocked}
                onPress={() =>
                  active && setSubmitted((s) => ({ type: active, q: query, n: (s?.n ?? 0) + 1 }))
                }
              />
              <Actions>
                <Button
                  label="CSV"
                  size="md"
                  variant="ghost"
                  loading={busy === 'csv'}
                  disabled={blocked || !!busy}
                  onPress={() => share('csv')}
                />
                {def?.pdf ? (
                  <Button
                    label="PDF"
                    size="md"
                    variant="ghost"
                    loading={busy === 'pdf'}
                    disabled={blocked || !!busy}
                    onPress={() => share('pdf')}
                  />
                ) : null}
                <Button
                  label="Run in background"
                  size="md"
                  variant="ghost"
                  loading={busy === 'background'}
                  disabled={blocked || !!busy}
                  onPress={() => active && queueRun(active, query)}
                />
              </Actions>
            </Section>
          ) : (
            <Empty title="No reports for your role" />
          )
        }
      </Loaded>

      {!submitted ? null : result.isPending ? (
        <Loading />
      ) : result.isError ? (
        <Section>
          {isTooLarge(result.error) ? (
            <>
              <Empty
                title="That range is too long to show on screen"
                body={errorMessage(result.error)}
              />
              <Button
                label="Run in background"
                size="md"
                variant="ghost"
                loading={busy === 'background'}
                disabled={!!busy}
                onPress={() => queueRun(submitted.type, submitted.q)}
              />
            </>
          ) : (
            <ErrorNote error={result.error} onRetry={() => void result.refetch()} />
          )}
        </Section>
      ) : (
        <ReportView key={submitted.n} result={result.data} />
      )}

      <Section
        title="Recent runs"
        description="Background reports. Files are removed after the retention period."
      />
      <Loaded query={runs}>
        {(rows) =>
          rows.length ? (
            rows.map((r) => (
              <RunCard
                key={r.id}
                r={r}
                title={catalog.data?.reports.find((d) => d.type === r.type)?.title}
                loading={busy === r.id}
                disabled={!!busy}
                onShare={() => void run(r.id, () => shareRun(r.id))}
              />
            ))
          ) : (
            <Empty title="No background runs yet" body='Use "Run in background" for long ranges.' />
          )
        }
      </Loaded>
    </AdminPage>
  );
}

function RunCard({
  r,
  title,
  loading,
  disabled,
  onShare,
}: {
  r: ReportRunDto;
  title?: string;
  loading: boolean;
  disabled: boolean;
  onShare: () => void;
}) {
  return (
    <RowCard
      title={`${title ?? titleCase(r.type)} (${r.format.toUpperCase()})`}
      subtitle={`${r.from} to ${r.to}`}
      chip={{ label: titleCase(r.status), tone: RUN_TONE[r.status] }}
    >
      <KV
        label="Requested"
        value={`${dateTime(r.createdAt)}${r.requestedByName ? ` by ${r.requestedByName}` : ''}`}
      />
      {r.sizeBytes ? <KV label="Size" value={bytes(r.sizeBytes)} /> : null}
      {r.error ? <Note tone="danger">{r.error}</Note> : null}
      {r.downloadUrl ? (
        <Actions>
          <Button
            label="Share file"
            size="md"
            variant="ghost"
            loading={loading}
            disabled={disabled}
            onPress={onShare}
          />
        </Actions>
      ) : null}
    </RowCard>
  );
}
