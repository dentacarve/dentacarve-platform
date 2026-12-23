/** Admin analytics (GET /v1/admin/analytics/*): request and response shapes. */
import { z } from 'zod';
import { AnalyticsCategorySchema, AnalyticsSourceSchema } from './events';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const AnalyticsRangeQuerySchema = z
  .object({
    from: day,
    to: day,
    platform: z.enum(['web', 'ios', 'android']).optional(),
  })
  .refine((q) => q.from <= q.to, { message: '`from` must be on or before `to`', path: ['from'] })
  .refine((q) => Date.parse(q.to) - Date.parse(q.from) <= 400 * 86_400_000, {
    message: 'Pick a range of at most 400 days',
    path: ['to'],
  });
export type AnalyticsRangeQuery = z.infer<typeof AnalyticsRangeQuerySchema>;

/** The headline funnel (visitors → signups → first order → approved → paid). */
export const FUNNEL_STEPS = [
  { key: 'visitors', label: 'Visitors' },
  { key: 'signups', label: 'Sign-ups' },
  { key: 'first_orders', label: 'First order' },
  { key: 'approved', label: 'Design approved' },
  { key: 'paid', label: 'Paid' },
] as const;
export type FunnelStepKey = (typeof FUNNEL_STEPS)[number]['key'];

export const FunnelStepSchema = z.object({
  key: z.string(),
  label: z.string(),
  count: z.number().int(),
  /** % of the first step. */
  ratePct: z.number(),
  /** % lost since the previous step. */
  dropOffPct: z.number(),
});

export const AnalyticsDailyRowSchema = z.object({
  date: z.string(),
  visitors: z.number().int(),
  pageViews: z.number().int(),
  signups: z.number().int(),
  orders: z.number().int(),
  paid: z.number().int(),
});

export const AnalyticsOverviewSchema = z.object({
  from: z.string(),
  to: z.string(),
  funnel: z.array(FunnelStepSchema),
  daily: z.array(AnalyticsDailyRowSchema),
  totals: z.object({
    sessions: z.number().int(),
    visitors: z.number().int(),
    pageViews: z.number().int(),
    events: z.number().int(),
    /** Paid conversions value per currency (minor units). */
    revenue: z.array(z.object({ currency: z.string(), valueMinor: z.number().int() })),
  }),
});
export type AnalyticsOverview = z.infer<typeof AnalyticsOverviewSchema>;

export const AcquisitionRowSchema = z.object({
  source: z.string(),
  medium: z.string(),
  campaign: z.string(),
  sessions: z.number().int(),
  visitors: z.number().int(),
  /** Accounts whose first touch was this source (persisted at sign-up). */
  signups: z.number().int(),
  /** order_submitted conversions by users first-touched here. */
  orders: z.number().int(),
});
export const AnalyticsAcquisitionSchema = z.object({
  rows: z.array(AcquisitionRowSchema),
  /** Sign-ups by LAST non-direct touch (for comparison with first touch). */
  lastTouch: z.array(z.object({ source: z.string(), medium: z.string(), signups: z.number() })),
});
export type AnalyticsAcquisition = z.infer<typeof AnalyticsAcquisitionSchema>;

export const TopRowSchema = z.object({
  key: z.string(),
  count: z.number().int(),
  visitors: z.number().int(),
});
export const AnalyticsTopSchema = z.object({
  pages: z.array(TopRowSchema),
  ctas: z.array(TopRowSchema.extend({ placement: z.string() })),
  events: z.array(TopRowSchema),
});
export type AnalyticsTop = z.infer<typeof AnalyticsTopSchema>;

export const AnalyticsEventsQuerySchema = z.object({
  from: day,
  to: day,
  name: z.string().max(64).optional(),
  category: AnalyticsCategorySchema.optional(),
  source: AnalyticsSourceSchema.optional(),
  userId: z.string().max(40).optional(),
  orgId: z.string().max(40).optional(),
  sessionId: z.string().max(40).optional(),
  path: z.string().max(300).optional(),
  cursor: z.string().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export type AnalyticsEventsQuery = z.input<typeof AnalyticsEventsQuerySchema>;

export const AnalyticsEventRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  source: z.string(),
  userId: z.string().nullable(),
  orgId: z.string().nullable(),
  sessionId: z.string().nullable(),
  path: z.string().nullable(),
  properties: z.record(z.unknown()),
  occurredAt: z.string(),
});
export type AnalyticsEventRow = z.infer<typeof AnalyticsEventRowSchema>;

export const AnalyticsEventsPageSchema = z.object({
  rows: z.array(AnalyticsEventRowSchema),
  nextCursor: z.string().nullable(),
});
export type AnalyticsEventsPage = z.infer<typeof AnalyticsEventsPageSchema>;
