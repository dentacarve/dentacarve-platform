/**
 * Phase 4 (reports-infra): admin reports, async report runs, customer monthly
 * statements and designer earnings statements. One generic, tabular result
 * shape (KPIs + sections of typed columns) drives the web tables/charts, the
 * CSV export and the branded PDF, so a new report needs no new renderer.
 *
 * Money is always integer minor units with its currency in the same row (never
 * summed across currencies). Dates are UTC calendar days.
 */
import { z } from 'zod';

export const AdminReportTypeSchema = z.enum([
  'REVENUE',
  'CASE_VOLUME',
  'SLA',
  'DESIGNER_PRODUCTIVITY',
  'CUSTOMERS',
]);
export type AdminReportType = z.infer<typeof AdminReportTypeSchema>;

export const ReportGroupBySchema = z.enum(['day', 'week', 'month']);
export type ReportGroupBy = z.infer<typeof ReportGroupBySchema>;

export const ReportFormatSchema = z.enum(['csv', 'pdf']);
export type ReportFormat = z.infer<typeof ReportFormatSchema>;

const ISO_DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
export const IsoDaySchema = z
  .string()
  .regex(ISO_DAY, 'Use YYYY-MM-DD')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Invalid date');

export const MonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');
export type Month = z.infer<typeof MonthSchema>;

/** Hard ceiling for any range (3 years); the sync/async split is an admin setting. */
export const MAX_REPORT_RANGE_DAYS = 1100;

/** Inclusive UTC day range [from, to]. */
export const ReportQuerySchema = z
  .object({
    from: IsoDaySchema,
    to: IsoDaySchema,
    groupBy: ReportGroupBySchema.default('month'),
    /** Optional filter: only rows in this currency (revenue / customers). */
    currency: z
      .string()
      .regex(/^[A-Z]{3}$/)
      .optional(),
  })
  .refine((q) => q.from <= q.to, { message: '`from` must be on or before `to`', path: ['to'] })
  .refine((q) => rangeDays(q.from, q.to) <= MAX_REPORT_RANGE_DAYS, {
    message: `Range is limited to ${MAX_REPORT_RANGE_DAYS} days`,
    path: ['from'],
  });
export type ReportQuery = z.output<typeof ReportQuerySchema>;
export type ReportQueryInput = z.input<typeof ReportQuerySchema>;

export const ReportColumnKindSchema = z.enum([
  'text',
  'int',
  /** Integer minor units; the currency is in the row under `currencyKey` (default "currency"). */
  'money',
  /** 0..100, one decimal. */
  'percent',
  'minutes',
  /** Centi-credits. */
  'credits',
  'date',
]);
export type ReportColumnKind = z.infer<typeof ReportColumnKindSchema>;

export const ReportColumnSchema = z.object({
  key: z.string(),
  label: z.string(),
  kind: ReportColumnKindSchema,
  currencyKey: z.string().optional(),
});
export type ReportColumn = z.infer<typeof ReportColumnSchema>;

export const ReportCellSchema = z.union([z.string(), z.number(), z.null()]);
export type ReportCell = z.infer<typeof ReportCellSchema>;
export type ReportRow = Record<string, ReportCell>;

export const ReportChartSchema = z.object({
  kind: z.enum(['bar', 'line']),
  /** Column key for the x axis. */
  x: z.string(),
  /** Numeric column keys plotted as series. */
  series: z.array(z.string()).min(1),
  /** Split into one chart per value of this column (e.g. currency — never mix currencies). */
  splitBy: z.string().optional(),
});
export type ReportChart = z.infer<typeof ReportChartSchema>;

export const ReportSectionSchema = z.object({
  key: z.string(),
  title: z.string(),
  description: z.string().optional(),
  columns: z.array(ReportColumnSchema),
  rows: z.array(z.record(ReportCellSchema)),
  chart: ReportChartSchema.optional(),
  /** Rows were capped (see description); the CSV of a background run has them all. */
  truncated: z.boolean().optional(),
});
export type ReportSection = z.infer<typeof ReportSectionSchema>;

export const ReportKpiSchema = z.object({
  label: z.string(),
  value: z.number().nullable(),
  kind: ReportColumnKindSchema,
  currency: z.string().optional(),
  hint: z.string().optional(),
});
export type ReportKpi = z.infer<typeof ReportKpiSchema>;

