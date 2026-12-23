/**
 * Admin APIs (Phase 2): catalogue (case types, tiers), pricing rule sets,
 * workflow definitions, users/orgs/roles, monitoring and dashboard KPIs.
 */
import { z } from 'zod';
import { PaginationQuerySchema } from '../api';
import { PriceBasisSchema } from '../enums';
import { CurrencyCodeSchema } from '../money';
import { TranslationsSchema } from '../i18n';
import { WorkflowDefinitionSchema } from '../workflow';
import { InputSlotSchema, RxFormSchema } from './catalog';
import { QcChecklistSchema } from './designers';

const Code = z.string().regex(/^[A-Z][A-Z0-9_]{1,48}$/, 'UPPER_SNAKE code');

// ── Case types ──────────────────────────────────────────────────────────

export const AdminCaseTypeDtoSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  category: z.string(),
  basis: PriceBasisSchema,
  enabled: z.boolean(),
  creditWeightCenti: z.number().int(),
  eligibleTierCodes: z.array(z.string()),
  inputs: z.array(InputSlotSchema),
  minUnits: z.number().int().nullable(),
  maxUnits: z.number().int().nullable(),
  requiresConsecutiveTeeth: z.boolean(),
  skill: z.string().nullable(),
  qcChecklist: QcChecklistSchema,
  icon: z.string().nullable(),
  sortOrder: z.number().int(),
  rxForm: z
    .object({
      id: z.string(),
      version: z.number().int(),
      schema: RxFormSchema.nullable(),
      publishedAt: z.string().datetime().nullable(),
      /** Per-language Rx text: {"ar": {"<fieldKey>.label": …, "<fieldKey>.help": …, "<fieldKey>.options.<value>": …}}. */
      translations: TranslationsSchema.optional(),
    })
    .nullable(),
  /** ar/fr/ru display text: {"ar": {"name": …, "inputs.<slotCode>.label": …}}. English stays in the fields. */
  translations: TranslationsSchema.optional(),
  updatedAt: z.string().datetime(),
});
export type AdminCaseTypeDto = z.infer<typeof AdminCaseTypeDtoSchema>;

export const UpsertCaseTypeRequestSchema = z.object({
  code: Code.optional(),
  name: z.string().trim().min(1).max(120),
  category: z.enum(['FIXED', 'IMPLANT', 'REMOVABLE', 'ORTHO', 'SURGICAL', 'AESTHETIC']),
  basis: PriceBasisSchema,
  enabled: z.boolean().default(true),
  creditWeightCenti: z.number().int().min(0).max(100_000),
  eligibleTierCodes: z.array(z.string()).min(1),
  /** Required / optional input files (slots). */
  inputs: z.array(InputSlotSchema).min(1),
  minUnits: z.number().int().positive().nullable().default(null),
  maxUnits: z.number().int().positive().nullable().default(null),
  requiresConsecutiveTeeth: z.boolean().default(false),
  skill: z.string().max(40).nullable().default(null),
  qcChecklist: QcChecklistSchema.optional(),
  icon: z.string().max(40).nullable().default(null),
  sortOrder: z.number().int().default(0),
  /** New Rx form schema -> published as the next RxFormVersion (old cases keep theirs). */
  rxForm: RxFormSchema.optional(),
  /** ar/fr/ru display text (name, input slot labels). Omit to keep the current translations. */
  translations: TranslationsSchema.optional(),
  /** Rx text translations for the current (or newly published) Rx form version. */
  rxFormTranslations: TranslationsSchema.optional(),
  /** Why; kept in the audit log. */
  reason: z.string().trim().max(500).optional(),
});
export type UpsertCaseTypeRequest = z.input<typeof UpsertCaseTypeRequestSchema>;

// ── Tiers ───────────────────────────────────────────────────────────────

export const AdminTierDtoSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  durationMinutes: z.number().int(),
  minDurationMinutes: z.number().int().nullable(),
  calendar: z.string(),
  timeZone: z.string(),
  capacityLimit: z.number().int().nullable(),
  whenFull: z.string(),
  priceMultiplierBps: z.number().int(),
  enabled: z.boolean(),
  sortOrder: z.number().int(),
  /** ar/fr/ru: {"ar": {"name": …}}. */
  translations: TranslationsSchema.optional(),
});
export type AdminTierDto = z.infer<typeof AdminTierDtoSchema>;

