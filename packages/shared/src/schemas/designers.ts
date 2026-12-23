/** Designer team, production queue, QC and designer earnings (Phase 2). */
import { z } from 'zod';
import { PaginationQuerySchema } from '../api';
import { CurrencyCodeSchema } from '../money';

export const RateCardSchema = z.object({
  /** Payout per credit (minor units of payoutCurrency). */
  defaultPerCreditMinor: z.number().int().nonnegative().optional(),
  /** Per case type: payout per credit (overrides default). */
  byCaseType: z.record(z.number().int().nonnegative()).default({}),
});
export type RateCard = z.infer<typeof RateCardSchema>;

export const DesignerProfileDtoSchema = z.object({
  userId: z.string(),
  name: z.string().nullable(),
  roleCode: z.string().nullable(),
  isFreelancer: z.boolean(),
  /** Case-type skill codes (CaseType.skill), e.g. CROWN_BRIDGE, IMPLANT. */
  skills: z.array(z.string()),
  seniority: z.string().nullable(),
  timeZone: z.string(),
  shiftStartMinute: z.number().int().nullable(),
  shiftEndMinute: z.number().int().nullable(),
  capacityPerDay: z.number().int().nullable(),
  maxActiveCases: z.number().int(),
  payoutCurrency: z.string().nullable(),
  rateCard: RateCardSchema.nullable(),
  active: z.boolean(),
  /** Cases in production now (ASSIGNED..PREVIEW_PROCESSING, REVISION_REQUESTED). */
  activeCases: z.number().int(),
  /** Inside the shift window right now (true when no window is set). */
  onShift: z.boolean(),
});
export type DesignerProfileDto = z.infer<typeof DesignerProfileDtoSchema>;

export const UpsertDesignerProfileRequestSchema = z.object({
  isFreelancer: z.boolean().optional(),
  skills: z.array(z.string().min(1)).max(50).optional(),
  seniority: z.string().max(40).nullable().optional(),
  timeZone: z.string().max(64).optional(),
  shiftStartMinute: z.number().int().min(0).max(1439).nullable().optional(),
  shiftEndMinute: z.number().int().min(0).max(1440).nullable().optional(),
  capacityPerDay: z.number().int().positive().nullable().optional(),
  maxActiveCases: z.number().int().min(1).max(100).optional(),
  payoutCurrency: CurrencyCodeSchema.nullable().optional(),
  rateCard: RateCardSchema.nullable().optional(),
  active: z.boolean().optional(),
  /** Platform role to give (DESIGNER / FREELANCER / QC_REVIEWER); creates the membership if missing. */
  roleCode: z.enum(['DESIGNER', 'FREELANCER', 'QC_REVIEWER']).optional(),
  /** Why; kept in the audit log. */
  reason: z.string().trim().max(500).optional(),
});
export type UpsertDesignerProfileRequest = z.infer<typeof UpsertDesignerProfileRequestSchema>;

export const SlaRiskSchema = z.enum(['BREACHED', 'AT_RISK', 'ON_TRACK', 'PAUSED', 'NONE']);
export type SlaRisk = z.infer<typeof SlaRiskSchema>;

/** De-identified queue row: no patient reference, no price (BR-18/FR-026). */
export const QueueItemSchema = z.object({
  caseId: z.string(),
  reference: z.string(),
  status: z.string(),
  caseTypeCode: z.string(),
  caseTypeName: z.string(),
  skill: z.string().nullable(),
  tierCode: z.string(),
  tierName: z.string(),
  units: z.number().int(),
  creditsCenti: z.number().int().nullable(),
  slaDueAt: z.string().datetime().nullable(),
  /** Minutes until due (negative = overdue); null when no SLA. */
  minutesRemaining: z.number().int().nullable(),
  slaRisk: SlaRiskSchema,
  assignedDesignerId: z.string().nullable(),
  assignedDesignerName: z.string().nullable(),
  qcReviewerId: z.string().nullable(),
  /** Latest design version number (0 = none yet). */
  latestVersion: z.number().int(),
  revisionCount: z.number().int(),
  canClaim: z.boolean(),
  submittedAt: z.string().datetime().nullable(),
});
export type QueueItem = z.infer<typeof QueueItemSchema>;

const csv = z
  .string()
  .optional()
  .transform((v) =>
    v
      ? v
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined,
  );

/** GET /v1/designer/queue and /v1/qc/queue — sorted by SLA risk (most urgent first). */
export const QueueQuerySchema = PaginationQuerySchema.extend({
  /** mine (assigned to me) | unassigned (claimable) | all (staff with case.view.all) */
  scope: z.enum(['mine', 'unassigned', 'all']).default('mine'),
  status: csv,
  caseTypeCode: csv,
  tierCode: csv,
  skill: z.string().optional(),
  risk: csv,
  designerId: z.string().optional(),
  /** Case number, or part of it. For staff who see every case it also finds finished ones. */
  q: z.string().trim().max(100).optional(),
});
export type QueueQuery = z.input<typeof QueueQuerySchema>;
export type QueueQueryParsed = z.output<typeof QueueQuerySchema>;

