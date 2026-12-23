import { useState } from 'react';
import { View } from 'react-native';
import {
  formatReportCell,
  formatReportKpi,
  type ReportColumn,
  type ReportResult,
  type ReportRow,
  type ReportSection,
  splitReportRows,
} from '@dd/shared';
import { Text } from '../../../components/ui';
import { spacing } from '../../../theme';
import { Bars, Empty, KV, LineChart, Note, Row, Section, Sheet, Stats } from '../../kit';
import { ColumnChart } from './ColumnChart';
import { MoreRows } from './MoreRows';

const NUMERIC: ReadonlySet<string> = new Set(['int', 'money', 'percent', 'minutes', 'credits']);
/** Columns that run in time order: upright bars. Anything else is a list of names: flat bars. */
const TIME_AXES: ReadonlySet<string> = new Set(['period', 'cohort']);
const MAX_NAMES = 10;

function SectionChart({ section }: { section: ReportSection }) {
  const chart = section.chart;
  if (!chart || !section.rows.length) return null;
  const cols = new Map(section.columns.map((c) => [c.key, c]));
  return (
    <>
      {splitReportRows(section.rows, chart.splitBy)
        .slice(0, 4)
        .map((part) => {
          const labels = part.rows.map((r) => String(r[chart.x] ?? '—'));
          const format = (key: string) => (n: number) =>
            formatReportCell(n, cols.get(key) ?? { kind: 'int' }, part.rows[0] ?? {});
          const series = chart.series.map((key) => ({
            name: cols.get(key)?.label ?? key,
            values: part.rows.map((r) => Number(r[key] ?? 0)),
          }));
          const first = format(chart.series[0]!);
          return (
            <View key={part.key ?? 'all'} style={{ gap: spacing[2] }}>
              {part.key ? (
                <Text variant="small" weight="600">
                  {part.key}
                </Text>
              ) : null}
              {chart.kind === 'line' ? (
                <LineChart labels={labels} series={series} format={first} />
              ) : TIME_AXES.has(chart.x) ? (
                <ColumnChart labels={labels} series={series} format={first} />
              ) : (
                series.map((s, k) => (
                  <View key={s.name} style={{ gap: spacing[2] }}>
                    {series.length > 1 ? <Text variant="small">{s.name}</Text> : null}
                    <Bars
                      format={format(chart.series[k]!)}
                      data={labels
                        .slice(0, MAX_NAMES)
                        .map((label, i) => ({ label, value: s.values[i] ?? 0 }))}
                    />
                  </View>
                ))
              )}
              {chart.kind === 'bar' && !TIME_AXES.has(chart.x) && labels.length > MAX_NAMES ? (
                <Note>{`The chart shows the first ${MAX_NAMES} of ${labels.length}. All rows are below.`}</Note>
              ) : null}
            </View>
          );
        })}
    </>
  );
}

function SectionCard({ section }: { section: ReportSection }) {
  const [open, setOpen] = useState<ReportRow | null>(null);
  const cell = (c: ReportColumn, r: ReportRow) => formatReportCell(r[c.key], c, r);
  const texts = section.columns.filter((c) => !NUMERIC.has(c.kind));
  const numbers = section.columns.filter((c) => NUMERIC.has(c.kind));
  const main =
    numbers.find((c) => c.key === section.chart?.series[0]) ??
    numbers.find((c) => c.kind === 'money') ??
    numbers[0];
  const title = texts[0] ?? section.columns[0];
  const description = section.truncated
    ? `${section.description ?? ''} Showing the first ${section.rows.length} rows. Export for all.`.trim()
    : section.description;
  return (
    <Section title={section.title} description={description}>
      <SectionChart section={section} />
      {section.rows.length && title ? (
        <>
          {main ? (
            <Note>{`Value on the right: ${main.label}. Tap a row for the rest.`}</Note>
          ) : null}
          <MoreRows
            rows={section.rows}
            render={(r) => (
              <Row
                title={cell(title, r)}
                subtitle={texts
                  .filter((c) => c !== title && r[c.key] !== null && r[c.key] !== '')
                  .map((c) => (c.kind === 'date' ? `${c.label} ${cell(c, r)}` : cell(c, r)))
                  .join(' · ')}
                meta={numbers
                  .filter((c) => c !== main)
                  .slice(0, 3)
                  .map((c) => `${c.label} ${cell(c, r)}`)
                  .join(' · ')}
                value={main ? cell(main, r) : undefined}
                onPress={() => setOpen(r)}
              />
            )}
          />
        </>
      ) : (
        <Empty title="No data in this range" />
      )}
      <Sheet
        open={!!open}
        onClose={() => setOpen(null)}
        title={open && title ? cell(title, open) : section.title}
        description={section.title}
      >
        {open
          ? section.columns.map((c) => <KV key={c.key} label={c.label} value={cell(c, open)} />)
          : null}
      </Sheet>
    </Section>
  );
}

/** Any report on screen: numbers, charts (one per currency) and rows. */
export function ReportView({ result }: { result: ReportResult }) {
  return (
    <>
      <Text variant="h3" weight="700" accessibilityRole="header">
        {`${result.title}, ${result.from} to ${result.to}`}
      </Text>
      {result.kpis.length ? (
        <Stats
          items={result.kpis.map((k) => ({
            label: k.currency ? `${k.label} (${k.currency})` : k.label,
            value: formatReportKpi(k),
            note: k.hint,
          }))}
        />
      ) : null}
      {result.sections.map((s) => (
        <SectionCard key={s.key} section={s} />
      ))}
      {result.notes.length ? <Note>{result.notes.join(' ')}</Note> : null}
    </>
  );
}