export const UpsertTierRequestSchema = z
  .object({
    code: Code.optional(),
    name: z.string().trim().min(1).max(80),
    durationMinutes: z
      .number()
      .int()
      .min(30)
      .max(60 * 24 * 30),
    minDurationMinutes: z.number().int().positive().nullable().default(null),
    calendar: z.enum(['24x7', 'BUSINESS_HOURS', 'STAFFED_HOURS']),
    timeZone: z.string().max(64).default('Asia/Kolkata'),
    capacityLimit: z.number().int().positive().nullable().default(null),
    whenFull: z.enum(['HIDE', 'WAITLIST', 'SHOW_NEXT_SLOT']).default('SHOW_NEXT_SLOT'),
    priceMultiplierBps: z.number().int().min(1000).max(100_000).default(10_000),
    enabled: z.boolean().default(true),
    sortOrder: z.number().int().default(0),
    /** ar/fr/ru display name. Omit to keep the current translations. */
    translations: TranslationsSchema.optional(),
    /** Why; kept in the audit log. */
    reason: z.string().trim().max(500).optional(),
  })
  .refine((t) => t.minDurationMinutes === null || t.minDurationMinutes <= t.durationMinutes, {
    path: ['minDurationMinutes'],
    message: 'Must not exceed durationMinutes',
  });
export type UpsertTierRequest = z.input<typeof UpsertTierRequestSchema>;

export const ToggleRequestSchema = z.object({
  enabled: z.boolean(),
  reason: z.string().max(500).optional(),
});
export type ToggleRequest = z.infer<typeof ToggleRequestSchema>;

// ── Pricing rule sets ───────────────────────────────────────────────────

export const PricingRuleInputSchema = z.object({
  kind: z.enum(['BASE', 'MODIFIER']),
  code: z.string().max(64).nullable().default(null),
  label: z.string().max(120).nullable().default(null),
  caseTypeCode: z.string().nullable().default(null),
  tierCode: z.string().nullable().default(null),
  planCode: z.string().nullable().default(null),
  countryCode: z.string().length(2).nullable().default(null),
  organizationId: z.string().nullable().default(null),
  basis: PriceBasisSchema.nullable().default(null),
  unitAmountMinor: z.number().int().nonnegative().nullable().default(null),
  minimumMinor: z.number().int().nonnegative().nullable().default(null),
  adjustmentBps: z.number().int().min(-10_000).max(100_000).nullable().default(null),
  adjustmentMinor: z.number().int().nullable().default(null),
  fixedPer: z.enum(['CASE', 'UNIT']).nullable().default(null),
  priority: z.number().int().default(0),
  stackGroup: z.string().max(40).nullable().default(null),
  minUnits: z.number().int().positive().nullable().default(null),
  active: z.boolean().default(true),
});
export type PricingRuleInput = z.input<typeof PricingRuleInputSchema>;

export const PricingRuleDtoSchema = PricingRuleInputSchema.extend({ id: z.string() });
export type PricingRuleDto = z.infer<typeof PricingRuleDtoSchema>;

