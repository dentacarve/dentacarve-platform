/**
 * Admin push dashboard (ported from the earlier app /admin/push + push
 * analytics): broadcast composer, campaign history, device registry.
 * Campaigns are stored as NotificationDispatch rows (eventCode BROADCAST).
 */
import { z } from 'zod';
import { OtaPlatformSchema } from './ota';

export const PUSH_BROADCAST_EVENT = 'BROADCAST';
export const PUSH_BROADCAST_TEST_EVENT = 'BROADCAST_TEST';
/** NotificationDispatch.channel for an "opened" receipt reported by the app. */
export const PUSH_OPEN_CHANNEL = 'PUSH_OPEN';

export const PushAudienceKindSchema = z.enum([
  /** Every registered device. */
  'all',
  /** Members of customer (non-internal) organisations. */
  'customers',
  /** Internal designers / freelancers / QC reviewers. */
  'designers',
  /** Internal staff (admins, ops, finance). */
  'staff',
  /** Members of one organisation. */
  'org',
  /** One user. */
  'user',
]);
export type PushAudienceKind = z.infer<typeof PushAudienceKindSchema>;

const VersionSchema = z
  .string()
  .trim()
  .regex(/^\d+(\.\d+){0,2}$/, 'Use a version like 1.4 or 1.4.2');

export const PushAudienceSchema = z
  .object({
    kind: PushAudienceKindSchema,
    orgId: z.string().min(1).optional(),
    userId: z.string().min(1).optional(),
    /** Empty / omitted = both. */
    platforms: z.array(OtaPlatformSchema).max(2).optional(),
    /** Inclusive marketing-version bounds (device appVersion "1.4.0(45)"). */
    minAppVersion: VersionSchema.optional(),
    maxAppVersion: VersionSchema.optional(),
    /** User.locale values, e.g. ["en", "hi"]. */
    locales: z.array(z.string().min(2).max(10)).max(20).optional(),
    /** Only devices that checked in within N days. */
    activeWithinDays: z.number().int().min(1).max(365).optional(),
  })
  .superRefine((a, ctx) => {
    if (a.kind === 'org' && !a.orgId)
      ctx.addIssue({ code: 'custom', path: ['orgId'], message: 'Choose an organisation' });
    if (a.kind === 'user' && !a.userId)
      ctx.addIssue({ code: 'custom', path: ['userId'], message: 'Choose a user' });
  });
export type PushAudience = z.infer<typeof PushAudienceSchema>;

/** App path ("/app/cases/123"), our scheme (dentacarve://…) or an https URL. */
export const PushLinkSchema = z
  .string()
  .trim()
  .max(300)
  .regex(
    /^(\/[^\s]*|dentacarve:\/\/[^\s]+|https:\/\/[^\s]+)$/,
    'Use /app/…, dentacarve://… or https://…',
  );

export const PushBroadcastRequestSchema = z.object({
  title: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(500),
  imageUrl: z.string().trim().url().startsWith('https://').max(500).optional(),
  link: PushLinkSchema.optional(),
  audience: PushAudienceSchema,
  /** ISO time in the future = schedule; omitted = send now. */
  scheduledFor: z.string().datetime().optional(),
  /** Count the audience without sending. */
  dryRun: z.boolean().default(false),
});
export type PushBroadcastRequest = z.input<typeof PushBroadcastRequestSchema>;

export const PushTestRequestSchema = z.object({
  title: z.string().trim().max(100).optional(),
  body: z.string().trim().max(500).optional(),
  imageUrl: z.string().trim().url().startsWith('https://').max(500).optional(),
  link: PushLinkSchema.optional(),
});
export type PushTestRequest = z.input<typeof PushTestRequestSchema>;

export const PushAudiencePreviewSchema = z.object({
  devices: z.number().int(),
  users: z.number().int(),
  ios: z.number().int(),
  android: z.number().int(),
  /** Users excluded because they switched push off in their preferences. */
  optedOut: z.number().int(),
});
export type PushAudiencePreview = z.infer<typeof PushAudiencePreviewSchema>;

