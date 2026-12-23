/** Phase 4 reports: pure aggregations, CSV safety and the branded PDF renderer. */
import {
  bucketOf,
  bucketsBetween,
  monthBounds,
  rangeDays,
  recentMonths,
  ReportQuerySchema,
  type ReportResult,
} from '@dd/shared';
import { describe, expect, it } from 'vitest';
import {
  agingBucket,
  cohortRows,
  creditUsageRows,
  overlapMinutes,
  percentile,
  productivitySections,
  receivableRows,
  revenueSections,
  slaSections,
  turnaroundMinutes,
  volumeSections,
} from '../src/modules/reports/report-math';
import {
  csvCell,
  csvSafe,
  displayCell,
  renderReportPdf,
  reportToCsv,
} from '../src/modules/reports/report-render';
import { canSee, fileNameFor } from '../src/modules/reports/reports.service';
import { REPORT_DEFINITIONS } from '@dd/shared';

const d = (s: string) => new Date(s);
const q = { from: '2026-10-01', to: '2026-12-31', groupBy: 'month' as const };

describe('date helpers', () => {
  it('buckets by day / ISO week / month and lists empty buckets', () => {
    expect(bucketOf(d('2026-12-13T10:00:00Z'), 'month')).toBe('2026-12');
    expect(bucketOf(d('2026-12-13T10:00:00Z'), 'week')).toBe('2026-12-07'); // Sunday -> Monday 7th
    expect(bucketOf(d('2026-12-14T00:00:00Z'), 'week')).toBe('2026-12-14');
    expect(bucketsBetween('2026-10-15', '2026-12-02', 'month')).toEqual([
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(bucketsBetween('2026-12-01', '2026-12-03', 'day')).toHaveLength(3);
    expect(rangeDays('2026-12-01', '2026-12-31')).toBe(31);
    expect(monthBounds('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(recentMonths(3, d('2026-01-15T00:00:00Z'))).toEqual(['2026-01', '2025-12', '2025-11']);
  });

  it('validates report queries', () => {
    expect(ReportQuerySchema.safeParse({ from: '2026-12-31', to: '2026-12-01' }).success).toBe(
      false,
    );
    expect(ReportQuerySchema.safeParse({ from: '2020-01-01', to: '2026-12-01' }).success).toBe(
      false,
    );
    expect(ReportQuerySchema.parse({ from: '2026-12-01', to: '2026-12-31' }).groupBy).toBe('month');
    expect(ReportQuerySchema.safeParse({ from: '2026-13-01', to: '2026-12-31' }).success).toBe(
      false,
    );
  });
});

describe('revenue', () => {
  const r = revenueSections(
    [
      {
        provider: 'RAZORPAY',
        currency: 'INR',
        amountMinor: 100_000,
        feeMinor: 2_000,
        plan: 'Pay per case',
        at: d('2026-10-05T00:00:00Z'),
      },
      {
        provider: 'RAZORPAY',
        currency: 'INR',
        amountMinor: 50_000,
        feeMinor: null,
        plan: 'Growth',
        at: d('2026-12-05T00:00:00Z'),
      },
      {
        provider: 'BANK_TRANSFER',
        currency: 'USD',
        amountMinor: 9_900,
        feeMinor: 0,
        plan: 'Pay per case',
        at: d('2026-11-05T00:00:00Z'),
      },
    ],
    [{ provider: 'RAZORPAY', currency: 'INR', amountMinor: 10_000, at: d('2026-12-06T00:00:00Z') }],
    q,
  );
  it('never sums across currencies and nets refunds + fees', () => {
    const byCur = r.sections.find((s) => s.key === 'by_currency')!.rows;
    expect(byCur).toEqual([
      {
        currency: 'INR',
        payments: 2,
        grossMinor: 150_000,
        refundsMinor: 10_000,
        feesMinor: 2_000,
        netMinor: 138_000,
      },
      {
        currency: 'USD',
        payments: 1,
        grossMinor: 9_900,
        refundsMinor: 0,
        feesMinor: 0,
        netMinor: 9_900,
      },
    ]);
    expect(r.kpis.map((k) => [k.currency, k.value])).toEqual([
      ['INR', 138_000],
      ['USD', 9_900],
    ]);
  });
  it('fills empty periods per currency for gap-free charts', () => {
    const rows = r.sections.find((s) => s.key === 'by_period')!.rows;
    expect(rows).toHaveLength(6); // 3 months x 2 currencies
    expect(rows.find((x) => x.period === '2026-11' && x.currency === 'INR')).toMatchObject({
      grossMinor: 0,
      netMinor: 0,
    });
    expect(r.sections.find((s) => s.key === 'by_plan')!.rows.map((x) => x.plan)).toContain(
      'Growth',
    );
  });
});

describe('case volume', () => {
  it('computes mix shares and remakes', () => {
    const r = volumeSections(
      [
        {
          at: d('2026-10-02T00:00:00Z'),
          caseType: 'Crown',
          tier: 'Standard',
          source: 'WEB',
          status: 'COMPLETED',
          isRemake: false,
        },
        {
          at: d('2026-10-03T00:00:00Z'),
          caseType: 'Crown',
          tier: 'Rush',
          source: 'MOBILE',
          status: 'CANCELLED',
          isRemake: false,
        },
        {
          at: d('2026-12-03T00:00:00Z'),
          caseType: 'Bridge',
          tier: 'Standard',
          source: 'WEB',
          status: 'IN_DESIGN',
          isRemake: true,
        },
        {
          at: d('2026-12-04T00:00:00Z'),
          caseType: 'Crown',
          tier: 'Standard',
          source: 'SCANNER_CLOUD',
          status: 'FILES_RELEASED',
          isRemake: false,
        },
      ],
      q,
    );
    expect(r.kpis.map((k) => k.value)).toEqual([4, 2, 1, 1]);
    expect(r.sections.find((s) => s.key === 'by_type')!.rows[0]).toEqual({
      caseType: 'Crown',
      cases: 3,
      share: 75,
    });
    expect(r.sections.find((s) => s.key === 'by_period')!.rows.map((x) => x.cases)).toEqual([
      2, 0, 2,
    ]);
  });
});

describe('SLA', () => {
  const base = { caseType: 'Crown', pausedSeconds: 0, tierTargetMinutes: 1440 };
  const cases = [
    {
      ...base,
      reference: 'DF-1',
      tier: 'Standard',
      startedAt: d('2026-12-01T00:00:00Z'),
      dueAt: d('2026-12-02T00:00:00Z'),
      stoppedAt: d('2026-12-01T20:00:00Z'),
      breached: false,
    },
    {
      ...base,
      reference: 'DF-2',
      tier: 'Standard',
      startedAt: d('2026-12-01T00:00:00Z'),
      dueAt: d('2026-12-02T00:00:00Z'),
      stoppedAt: d('2026-12-02T03:00:00Z'),
      breached: true,
    },
    {
      ...base,
      reference: 'DF-3',
      tier: 'Standard',
      startedAt: d('2026-12-01T00:00:00Z'),
      dueAt: d('2026-12-02T00:00:00Z'),
      stoppedAt: d('2026-12-01T10:00:00Z'),
      pausedSeconds: 3600,
      breached: false,
    },
    {
      ...base,
      reference: 'DF-4',
      tier: 'Rush',
      tierTargetMinutes: 180,
      startedAt: d('2026-12-05T00:00:00Z'),
      dueAt: d('2026-12-05T03:00:00Z'),
      stoppedAt: null,
      breached: true,
    },
  ];
  it('turnaround excludes paused time', () => {
    expect(turnaroundMinutes(cases[2]!)).toBe(540);
  });
  it('per tier on-time %, avg/p90 and an ordered breach list', () => {
    const r = slaSections(cases, { ...q, from: '2026-12-01' }, 1, d('2026-12-05T05:00:00Z'));
    const std = r.sections[0]!.rows.find((x) => x.tier === 'Standard')!;
    expect(std).toMatchObject({
      completed: 3,
      onTime: 2,
      breached: 1,
      onTimePct: 66.7,
      avgMinutes: 1120,
      p90Minutes: 1620,
    });
    const rush = r.sections[0]!.rows.find((x) => x.tier === 'Rush')!;
    expect(rush).toMatchObject({ completed: 0, openBreached: 1, onTimePct: null });
    const breaches = r.sections.find((s) => s.key === 'breaches')!;
    expect(breaches.rows).toHaveLength(1); // capped
    expect(breaches.truncated).toBe(true);
    expect(breaches.rows[0]).toMatchObject({ reference: 'DF-2', minutesLate: 180 });
    expect(r.kpis[0]!.value).toBe(66.7);
  });
  it('percentile is nearest-rank', () => {
    expect(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 90)).toBe(9);
    expect(percentile([], 90)).toBeNull();
  });
});

describe('designer productivity', () => {
  it('rework rate, in-house vs freelancer and per-currency earnings', () => {
    const r = productivitySections([
      {
        userId: 'a',
        name: 'Asha',
        isFreelancer: false,
        caseIds: new Set(['c1', 'c2']),
        versions: 3,
        minutes: 300,
        qcReviews: 4,
        qcFails: 1,
        revisions: 1,
        earnings: [
          { currency: 'INR', status: 'PAID', amountMinor: 50_000 },
          { currency: 'INR', status: 'VOID', amountMinor: 99_999 },
        ],
      },
      {
        userId: 'b',
        name: 'Ben',
        isFreelancer: true,
        caseIds: new Set(['c3']),
        versions: 1,
        minutes: 90,
        qcReviews: 1,
        qcFails: 1,
        revisions: 0,
        earnings: [{ currency: 'USD', status: 'PENDING', amountMinor: 4_000 }],
      },
    ]);
    const rows = r.sections[0]!.rows;
    expect(rows[0]).toMatchObject({
      designer: 'Asha',
      cases: 2,
      reworkPct: 25,
      minutesPerCase: 150,
    });
    expect(
      r.sections.find((s) => s.key === 'by_type')!.rows.map((x) => [x.type, x.reworkPct]),
    ).toEqual([
      ['Freelancer', 100],
      ['In-house', 25],
    ]);
    const earn = r.sections.find((s) => s.key === 'earnings')!.rows;
    expect(earn.find((x) => x.designer === 'Asha')).toMatchObject({
      currency: 'INR',
      earnedMinor: 50_000,
      paidMinor: 50_000,
    });
    expect(r.kpis.find((k) => k.label === 'QC rework rate')!.value).toBe(40);
  });
  it('clips assignment minutes to the range', () => {
    expect(
      overlapMinutes(
        d('2026-11-30T23:00:00Z'),
        d('2026-12-01T01:00:00Z'),
        d('2026-12-01T00:00:00Z'),
        d('2026-12-02T00:00:00Z'),
      ),
    ).toBe(60);
    expect(
      overlapMinutes(
        d('2026-11-01T00:00:00Z'),
        d('2026-11-02T00:00:00Z'),
        d('2026-12-01T00:00:00Z'),
        d('2026-12-02T00:00:00Z'),
      ),
    ).toBe(0);
  });
});

describe('customers', () => {
  it('cohort retention by first-case month; future months blank', () => {
    const activity = new Map([
      ['o1', new Set(['2026-10', '2026-11', '2026-12'])],
      ['o2', new Set(['2026-10'])],
      ['o3', new Set(['2026-12'])],
      ['o0', new Set(['2026-08', '2026-10'])], // cohort before range: excluded
    ]);
    const rows = cohortRows(activity, q);
    expect(rows[0]).toMatchObject({ cohort: '2026-10', customers: 2, m1: 50, m2: 50, m3: null });
    expect(rows[1]).toMatchObject({ cohort: '2026-12', customers: 1, m1: null });
  });
  it('credit usage per customer with balances', () => {
    const rows = creditUsageRows(
      [
        { org: 'Smile', type: 'GRANT', amountCenti: 1000, isBonus: false },
        { org: 'Smile', type: 'GRANT', amountCenti: 200, isBonus: true },
        { org: 'Smile', type: 'DEBIT', amountCenti: -300, isBonus: false },
        { org: 'Smile', type: 'EXPIRY', amountCenti: -100, isBonus: false },
      ],
      new Map([['Smile', 800]]),
    );
    expect(rows[0]).toMatchObject({
      customer: 'Smile',
      grantedCenti: 1000,
      bonusCenti: 200,
      usedCenti: 300,
      expiredCenti: 100,
      balanceCenti: 800,
    });
  });
  it('ages receivables', () => {
    expect([0, 1, 31, 61, 91].map(agingBucket)).toEqual([
      'Not due',
      '1-30 days',
      '31-60 days',
      '61-90 days',
      '90+ days',
    ]);
    const r = receivableRows(
      [
        {
          customer: 'A',
          number: 'INV-1',
          issuedAt: d('2026-09-01'),
          dueAt: d('2026-09-15'),
          totalMinor: 1000,
          currency: 'INR',
        },
        {
          customer: 'B',
          number: 'INV-2',
          issuedAt: d('2026-12-01'),
          dueAt: d('2026-12-31'),
          totalMinor: 500,
          currency: 'INR',
        },
      ],
      d('2026-12-13T00:00:00Z'),
    );
    expect(r.detail[0]).toMatchObject({ number: 'INV-1', aging: '61-90 days', daysOverdue: 89 });
    expect(r.aging.map((x) => x.aging)).toEqual(['Not due', '61-90 days']);
  });
});

describe('rendering', () => {
  const result: ReportResult = {
    type: 'REVENUE',
    title: 'Revenue',
    from: '2026-12-01',
    to: '2026-12-31',
    groupBy: 'month',
    generatedAt: '2026-12-13T00:00:00.000Z',
    kpis: [{ label: 'Net revenue (INR)', value: 138_000, kind: 'money', currency: 'INR' }],
    sections: [
      {
        key: 'x',
        title: 'By customer',
        columns: [
          { key: 'name', label: 'Customer', kind: 'text' },
          { key: 'currency', label: 'Currency', kind: 'text' },
          { key: 'grossMinor', label: 'Gross', kind: 'money' },
          { key: 'share', label: 'Share', kind: 'percent' },
          { key: 'mins', label: 'Avg', kind: 'minutes' },
        ],
        rows: [
          {
            name: '=HYPERLINK("http://evil")',
            currency: 'INR',
            grossMinor: 123_456,
            share: 12.5,
            mins: 135,
          },
          {
            name: 'Yen Dental, "Tokyo"',
            currency: 'JPY',
            grossMinor: 5000,
            share: null,
            mins: null,
          },
        ],
        chart: { kind: 'bar', x: 'name', series: ['grossMinor'], splitBy: 'currency' },
      },
    ],
    notes: ['Cash basis.'],
  };

  it('CSV: BOM, major units per currency, quoting and formula-injection guard', () => {
    const csv = reportToCsv(result).toString('utf8');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")",INR,1234.56,12.5,135`);
    expect(csv).toContain('"Yen Dental, ""Tokyo""",JPY,5000,,');
    expect(csv).toContain('Gross (major units)');
    expect(csvSafe('-1+2')).toBe("'-1+2");
    expect(csvCell(-500, { key: 'a', label: '', kind: 'money' }, { currency: 'USD' })).toBe(
      '-5.00',
    );
  });

  it('display formatting', () => {
    expect(displayCell(123_456, { key: 'a', label: '', kind: 'money' }, { currency: 'INR' })).toBe(
      '₹1,234.56',
    );
    expect(displayCell(135, { key: 'a', label: '', kind: 'minutes' }, {})).toBe('2 h 15 m');
    expect(displayCell(null, { key: 'a', label: '', kind: 'int' }, {})).toBe('—');
    expect(displayCell(250, { key: 'a', label: '', kind: 'credits' }, {})).toBe('2.50');
  });

  it('renders a multi-page branded PDF', async () => {
    const many = {
      ...result,
      sections: [
        {
          ...result.sections[0]!,
          rows: Array.from({ length: 120 }, (_, i) => ({
            name: `Clinic ${i}`,
            currency: 'INR',
            grossMinor: i * 100,
            share: 1,
            mins: i,
          })),
        },
      ],
    };
    const pdf = await renderReportPdf(many, { kind: 'Admin report' });
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(3000);
    const pages = (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length;
    expect(pages).toBeGreaterThan(1);
    // A short report stays on one page (the footer must not spill onto a blank page).
    const one = await renderReportPdf({ ...result, sections: [] }, { kind: 'Admin report' });
    expect((one.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length).toBe(1);
  });

  it('permission gating and file names', () => {
    const revenue = REPORT_DEFINITIONS.find((x) => x.type === 'REVENUE')!;
    expect(canSee(revenue, new Set(['report.view']))).toBe(false);
    expect(canSee(revenue, new Set(['report.finance']))).toBe(true);
    expect(fileNameFor('CASE_VOLUME', { from: '2026-12-01', to: '2026-12-31' }, 'csv')).toBe(
      'dentacarve-case-volume-2026-12-01_2026-12-31.csv',
    );
  });
});
