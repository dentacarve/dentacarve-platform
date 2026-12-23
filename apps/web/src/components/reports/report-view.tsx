'use client';
/**
 * Renders any ReportResult (admin reports, customer and designer statements):
 * KPI cards, brand-themed recharts (one chart per currency — never mixed),
 * and tables. Formatting comes from @dd/shared so web, mobile and PDF agree.
 */
import {
  formatReportCell,
  formatReportKpi,
  type ReportColumn,
  type ReportKpi,
  type ReportResult,
  type ReportSection,
  splitReportRows,
} from '@dd/shared';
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
import { Card, CardHeader, StatCard } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';

const NUMERIC = new Set(['int', 'money', 'percent', 'minutes', 'credits']);

export function ReportKpis({ kpis }: { kpis: ReportKpi[] }) {
  if (!kpis.length) return null;
  return (
    <div className="relative mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {kpis.map((k) => (
        <StatCard
          key={`${k.label}-${k.currency ?? ''}`}
          label={k.label}
          value={formatReportKpi(k)}
          hint={k.hint}
        />
      ))}
    </div>
  );
}

function SectionChart({ section }: { section: ReportSection }) {
  const chart = section.chart;
  if (!chart || section.rows.length === 0) return null;
  const cols = new Map(section.columns.map((c) => [c.key, c]));
  const parts = splitReportRows(section.rows, chart.splitBy).slice(0, 4);
  return (
    <div className={parts.length > 1 ? 'grid gap-4 px-5 pb-2 lg:grid-cols-2' : 'px-5 pb-2'}>
      {parts.map((part) => {
        const fmt = (key: string) => (v: unknown) =>
          formatReportCell(Number(v), cols.get(key) ?? { kind: 'int' }, part.rows[0] ?? {});
        const first = chart.series[0]!;
        const Chart = chart.kind === 'line' ? LineChart : BarChart;
        return (
          <figure key={part.key ?? 'all'} className="min-w-0">
            {part.key ? (
              <figcaption className="mb-1 text-caption font-semibold text-ink-muted">
                {part.key}
              </figcaption>
            ) : null}
            <div className="h-56">
              <ResponsiveContainer>
                <Chart data={part.rows} margin={{ left: 4, right: 12, top: 8 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey={chart.x} {...AXIS} />
                  <YAxis {...AXIS} width={84} tickFormatter={fmt(first)} />
                  <Tooltip
                    {...TOOLTIP}
                    formatter={(v, _name, item) =>
                      formatReportCell(
                        Number(v),
                        cols.get(String(item.dataKey)) ?? { kind: 'int' },
                        part.rows[0] ?? {},
                      )
                    }
                  />
                  {chart.series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null}
                  {chart.series.map((s, i) =>
                    chart.kind === 'line' ? (
                      <Line
                        key={s}
                        dataKey={s}
                        name={cols.get(s)?.label ?? s}
                        stroke={SERIES[i % SERIES.length]}
                        strokeWidth={2}
                        dot={false}
                      />
                    ) : (
                      <Bar
                        key={s}
                        dataKey={s}
                        name={cols.get(s)?.label ?? s}
                        fill={SERIES[i % SERIES.length]}
                        radius={[6, 6, 0, 0]}
                      />
                    ),
                  )}
                </Chart>
              </ResponsiveContainer>
            </div>
          </figure>
        );
      })}
    </div>
  );
}

function cellClass(c: ReportColumn) {
  return NUMERIC.has(c.kind)
    ? 'text-right tabular-nums'
    : c.key === 'reference' || c.key === 'number'
      ? 'font-mono text-[12.5px]'
      : '';
}

export function ReportSectionCard({ section }: { section: ReportSection }) {
  return (
    <Card className="relative mb-6">
      <CardHeader
        title={section.title}
        description={
          section.truncated
            ? `${section.description ?? ''} Showing the first ${section.rows.length} rows — export for all.`.trim()
            : section.description
        }
      />
      <SectionChart section={section} />
      {section.rows.length === 0 ? (
        <EmptyState title="No data in this range" />
      ) : (
        <TableWrap className="border-0 bg-transparent">
          <Table>
            <THead>
              <tr>
                {section.columns.map((c) => (
                  <Th key={c.key} className={NUMERIC.has(c.kind) ? 'text-right' : undefined}>
                    {c.label}
                  </Th>
                ))}
              </tr>
            </THead>
            <tbody>
              {section.rows.map((r, i) => (
                <Tr key={i}>
                  {section.columns.map((c) => (
                    <Td key={c.key} className={cellClass(c)}>
                      {formatReportCell(r[c.key], c, r)}
                    </Td>
                  ))}
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </Card>
  );
}

export function ReportView({ result, hideKpis }: { result: ReportResult; hideKpis?: boolean }) {
  return (
    <>
      {hideKpis ? null : <ReportKpis kpis={result.kpis} />}
      {result.sections.map((s) => (
        <ReportSectionCard key={s.key} section={s} />
      ))}
      {result.notes.length ? (
        <p className="text-caption text-ink-muted">{result.notes.join(' ')}</p>
      ) : null}
    </>
  );
}