export const ReportResultSchema = z.object({
  type: z.string(),
  title: z.string(),
  from: z.string(),
  to: z.string(),
  groupBy: ReportGroupBySchema,
  generatedAt: z.string(),
  kpis: z.array(ReportKpiSchema),
  sections: z.array(ReportSectionSchema),
  notes: z.array(z.string()),
});
export type ReportResult = z.infer<typeof ReportResultSchema>;

export interface ReportDefinition {
  type: AdminReportType;
  title: string;
  description: string;
  /** Any of these permissions (platform scope). */
  permissions: string[];
  /** Offer PDF export. */
  pdf: boolean;
}

/** GET /admin/reports: the reports this caller may run + the sync/background threshold. */
export interface ReportCatalog {
  reports: ReportDefinition[];
  syncMaxDays: number;
  keepDays: number;
}

export const REPORT_DEFINITIONS: ReportDefinition[] = [
  {
    type: 'REVENUE',
    title: 'Revenue',
    description:
      'Captured payments by period, provider, currency and plan; refunds and provider fees. Cash basis.',
    permissions: ['report.finance'],
    pdf: true,
  },
  {
    type: 'CASE_VOLUME',
    title: 'Case volume & mix',
    description: 'Submitted cases by period, case type, turnaround tier and source channel.',
    permissions: ['report.view', 'report.finance'],
    pdf: true,
  },
  {
    type: 'SLA',
    title: 'SLA performance',
    description:
      'On-time %, breaches and average / p90 turnaround per tier, for cases whose SLA clock stopped in the range.',
    permissions: ['report.view', 'report.finance'],
    pdf: true,
  },
  {
    type: 'DESIGNER_PRODUCTIVITY',
    title: 'Designer productivity',
    description:
      'Cases, design versions, assigned minutes, QC rework rate and earnings per designer — in-house vs freelancer.',
    permissions: ['report.view', 'report.finance'],
    pdf: true,
  },
  {
    type: 'CUSTOMERS',
    title: 'Customers, credits & receivables',
    description:
      'Monthly cohorts and retention, credit usage per customer, and outstanding invoices with ageing.',
    permissions: ['report.finance'],
    pdf: true,
  },
];

export const ReportRunStatusSchema = z.enum(['QUEUED', 'RUNNING', 'READY', 'FAILED', 'EXPIRED']);
export type ReportRunStatus = z.infer<typeof ReportRunStatusSchema>;

/** POST /v1/admin/report-runs — generate in the background, then email a link. */
export const CreateReportRunRequestSchema = z.object({
  type: AdminReportTypeSchema,
  from: IsoDaySchema,
  to: IsoDaySchema,
  groupBy: ReportGroupBySchema.default('month'),
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional(),
  format: ReportFormatSchema.default('csv'),
  emailWhenReady: z.boolean().default(true),
});
export type CreateReportRunRequest = z.input<typeof CreateReportRunRequestSchema>;

export const ReportRunDtoSchema = z.object({
  id: z.string(),
  type: z.string(),
  format: ReportFormatSchema,
  from: z.string(),
  to: z.string(),
  groupBy: ReportGroupBySchema,
  currency: z.string().nullable(),
  status: ReportRunStatusSchema,
  requestedById: z.string(),
  requestedByName: z.string().nullable(),
  emailWhenReady: z.boolean(),
  createdAt: z.string(),
  startedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
  sizeBytes: z.number().int().nullable(),
  fileName: z.string().nullable(),
  /** Short-lived signed link (READY only). */
  downloadUrl: z.string().nullable(),
  error: z.string().nullable(),
});
export type ReportRunDto = z.infer<typeof ReportRunDtoSchema>;