export const PricingRuleSetDtoSchema = z.object({
  id: z.string(),
  code: z.string(),
  version: z.number().int(),
  currency: z.string(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']),
  effectiveFrom: z.string().datetime(),
  effectiveTo: z.string().datetime().nullable(),
  notes: z.string().nullable(),
  publishedAt: z.string().datetime().nullable(),
  ruleCount: z.number().int(),
  rules: z.array(PricingRuleDtoSchema).optional(),
  createdAt: z.string().datetime(),
});
export type PricingRuleSetDto = z.infer<typeof PricingRuleSetDtoSchema>;

/** Create a DRAFT: from scratch (rules) or as the next version of `code` copying its latest version. */
export const CreatePricingDraftRequestSchema = z.object({
  /** e.g. INR-DEFAULT (seeded books use a hyphen). */
  code: z.string().regex(/^[A-Z][A-Z0-9_-]{1,40}$/),
  currency: CurrencyCodeSchema,
  effectiveFrom: z.coerce.date(),
  effectiveTo: z.coerce.date().nullable().default(null),
  notes: z.string().max(1000).optional(),
  /** Copy rules from the latest version of the same code (default true when rules omitted). */
  copyFromLatest: z.boolean().optional(),
  rules: z.array(PricingRuleInputSchema).max(2000).optional(),
});
export type CreatePricingDraftRequest = z.input<typeof CreatePricingDraftRequestSchema>;

export const UpdatePricingDraftRequestSchema = z.object({
  effectiveFrom: z.coerce.date().optional(),
  effectiveTo: z.coerce.date().nullable().optional(),
  notes: z.string().max(1000).optional(),
  /** Replaces all rules of the draft. */
  rules: z.array(PricingRuleInputSchema).max(2000).optional(),
});
export type UpdatePricingDraftRequest = z.input<typeof UpdatePricingDraftRequestSchema>;

export const PublishRequestSchema = z.object({ reason: z.string().max(500).optional() });
export type PublishRequest = z.infer<typeof PublishRequestSchema>;

export const PricingPreviewRequestSchema = z.object({
  caseTypeCode: z.string(),
  tierCode: z.string(),
  units: z.number().int().positive().default(1),
  planCode: z.string().optional(),
  countryCode: z.string().length(2).optional(),
  organizationId: z.string().optional(),
  at: z.coerce.date().optional(),
});
export type PricingPreviewRequest = z.input<typeof PricingPreviewRequestSchema>;

export const PricingPreviewResponseSchema = z.object({
  ruleSetId: z.string(),
  currency: z.string(),
  totalMinor: z.number().int(),
  snapshot: z.record(z.unknown()),
  /** Same input against the currently effective PUBLISHED set (null if none). */
  publishedTotalMinor: z.number().int().nullable(),
});
export type PricingPreviewResponse = z.infer<typeof PricingPreviewResponseSchema>;

// ── Workflows ───────────────────────────────────────────────────────────

export const WorkflowDtoSchema = z.object({
  id: z.string(),
  code: z.string(),
  version: z.number().int(),
  name: z.string(),
  caseTypeCode: z.string().nullable(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'RETIRED']),
  active: z.boolean(),
  publishedAt: z.string().datetime().nullable(),
  caseCount: z.number().int(),
  definition: WorkflowDefinitionSchema,
  createdAt: z.string().datetime(),
});
export type WorkflowDto = z.infer<typeof WorkflowDtoSchema>;

export const CreateWorkflowDraftRequestSchema = z.object({
  code: z.string().regex(/^[A-Z][A-Z0-9_]{1,40}$/),
  caseTypeCode: z.string().nullable().default(null),
  /** Omit to copy the latest version of `code`. version/code inside are overwritten. */
  definition: z.unknown().optional(),
});
export type CreateWorkflowDraftRequest = z.input<typeof CreateWorkflowDraftRequestSchema>;

export const UpdateWorkflowDraftRequestSchema = z.object({ definition: z.unknown() });
export type UpdateWorkflowDraftRequest = z.infer<typeof UpdateWorkflowDraftRequestSchema>;

export const WorkflowValidationSchema = z.object({
  valid: z.boolean(),
  errors: z.array(z.object({ path: z.string(), message: z.string() })),
  warnings: z.array(z.object({ path: z.string(), message: z.string() })),
});
export type WorkflowValidation = z.infer<typeof WorkflowValidationSchema>;

// ── Users / orgs / roles ────────────────────────────────────────────────

export const AdminUserDtoSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  /** Masked. */
  identifiers: z.array(z.object({ type: z.string(), value: z.string(), verified: z.boolean() })),
  status: z.string(),
  memberships: z.array(
    z.object({
      organizationId: z.string(),
      organizationName: z.string(),
      isInternal: z.boolean(),
      roleCode: z.string(),
      status: z.string(),
    }),
  ),
  createdAt: z.string().datetime(),
  lastLoginAt: z.string().datetime().nullable(),
});
export type AdminUserDto = z.infer<typeof AdminUserDtoSchema>;

export const AdminUserListQuerySchema = PaginationQuerySchema.extend({
  q: z.string().max(120).optional(),
  roleCode: z.string().optional(),
  staffOnly: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .transform((v) => v === true || v === 'true' || v === '1')
    .optional(),
});
export type AdminUserListQuery = z.input<typeof AdminUserListQuerySchema>;

export const UpdateAdminUserRequestSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  reason: z.string().max(500).optional(),
});
export type UpdateAdminUserRequest = z.infer<typeof UpdateAdminUserRequestSchema>;

export const PutMembershipRequestSchema = z.object({
  organizationId: z.string(),
  roleCode: z.string(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'REMOVED']).default('ACTIVE'),
  reason: z.string().max(500).optional(),
});
export type PutMembershipRequest = z.input<typeof PutMembershipRequestSchema>;

export const AdminOrgDtoSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  typeCode: z.string(),
  countryCode: z.string(),
  billingCurrency: z.string(),
  status: z.string(),
  isInternal: z.boolean(),
  memberCount: z.number().int(),
  caseCount: z.number().int(),
  planCode: z.string().nullable(),
  creditsBalanceCenti: z.number().int().nullable(),
  createdAt: z.string().datetime(),
});
export type AdminOrgDto = z.infer<typeof AdminOrgDtoSchema>;

export const AdminOrgListQuerySchema = PaginationQuerySchema.extend({
  q: z.string().max(120).optional(),
  countryCode: z.string().length(2).optional(),
});
export type AdminOrgListQuery = z.input<typeof AdminOrgListQuerySchema>;

export const UpdateAdminOrgRequestSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  billingCurrency: CurrencyCodeSchema.optional(),
  reason: z.string().max(500).optional(),
});
export type UpdateAdminOrgRequest = z.infer<typeof UpdateAdminOrgRequestSchema>;

export const UpsertRoleRequestSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(300).nullable().default(null),
  scope: z.enum(['PLATFORM', 'ORGANIZATION']),
  permissions: z.array(z.string()).max(500),
  /** A brand new role: refuse when the code is already taken instead of replacing that role. */
  create: z.boolean().optional(),
  /** Why; kept in the audit log. */
  reason: z.string().trim().max(500).optional(),
});
export type UpsertRoleRequest = z.input<typeof UpsertRoleRequestSchema>;

/** GET /v1/admin/roles — every role with its permission codes and limits. */
export const AdminRoleDtoSchema = z.object({
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  scope: z.string(),
  permissions: z.array(z.string()),
  isSystem: z.boolean(),
  active: z.boolean(),
  /** Monetary limits: refundMinor in US cents (converted per payment), refundMinor_INR etc. to set one exactly. */
  limits: z.record(z.number()).nullable(),
  /** Active memberships holding this role. */
  memberCount: z.number().int(),
});
export type AdminRoleDto = z.infer<typeof AdminRoleDtoSchema>;

export const AdminRoleListQuerySchema = z.object({
  scope: z.enum(['ORGANIZATION', 'PLATFORM']).optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});
export type AdminRoleListQuery = z.input<typeof AdminRoleListQuerySchema>;

export const PermissionDtoSchema = z.object({
  code: z.string(),
  description: z.string().nullable(),
  moduleCode: z.string().nullable(),
});
export type PermissionDto = z.infer<typeof PermissionDtoSchema>;

// ── Monitoring ──────────────────────────────────────────────────────────

export const ErrorGroupDtoSchema = z.object({
  fingerprint: z.string(),
  source: z.string(),
  level: z.string(),
  message: z.string(),
  code: z.string().nullable(),
  route: z.string().nullable(),
  count: z.number().int(),
  users: z.number().int(),
  firstSeenAt: z.string().datetime(),
  lastSeenAt: z.string().datetime(),
  lastRequestId: z.string().nullable(),
  lastRelease: z.string().nullable(),
});
export type ErrorGroupDto = z.infer<typeof ErrorGroupDtoSchema>;

