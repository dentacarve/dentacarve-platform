import { z } from 'zod';
import { PaginationQuerySchema } from '../api';
import { PlatformSchema } from '../enums';

export const NotificationDtoSchema = z.object({
  id: z.string(),
  eventCode: z.string(),
  title: z.string(),
  body: z.string(),
  caseId: z.string().nullable(),
  organizationId: z.string().nullable(),
  data: z.record(z.unknown()).default({}),
  readAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type NotificationDto = z.infer<typeof NotificationDtoSchema>;

export const NotificationListQuerySchema = PaginationQuerySchema.extend({
  /** Query-string boolean: "true"/"1" only (z.coerce.boolean would turn "false" into true). */
  unreadOnly: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .transform((v) => v === true || v === 'true' || v === '1')
    .optional(),
});
export type NotificationListQuery = z.infer<typeof NotificationListQuerySchema>;

export const MarkReadRequestSchema = z.object({
  ids: z.array(z.string()).max(200).optional(),
  all: z.boolean().optional(),
});
export type MarkReadRequest = z.infer<typeof MarkReadRequestSchema>;

export const RegisterPushDeviceRequestSchema = z.object({
  token: z.string().min(10).max(4096),
  platform: PlatformSchema,
  appVersion: z.string().max(32).optional(),
});
export type RegisterPushDeviceRequest = z.infer<typeof RegisterPushDeviceRequestSchema>;

export const UnreadCountResponseSchema = z.object({ count: z.number().int() });
export type UnreadCountResponse = z.infer<typeof UnreadCountResponseSchema>;

// ── Phase 4: payments-messaging (notification preferences + WhatsApp) ──

/** GET /v1/me/notification-preferences */
export const NotificationPreferencesSchema = z.object({
  push: z.boolean(),
  email: z.boolean(),
  /** Opted in to WhatsApp messages (latest WHATSAPP consent record). */
  whatsapp: z.boolean(),
  /** WhatsApp is switched on by the platform for this user (notifications.channels + country). */
  whatsappAvailable: z.boolean(),
  /** Masked verified phone WhatsApp messages go to; null when the account has none. */
  whatsappPhone: z.string().nullable(),
  /** Why the toggle is disabled (no verified phone, channel off), or null. */
  whatsappBlockedReason: z.string().nullable(),
});
export type NotificationPreferences = z.infer<typeof NotificationPreferencesSchema>;

/** PUT /v1/me/notification-preferences — partial; WhatsApp changes append a consent record. */
export const UpdateNotificationPreferencesRequestSchema = z.object({
  push: z.boolean().optional(),
  email: z.boolean().optional(),
  whatsapp: z.boolean().optional(),
  source: z.enum(['settings', 'web', 'ios', 'android']).optional(),
});
export type UpdateNotificationPreferencesRequest = z.infer<
  typeof UpdateNotificationPreferencesRequestSchema
>;