export const ReportRunListQuerySchema = z.object({
  mine: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type ReportRunListQuery = z.input<typeof ReportRunListQuerySchema>;

// ── Statements ───────────────────────────────────────────────────────

export const StatementQuerySchema = z.object({ month: MonthSchema });
export type StatementQuery = z.infer<typeof StatementQuerySchema>;

export const CustomerStatementSchema = z.object({
  organizationId: z.string(),
  organizationName: z.string(),
  month: MonthSchema,
  from: z.string(),
  to: z.string(),
  generatedAt: z.string(),
  summary: z.object({
    casesSubmitted: z.number().int(),
    casesCompleted: z.number().int(),
    casesCancelled: z.number().int(),
  }),
  cases: z.array(
    z.object({
      id: z.string(),
      reference: z.string(),
      caseType: z.string(),
      tier: z.string(),
      status: z.string(),
      submittedAt: z.string().nullable(),
      amountMinor: z.number().int().nullable(),
      currency: z.string().nullable(),
      creditsCenti: z.number().int().nullable(),
    }),
  ),
  /** Cash spend per currency: captured payments minus processed refunds in the month. */
  spend: z.array(
    z.object({
      currency: z.string(),
      payments: z.number().int(),
      paidMinor: z.number().int(),
      refundedMinor: z.number().int(),
      netMinor: z.number().int(),
    }),
  ),
  credits: z.object({
    openingCenti: z.number().int(),
    grantedCenti: z.number().int(),
    usedCenti: z.number().int(),
    refundedCenti: z.number().int(),
    expiredCenti: z.number().int(),
    adjustedCenti: z.number().int(),
    closingCenti: z.number().int(),
  }),
  invoices: z.array(
    z.object({
      id: z.string(),
      number: z.string(),
      kind: z.string(),
      status: z.string(),
      issuedAt: z.string().nullable(),
      dueAt: z.string().nullable(),
      totalMinor: z.number().int(),
      currency: z.string(),
    }),
  ),
  /** Issued, unpaid invoices at the end of the month. */
  outstanding: z.array(
    z.object({ currency: z.string(), amountMinor: z.number().int(), invoices: z.number().int() }),
  ),
});
export type CustomerStatement = z.infer<typeof CustomerStatementSchema>;

export const DesignerStatementSchema = z.object({
  designerUserId: z.string(),
  designerName: z.string(),
  isFreelancer: z.boolean(),
  month: MonthSchema,
  from: z.string(),
  to: z.string(),
  generatedAt: z.string(),
  cases: z.number().int(),
  creditsCenti: z.number().int(),
  lines: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      caseReference: z.string().nullable(),
      type: z.string(),
      creditsCenti: z.number().int(),
      amountMinor: z.number().int(),
      currency: z.string(),
      status: z.string(),
      note: z.string().nullable(),
    }),
  ),
  totals: z.array(
    z.object({
      currency: z.string(),
      earnedMinor: z.number().int(),
      adjustmentsMinor: z.number().int(),
      reversalsMinor: z.number().int(),
      netMinor: z.number().int(),
      pendingMinor: z.number().int(),
      approvedMinor: z.number().int(),
      paidMinor: z.number().int(),
    }),
  ),
});
export type DesignerStatement = z.infer<typeof DesignerStatementSchema>;

// ── Pure date helpers (UTC) shared by API, web and mobile ────────────

const DAY_MS = 86_400_000;

export function rangeDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
}

/** [start, endExclusive) instants for an inclusive day range. */
export function dayRangeBounds(from: string, to: string): { start: Date; end: Date } {
  return {
    start: new Date(`${from}T00:00:00Z`),
    end: new Date(Date.parse(`${to}T00:00:00Z`) + DAY_MS),
  };
}

/** First and last day of a YYYY-MM month. */
export function monthBounds(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

export function toIsoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function monthOf(d: Date): string {
  return d.toISOString().slice(0, 7);
}

/** The last `n` months, newest first, ending with the month of `now`. */
export function recentMonths(n: number, now: Date = new Date()): string[] {
  const out: string[] = [];
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  for (let i = 0; i < n; i++) out.push(monthOf(new Date(Date.UTC(y, m - i, 1))));
  return out;
}

/** Add k months to YYYY-MM. */
export function addMonths(month: string, k: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return monthOf(new Date(Date.UTC(y, m - 1 + k, 1)));
}

/** Bucket label for a date: day = YYYY-MM-DD, week = Monday YYYY-MM-DD (ISO week), month = YYYY-MM. */
export function bucketOf(d: Date, groupBy: ReportGroupBy): string {
  if (groupBy === 'month') return monthOf(d);
  if (groupBy === 'day') return toIsoDay(d);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  return toIsoDay(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)));
}

/** Every bucket label in [from, to], in order (so empty periods still show as zero). */
export function bucketsBetween(from: string, to: string, groupBy: ReportGroupBy): string[] {
  const out: string[] = [];
  const { start, end } = dayRangeBounds(from, to);
  let cur = new Date(start);
  while (cur < end) {
    const b = bucketOf(cur, groupBy);
    if (out[out.length - 1] !== b) out.push(b);
    cur = new Date(cur.getTime() + DAY_MS);
  }
  return out;
}