export const PushCampaignStatusSchema = z.enum([
  'SCHEDULED',
  'SENDING',
  'SENT',
  'FAILED',
  'CANCELLED',
]);
export type PushCampaignStatus = z.infer<typeof PushCampaignStatusSchema>;

export const PushCampaignDtoSchema = z.object({
  id: z.string(),
  test: z.boolean(),
  status: PushCampaignStatusSchema,
  title: z.string(),
  body: z.string(),
  imageUrl: z.string().nullable(),
  link: z.string().nullable(),
  audience: z.record(z.unknown()),
  audienceLabel: z.string(),
  scheduledFor: z.string().datetime().nullable(),
  sentAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  sentBy: z.object({ id: z.string(), name: z.string().nullable() }).nullable(),
  provider: z.string().nullable(),
  /** Devices targeted. */
  attempted: z.number().int(),
  /** Accepted by FCM (delivered to the push service). */
  succeeded: z.number().int(),
  failed: z.number().int(),
  /** Dead tokens pruned on this send. */
  cleanedUp: z.number().int(),
  /** Distinct users who tapped it. */
  opened: z.number().int(),
  error: z.string().nullable(),
});
export type PushCampaignDto = z.infer<typeof PushCampaignDtoSchema>;

export const PushStatsSchema = z.object({
  provider: z.enum(['FCM', 'LOG']),
  totalDevices: z.number().int(),
  iosDevices: z.number().int(),
  androidDevices: z.number().int(),
  reachableUsers: z.number().int(),
  staleDevices: z.number().int(),
  sent7d: z.number().int(),
  failed7d: z.number().int(),
  successRate7d: z.number().nullable(),
  campaigns30d: z.number().int(),
  scheduled: z.number().int(),
});
export type PushStats = z.infer<typeof PushStatsSchema>;

export const PushAnalyticsSchema = z.object({
  days: z.number().int(),
  byDay: z.array(z.object({ day: z.string(), sent: z.number().int(), failed: z.number().int() })),
  byEvent: z.array(
    z.object({ eventCode: z.string(), sent: z.number().int(), failed: z.number().int() }),
  ),
});
export type PushAnalytics = z.infer<typeof PushAnalyticsSchema>;

export const PushDeviceListQuerySchema = z.object({
  platform: OtaPlatformSchema.optional(),
  /** Name or e-mail / phone contains. */
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export type PushDeviceListQuery = z.input<typeof PushDeviceListQuerySchema>;

export const PushDeviceRowSchema = z.object({
  id: z.string(),
  platform: z.string(),
  appVersion: z.string().nullable(),
  /** First/last 6 chars only (a full token can be used to push to the device). */
  tokenPreview: z.string(),
  lastSeenAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  disabled: z.boolean(),
  user: z.object({ id: z.string(), name: z.string().nullable(), contact: z.string().nullable() }),
});
export type PushDeviceRow = z.infer<typeof PushDeviceRowSchema>;

export const PushDevicePageSchema = z.object({
  items: z.array(PushDeviceRowSchema),
  total: z.number().int(),
  page: z.number().int(),
  totalPages: z.number().int(),
});
export type PushDevicePage = z.infer<typeof PushDevicePageSchema>;

export const PushPruneRequestSchema = z.object({
  olderThanDays: z.number().int().min(7).max(365).default(90),
});

export const PushOpenRequestSchema = z.object({ campaignId: z.string().min(1).max(64) });
export type PushOpenRequest = z.infer<typeof PushOpenRequestSchema>;

export const PushSendResultSchema = z.object({
  campaign: PushCampaignDtoSchema.nullable(),
  preview: PushAudiencePreviewSchema,
});
export type PushSendResult = z.infer<typeof PushSendResultSchema>;

/** Audience search helpers for the composer. */
export const PushTargetOptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  hint: z.string().nullable(),
  devices: z.number().int(),
});
export type PushTargetOption = z.infer<typeof PushTargetOptionSchema>;