/** POST /v1/cases/:id/assign — staff assign/reassign (null = auto by the configured strategy). */
export const AssignCaseRequestSchema = z.object({
  designerUserId: z.string().nullable().optional(),
  reasonCode: z.string().max(64).optional(),
  note: z.string().max(1000).optional(),
});
export type AssignCaseRequest = z.infer<typeof AssignCaseRequestSchema>;

export const UnassignCaseRequestSchema = z.object({
  reasonCode: z.string().min(1).max(64),
  note: z.string().max(1000).optional(),
});
export type UnassignCaseRequest = z.infer<typeof UnassignCaseRequestSchema>;

export const AssignmentResultSchema = z.object({
  caseId: z.string(),
  status: z.string(),
  designerUserId: z.string().nullable(),
  designerName: z.string().nullable(),
  strategy: z.enum(['MANUAL', 'ROUND_ROBIN', 'SKILL_CAPACITY', 'CLAIM']),
});
export type AssignmentResult = z.infer<typeof AssignmentResultSchema>;

export const QcChecklistItemSchema = z.object({
  code: z.string().regex(/^[A-Z][A-Z0-9_]{1,48}$/),
  label: z.string().min(1).max(200),
  required: z.boolean().default(true),
  /** QC_FAIL_REASON code implied when this row fails. */
  reasonCode: z.string().nullable().default(null),
});
export type QcChecklistItem = z.infer<typeof QcChecklistItemSchema>;
export const QcChecklistSchema = z.array(QcChecklistItemSchema).max(60);

export const QcReviewRequestSchema = z
  .object({
    designVersionId: z.string(),
    result: z.enum(['PASS', 'FAIL']),
    /** Row code -> pass(true)/fail(false). Every required row must be answered. */
    checklist: z.record(z.boolean()).default({}),
    /** QC_FAIL_REASON codes (required on FAIL; implied by failed rows too). */
    reasonCodes: z.array(z.string()).default([]),
    /** INTERNAL note to the designer. */
    notes: z.string().max(4000).optional(),
  })
  .superRefine((v, ctx) => {
    if (
      v.result === 'FAIL' &&
      v.reasonCodes.length === 0 &&
      !Object.values(v.checklist).includes(false)
    )
      ctx.addIssue({
        code: 'custom',
        path: ['reasonCodes'],
        message: 'Give at least one reason (or fail a checklist row)',
      });
  });
export type QcReviewRequest = z.input<typeof QcReviewRequestSchema>;

export const QcReviewDtoSchema = z.object({
  id: z.string(),
  caseId: z.string(),
  designVersionId: z.string(),
  versionNumber: z.number().int(),
  reviewerId: z.string(),
  reviewerName: z.string().nullable(),
  result: z.enum(['PASS', 'FAIL']),
  checklist: z.record(z.boolean()),
  reasonCodes: z.array(z.string()),
  notes: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type QcReviewDto = z.infer<typeof QcReviewDtoSchema>;

/** GET /v1/qc/cases/:id — what the reviewer needs. */
export const QcCaseViewSchema = z.object({
  caseId: z.string(),
  reference: z.string(),
  status: z.string(),
  caseTypeCode: z.string(),
  checklist: QcChecklistSchema,
  designVersionId: z.string().nullable(),
  versionNumber: z.number().int().nullable(),
  reviews: z.array(QcReviewDtoSchema),
});
export type QcCaseView = z.infer<typeof QcCaseViewSchema>;

export const DesignerEarningDtoSchema = z.object({
  id: z.string(),
  designerUserId: z.string(),
  caseId: z.string().nullable(),
  caseReference: z.string().nullable(),
  type: z.enum(['CASE', 'ADJUSTMENT', 'REVERSAL']),
  creditsCenti: z.number().int(),
  amountMinor: z.number().int(),
  currency: z.string(),
  status: z.enum(['PENDING', 'APPROVED', 'PAID', 'VOID']),
  note: z.string().nullable(),
  createdAt: z.string().datetime(),
  paidAt: z.string().datetime().nullable(),
});
export type DesignerEarningDto = z.infer<typeof DesignerEarningDtoSchema>;

export const EarningsQuerySchema = PaginationQuerySchema.extend({
  designerId: z.string().optional(),
  status: z.enum(['PENDING', 'APPROVED', 'PAID', 'VOID']).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});
export type EarningsQuery = z.input<typeof EarningsQuerySchema>;

export const EarningsSummarySchema = z.object({
  items: z.array(DesignerEarningDtoSchema),
  nextCursor: z.string().nullable(),
  /** Totals per currency x status over the filter (not just this page). */
  totals: z.array(
    z.object({ currency: z.string(), status: z.string(), amountMinor: z.number().int() }),
  ),
});
export type EarningsSummary = z.infer<typeof EarningsSummarySchema>;

export const EarningAdjustmentRequestSchema = z.object({
  designerUserId: z.string(),
  amountMinor: z.number().int(),
  currency: CurrencyCodeSchema,
  note: z.string().min(1).max(500),
  caseId: z.string().optional(),
});
export type EarningAdjustmentRequest = z.infer<typeof EarningAdjustmentRequestSchema>;

export const MarkEarningsPaidRequestSchema = z.object({
  ids: z.array(z.string()).min(1).max(500),
  note: z.string().max(500).optional(),
});
export type MarkEarningsPaidRequest = z.infer<typeof MarkEarningsPaidRequestSchema>;
