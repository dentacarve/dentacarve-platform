/** Phase 3: account deletion, data export, consent records (GDPR / DPDP / store rules). */
import { z } from 'zod';

export const DeletionRequestStatusSchema = z.enum([
  'REQUESTED',
  'CANCELLED',
  'COMPLETED',
  'BLOCKED',
]);
export type DeletionRequestStatus = z.infer<typeof DeletionRequestStatusSchema>;

/** POST /v1/me/deletion-request */
export const CreateDeletionRequestSchema = z.object({
  reason: z.string().trim().max(1000).optional(),
  /**
   * Hand ownership of organisations you are the last owner of to another
   * active member (required when the organisation has active cases).
   */
  transfers: z
    .array(
      z.object({ organizationId: z.string().min(1).max(64), toUserId: z.string().min(1).max(64) }),
    )
    .max(20)
    .optional(),
});
export type CreateDeletionRequest = z.infer<typeof CreateDeletionRequestSchema>;

export const DeletionBlockerSchema = z.object({
  organizationId: z.string(),
  organizationName: z.string(),
  activeCases: z.number().int(),
  otherMembers: z.number().int(),
});
export type DeletionBlocker = z.infer<typeof DeletionBlockerSchema>;

export const DeletionRequestDtoSchema = z.object({
  id: z.string(),
  status: DeletionRequestStatusSchema,
  reason: z.string().nullable(),
  requestedAt: z.string(),
  scheduledFor: z.string(),
  cancelledAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  error: z.string().nullable(),
});
export type DeletionRequestDto = z.infer<typeof DeletionRequestDtoSchema>;

/** GET /v1/me/deletion-request */
export const DeletionStatusSchema = z.object({
  /** The open request, else the most recent one; null when never requested. */
  request: DeletionRequestDtoSchema.nullable(),
  graceDays: z.number().int(),
  /** Organisations that would block deletion right now (last owner). */
  blockers: z.array(DeletionBlockerSchema),
});
export type DeletionStatus = z.infer<typeof DeletionStatusSchema>;

/** GET /v1/public/account-deletion — the public deletion page (Play Data-safety URL), no login. */
export const AccountDeletionPolicySchema = z.object({
  /** Default grace period before anonymisation (privacy.deletionGraceDays, GLOBAL). */
  graceDays: z.number().int(),
  /** Released design files are kept this long after completion (retention.outputsDays). */
  outputsDays: z.number().int(),
  /** Original scans are kept this long after completion (retention.caseFilesDays). */
  caseFilesDays: z.number().int(),
  supportEmail: z.string().nullable(),
});
export type AccountDeletionPolicy = z.infer<typeof AccountDeletionPolicySchema>;

export const DataExportStatusSchema = z.enum(['QUEUED', 'READY', 'FAILED', 'EXPIRED']);

/** POST /v1/me/export, GET /v1/me/export/:id */
export const DataExportDtoSchema = z.object({
  id: z.string(),
  status: DataExportStatusSchema,
  createdAt: z.string(),
  completedAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
  sizeBytes: z.number().int().nullable(),
  /** Short-lived signed link (READY only). */
  downloadUrl: z.string().nullable(),
  error: z.string().nullable(),
});
export type DataExportDto = z.infer<typeof DataExportDtoSchema>;

/**
 * WHATSAPP = opt-in to WhatsApp notifications (Phase 4; latest row per kind wins).
 * ANALYTICS / ADVERTISING = the cookie banner / in-app Privacy toggle (event layer):
 * first-party analytics + GA4, and ad tags + click ids. Version = CONSENT_VERSION.
 */
export const ConsentKindSchema = z.enum([
  'TERMS',
  'PRIVACY',
  'MARKETING',
  'WHATSAPP',
  'ANALYTICS',
  'ADVERTISING',
]);
export type ConsentKind = z.infer<typeof ConsentKindSchema>;

/** POST /v1/me/consents — append-only; the latest row per kind is the current state. */
export const RecordConsentsRequestSchema = z.object({
  consents: z
    .array(
      z.object({
        kind: ConsentKindSchema,
        /** Policy version shown to the user (TERMS / PRIVACY: required). */
        version: z.string().trim().min(1).max(32).optional(),
        granted: z.boolean(),
      }),
    )
    .min(1)
    .max(5),
  source: z.enum(['signup', 'settings', 'web', 'ios', 'android']).optional(),
});
export type RecordConsentsRequest = z.infer<typeof RecordConsentsRequestSchema>;

export const ConsentStateSchema = z.object({
  kind: ConsentKindSchema,
  version: z.string().nullable(),
  granted: z.boolean(),
  at: z.string(),
});

export const ConsentsResponseSchema = z.object({
  current: z.array(ConsentStateSchema),
  /** Versions the user must have accepted. */
  required: z.object({ terms: z.string(), privacy: z.string() }),
  /** True when TERMS or PRIVACY is missing / older than required. */
  needsAcceptance: z.boolean(),
});
export type ConsentsResponse = z.infer<typeof ConsentsResponseSchema>;

/** GET /v1/me/export */
export const LatestDataExportResponseSchema = z.object({ export: DataExportDtoSchema.nullable() });
export type LatestDataExportResponse = z.infer<typeof LatestDataExportResponseSchema>;
