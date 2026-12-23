import { describe, expect, it } from 'vitest';
import {
  addMonths,
  bucketOf,
  bucketsBetween,
  CreateReportRunRequestSchema,
  formatReportCell,
  formatReportKpi,
  monthBounds,
  rangeDays,
  recentMonths,
  REPORT_DEFINITIONS,
  ReportQuerySchema,
  splitReportRows,
  StatementQuerySchema,
  statementMonthLabel,
} from '../src';

describe('report dates (UTC)', () => {
  it('month bounds incl. leap years', () => {
    expect(monthBounds('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(monthBounds('2028-02').to).toBe('2028-02-29');
    expect(monthBounds('2026-12').to).toBe('2026-12-31');
  });
  it('buckets, ranges and month arithmetic', () => {
    expect(bucketOf(new Date('2026-12-31T23:59:59Z'), 'day')).toBe('2026-12-31');
    expect(bucketOf(new Date('2027-01-01T00:00:00Z'), 'week')).toBe('2026-12-28');
    expect(bucketsBetween('2026-12-28', '2027-01-10', 'week')).toEqual([
      '2026-12-28',
      '2027-01-04',
    ]);
    expect(rangeDays('2026-01-01', '2026-01-01')).toBe(1);
    expect(addMonths('2026-11', 3)).toBe('2027-02');
    expect(recentMonths(2, new Date('2026-03-31T12:00:00Z'))).toEqual(['2026-03', '2026-02']);
    expect(statementMonthLabel('2026-12')).toBe('December 2026');
  });
  it('validates queries', () => {
    expect(StatementQuerySchema.safeParse({ month: '2026-13' }).success).toBe(false);
    expect(StatementQuerySchema.safeParse({ month: '2026-12' }).success).toBe(true);
    expect(
      ReportQuerySchema.safeParse({ from: '2026-01-01', to: '2026-01-31', currency: 'inr' })
        .success,
    ).toBe(false);
    expect(
      CreateReportRunRequestSchema.safeParse({
        type: 'REVENUE',
        from: '2026-01-01',
        to: '2026-01-31',
        format: 'xlsx',
      }).success,
    ).toBe(false);
  });
  it('finance-only reports need report.finance', () => {
    const fin = REPORT_DEFINITIONS.filter((d) => !d.permissions.includes('report.view')).map(
      (d) => d.type,
    );
    expect(fin).toEqual(['REVENUE', 'CUSTOMERS']);
  });
});

describe('report formatting', () => {
  it('formats each column kind', () => {
    expect(formatReportCell(123456, { kind: 'money' }, { currency: 'INR' })).toBe('₹1,234.56');
    expect(formatReportCell(5000, { kind: 'money', currencyKey: 'cur' }, { cur: 'JPY' })).toBe(
      '¥5,000',
    );
    expect(formatReportCell(66.66, { kind: 'percent' }, {})).toBe('66.7%');
    expect(formatReportCell(150, { kind: 'credits' }, {})).toBe('1.50');
    expect(formatReportCell(null, { kind: 'int' }, {})).toBe('—');
    expect(formatReportCell('2026-12-01T10:30:00.000Z', { kind: 'date' }, {})).toBe(
      '2026-12-01 10:30',
    );
    expect(formatReportKpi({ label: 'x', value: 900, kind: 'money', currency: 'USD' })).toBe(
      '$9.00',
    );
  });
  it('splits rows by currency, keeping order', () => {
    const parts = splitReportRows(
      [
        { c: 'INR', v: 1 },
        { c: 'USD', v: 2 },
        { c: 'INR', v: 3 },
      ],
      'c',
    );
    expect(parts.map((p) => [p.key, p.rows.length])).toEqual([
      ['INR', 2],
      ['USD', 1],
    ]);
    expect(splitReportRows([{ v: 1 }]).length).toBe(1);
  });
});