export const ErrorGroupQuerySchema = z.object({
  since: z.coerce.date().optional(),
  source: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export type ErrorGroupQuery = z.input<typeof ErrorGroupQuerySchema>;

export const ErrorEventDtoSchema = z.object({
  id: z.string(),
  source: z.string(),
  level: z.string(),
  message: z.string(),
  stack: z.string().nullable(),
  route: z.string().nullable(),
  method: z.string().nullable(),
  statusCode: z.number().int().nullable(),
  requestId: z.string().nullable(),
  userId: z.string().nullable(),
  release: z.string().nullable(),
  platform: z.string().nullable(),
  context: z.unknown().nullable(),
  createdAt: z.string().datetime(),
});
export type ErrorEventDto = z.infer<typeof ErrorEventDtoSchema>;

export const JobRunDtoSchema = z.object({
  id: z.string(),
  jobId: z.string().nullable(),
  jobType: z.string(),
  cronName: z.string().nullable(),
  status: z.string(),
  attempt: z.number().int(),
  error: z.string().nullable(),
  durationMs: z.number().int().nullable(),
  startedAt: z.string().datetime(),
  finishedAt: z.string().datetime().nullable(),
});
export type JobRunDto = z.infer<typeof JobRunDtoSchema>;

/** A background job (queue row). */
export const JobDtoSchema = z.object({
  id: z.string(),
  type: z.string(),
  status: z.enum(['QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'DEAD', 'CANCELLED']),
  attempts: z.number().int(),
  maxAttempts: z.number().int(),
  runAt: z.string().datetime(),
  lastError: z.string().nullable(),
  dedupeKey: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type JobDto = z.infer<typeof JobDtoSchema>;

/** POST /v1/admin/monitoring/jobs/:id/retry — requeue a FAILED/DEAD job (audited). */
export const RetryJobRequestSchema = z.object({
  reason: z.string().trim().min(3).max(500),
  /** Start the attempt counter again (default true); false keeps the history count. */
  resetAttempts: z.boolean().default(true),
});
export type RetryJobRequest = z.input<typeof RetryJobRequestSchema>;

export const JobRunQuerySchema = PaginationQuerySchema.extend({
  jobType: z.string().optional(),
  status: z.string().optional(),
});
export type JobRunQuery = z.input<typeof JobRunQuerySchema>;

export const LatencyStatSchema = z.object({
  route: z.string(),
  method: z.string(),
  count: z.number().int(),
  errors: z.number().int(),
  p50Ms: z.number(),
  p95Ms: z.number(),
  p99Ms: z.number(),
  maxMs: z.number(),
});
export type LatencyStat = z.infer<typeof LatencyStatSchema>;

export const HealthSummarySchema = z.object({
  status: z.enum(['ok', 'degraded', 'down']),
  version: z.string(),
  uptimeSeconds: z.number().int(),
  db: z.object({ status: z.string(), latencyMs: z.number().nullable() }),
  providers: z.record(z.object({ provider: z.string(), configured: z.boolean() })),
  jobs: z.object({
    queued: z.number().int(),
    running: z.number().int(),
    dead: z.number().int(),
    oldestQueuedAt: z.string().datetime().nullable(),
    failedLast24h: z.number().int(),
  }),
  errorsLast24h: z.number().int(),
  /** Since this API instance started (in-memory; per instance on serverless). */
  latency: z.array(LatencyStatSchema),
  latencyWindowStartedAt: z.string().datetime(),
});
export type HealthSummary = z.infer<typeof HealthSummarySchema>;

// ── Dashboard ───────────────────────────────────────────────────────────

export const DashboardKpisSchema = z.object({
  generatedAt: z.string().datetime(),
  casesByStatus: z.array(z.object({ status: z.string(), count: z.number().int() })),
  sla: z.object({
    atRisk: z.number().int(),
    breached: z.number().int(),
    onTrack: z.number().int(),
    paused: z.number().int(),
  }),
  revenueByDay: z.array(
    z.object({ day: z.string(), currency: z.string(), amountMinor: z.number().int() }),
  ),
  pendingBankTransfers: z.number().int(),
  orphanedPayments: z.number().int(),
  designerUtilisation: z.array(
    z.object({
      userId: z.string(),
      name: z.string().nullable(),
      activeCases: z.number().int(),
      maxActiveCases: z.number().int(),
      utilisationBps: z.number().int(),
      completedLast7d: z.number().int(),
    }),
  ),
});
export type DashboardKpis = z.infer<typeof DashboardKpisSchema>;

export const DashboardQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(366).default(30),
});
export type DashboardQuery = z.input<typeof DashboardQuerySchema>;
