/**
 * Display formatting for report cells/KPIs, shared by the web portal, the
 * mobile app and the API's PDF renderer so a number reads the same everywhere.
 */
import { formatDurationShort } from './customer/format';
import { formatMoney } from './money';
import type { ReportCell, ReportColumn, ReportKpi, ReportRow } from './schemas/reports';

export function reportCurrencyOf(
  col: Pick<ReportColumn, 'currencyKey'>,
  row: ReportRow,
): string | null {
  const c = row[col.currencyKey ?? 'currency'];
  return typeof c === 'string' && /^[A-Z]{3}$/.test(c) ? c : null;
}

export interface ReportFormatOptions {
  /** Override money formatting (the PDF uses its own font-safe symbols). */
  money?: (amountMinor: number, currency: string) => string;
  locale?: string;
}

export function formatReportCell(
  value: ReportCell | undefined,
  col: Pick<ReportColumn, 'kind' | 'currencyKey'>,
  row: ReportRow,
  opts: ReportFormatOptions = {},
): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'string' && col.kind !== 'date') return value;
  const n = Number(value);
  switch (col.kind) {
    case 'money': {
      const cur = reportCurrencyOf(col, row);
      if (!cur) return String(n);
      return opts.money
        ? opts.money(n, cur)
        : formatMoney({ amountMinor: n, currency: cur }, opts.locale ?? 'en-US');
    }
    case 'percent':
      return `${n.toFixed(1)}%`;
    case 'minutes':
      return n === 0 ? '0m' : formatDurationShort(n);
    case 'credits':
      return (n / 100).toFixed(2);
    case 'date':
      return typeof value === 'string' ? value.replace('T', ' ').slice(0, 16) : String(value);
    case 'int':
      return n.toLocaleString(opts.locale ?? 'en-IN');
    default:
      return String(value);
  }
}

export function formatReportKpi(k: ReportKpi, opts: ReportFormatOptions = {}): string {
  if (k.value === null) return '—';
  return formatReportCell(k.value, { kind: k.kind }, { currency: k.currency ?? null }, opts);
}

/** Group rows by a column (e.g. currency) preserving first-seen order — one chart per value. */
export function splitReportRows(
  rows: ReportRow[],
  by?: string,
): { key: string | null; rows: ReportRow[] }[] {
  if (!by) return [{ key: null, rows }];
  const out = new Map<string, ReportRow[]>();
  for (const r of rows) {
    const k = String(r[by] ?? '');
    if (!out.has(k)) out.set(k, []);
    out.get(k)!.push(r);
  }
  return [...out.entries()].map(([key, rs]) => ({ key, rows: rs }));
}

/** "December 2026" for a YYYY-MM month (UTC). */
export function statementMonthLabel(month: string, locale = 'en-GB'): string {
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-01T00:00:00Z`));
}
