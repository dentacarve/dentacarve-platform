import { z } from 'zod';
import { PaginationQuerySchema } from '../api';
import { FileKindSchema } from '../enums';
import { FdiToothSchema } from '../teeth';

export const CaseToothSchema = z.object({
  fdi: FdiToothSchema,
  /** Data-defined role code, e.g. PREP, PONTIC, IMPLANT, ABUTMENT. */
  role: z.string().default('PREP'),
});

export const CaseFileDtoSchema = z.object({
  id: z.string(),
  kind: FileKindSchema,
  slot: z.string().nullable(),
  displayName: z.string(),
  sizeBytes: z.number().int(),
  contentType: z.string().nullable(),
  uploadStatus: z.string(),
  processingStatus: z.string(),
  /** Design version the file belongs to (outputs / previews). */
  designVersionId: z.string().nullable(),
  /** true for final design files until the case is paid (BR-01). */
  locked: z.boolean(),
  sha256: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type CaseFileDto = z.infer<typeof CaseFileDtoSchema>;

export const CaseStatusEventSchema = z.object({
  fromStatus: z.string().nullable(),
  toStatus: z.string(),
  /** Customer-facing label of toStatus. */
  label: z.string(),
  at: z.string().datetime(),
  reasonCode: z.string().nullable(),
  note: z.string().nullable(),
  /** USER | SYSTEM */
  actorType: z.string(),
});
export type CaseStatusEvent = z.infer<typeof CaseStatusEventSchema>;

/** Non-status activity from the audit log (uploads, downloads, approvals, payments). */
export const CaseActivitySchema = z.object({
  action: z.string(),
  at: z.string().datetime(),
  actorName: z.string().nullable(),
  summary: z.string(),
});
export type CaseActivity = z.infer<typeof CaseActivitySchema>;

export const CaseSummarySchema = z.object({
  id: z.string(),
  reference: z.string(),
  organizationId: z.string(),
  orderId: z.string(),
  caseTypeCode: z.string(),
  caseTypeName: z.string(),
  tierCode: z.string(),
  tierName: z.string(),
  status: z.string(),
  statusLabel: z.string(),
  /** draft | intake | production | review | payment | done | cancelled */
  statusCategory: z.string(),
  teeth: z.array(z.number().int()),
  slaDueAt: z.string().datetime().nullable(),
  amountMinor: z.number().int().nullable(),
  currency: z.string().nullable(),
  /** Only present for customer roles (FR-026: never sent to designers). */
  patientReference: z.string().nullable().optional(),
  /** Where the case came in: WEB | MOBILE | WHATSAPP | … (source badge). */
  intakeChannel: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type CaseSummary = z.infer<typeof CaseSummarySchema>;

/**
 * Case note. CUSTOMER notes are visible to the clinic; INTERNAL notes only to
 * platform staff (designers, QC, ops). Design-version notes count as CUSTOMER.
 */
export const CaseNoteDtoSchema = z.object({
  id: z.string(),
  body: z.string(),
  visibility: z.enum(['CUSTOMER', 'INTERNAL']),
  authorName: z.string().nullable(),
  /** true when written by the case's organisation (vs platform staff). */
  fromCustomer: z.boolean(),
  designVersionId: z.string().nullable(),
  /** NOTE (thread message) | VERSION_NOTE (designer's note on a design version) */
  source: z.enum(['NOTE', 'VERSION_NOTE']),
  createdAt: z.string().datetime(),
  /** Mobile shorthand: display author (authorName, or "DentaCarve team"). Always sent by the API. */
  author: z.string().optional(),
  /** Mobile shorthand: same as createdAt. Always sent by the API. */
  at: z.string().datetime().optional(),
});
export type CaseNoteDto = z.infer<typeof CaseNoteDtoSchema>;

/** POST /v1/cases/:id/notes — customers can only write CUSTOMER notes. */
export const CreateCaseNoteRequestSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  visibility: z.enum(['CUSTOMER', 'INTERNAL']).default('CUSTOMER'),
  designVersionId: z.string().optional(),
});
export type CreateCaseNoteRequest = z.infer<typeof CreateCaseNoteRequestSchema>;

export const OpenPaymentSchema = z.object({
  id: z.string(),
  provider: z.string(),
  status: z.enum(['CREATED', 'PENDING', 'VERIFYING']),
  amountMinor: z.number().int(),
  currency: z.string(),
});
export type OpenPayment = z.infer<typeof OpenPaymentSchema>;

/** GET /v1/cases/:id/payment */
export const CaseOpenPaymentResponseSchema = z.object({
  openPayment: OpenPaymentSchema.nullable(),
});
export type CaseOpenPaymentResponse = z.infer<typeof CaseOpenPaymentResponseSchema>;

export const CaseDetailSchema = CaseSummarySchema.extend({
  /** Doctor's comment from the upload step (null when none). Optional for older API builds. */
  intakeNote: z.string().nullable().optional(),
  rx: z.record(z.unknown()),
  rxFormVersionId: z.string().nullable(),
  files: z.array(CaseFileDtoSchema),
  timeline: z.array(CaseStatusEventSchema),
  activity: z.array(CaseActivitySchema),
  designVersions: z.array(
    z.object({
      id: z.string(),
      number: z.number().int(),
      status: z.string(),
      submittedAt: z.string().datetime().nullable(),
      previewReady: z.boolean(),
    }),
  ),
  /**
   * Actions the CALLER may take now: submit, cancel, approve, request_changes,
   * pay, download, upload, edit (+ staff transition targets as `to:<STATUS>`).
   */
  allowedActions: z.array(z.string()),
  /** Price snapshot (immutable after submit). */
  priceSnapshot: z.record(z.unknown()).nullable(),
  creditsCenti: z.number().int().nullable(),
  approvedVersionId: z.string().nullable(),
  submittedAt: z.string().datetime().nullable(),
  approvedAt: z.string().datetime().nullable(),
  paidAt: z.string().datetime().nullable(),
  releasedAt: z.string().datetime().nullable(),
  /** true once the final bundle can be downloaded (paid). */
  filesReleased: z.boolean(),
  /**
   * Notes from the design team (and the clinic's replies). Customers get
   * CUSTOMER notes only; staff also see INTERNAL notes. Oldest first.
   */
  designerNotes: z.array(CaseNoteDtoSchema).default([]),
  /** How the case is being paid: credits (covered by the plan) or money. Null before approval. */
  coveredByCredits: z.boolean().nullable().default(null),
  /**
   * The unfinished payment covering this case (CREATED / PENDING / VERIFYING),
   * so a bank transfer started elsewhere can be resumed. Always sent by the API
   * (null when there is none); optional only for older clients' fixtures.
   */
  openPayment: z
    .lazy(() => OpenPaymentSchema)
    .nullable()
    .optional(),
});
export type CaseDetail = z.infer<typeof CaseDetailSchema>;

export const CreateCaseRequestSchema = z.object({
  /** Optional when the x-org-id header is sent (header wins; both must match if both sent). */
  organizationId: z.string().optional(),
  caseTypeCode: z.string(),
  tierCode: z.string(),
  teeth: z.array(CaseToothSchema).default([]),
  rx: z.record(z.unknown()).default({}),
  patientReference: z.string().trim().max(64).optional(),
  prescriberUserId: z.string().optional(),
  endClientName: z.string().max(160).optional(),
});
export type CreateCaseRequest = z.infer<typeof CreateCaseRequestSchema>;

/** One case inside a multi-case order (FR-025). */
export const CreateOrderCaseSchema = CreateCaseRequestSchema.omit({ organizationId: true });
export type CreateOrderCase = z.infer<typeof CreateOrderCaseSchema>;

/** POST /v1/orders — one order, 1..20 cases, each with its own status, price and SLA. */
export const CreateOrderRequestSchema = z.object({
  organizationId: z.string().optional(),
  cases: z.array(CreateOrderCaseSchema).min(1).max(20),
});
export type CreateOrderRequest = z.infer<typeof CreateOrderRequestSchema>;

export const UpdateCaseRequestSchema = CreateCaseRequestSchema.omit({
  organizationId: true,
})
  .partial()
  .extend({
    /** Doctor's comment from the upload step (Case.intakeNote); "" clears it. */
    intakeNote: z.string().max(4000).optional(),
  });
export type UpdateCaseRequest = z.infer<typeof UpdateCaseRequestSchema>;

/**
 * POST /v1/cases/intake — upload-first draft: no case type yet (hidden UNSPECIFIED
 * type, default tier, no price). Set the case type later with PATCH /cases/:id.
 */
export const CreateIntakeRequestSchema = z.object({
  organizationId: z.string().optional(),
  intakeNote: z.string().max(4000).optional(),
  patientReference: z.string().trim().max(64).optional(),
});
export type CreateIntakeRequest = z.infer<typeof CreateIntakeRequestSchema>;

export const CaseListQuerySchema = PaginationQuerySchema.extend({
  organizationId: z.string().optional(),
  status: z.string().optional(),
  caseTypeCode: z.string().optional(),
  tierCode: z.string().optional(),
  q: z.string().max(100).optional(),
});
export type CaseListQuery = z.infer<typeof CaseListQuerySchema>;

export const SubmitCaseRequestSchema = z.object({
  /** Snapshot id/total the customer saw; server rejects if price changed (BR-41). */
  expectedTotalMinor: z.number().int(),
  acceptedPolicyVersions: z
    .array(z.object({ code: z.string(), version: z.number().int() }))
    .default([]),
});
export type SubmitCaseRequest = z.infer<typeof SubmitCaseRequestSchema>;

export const CreateOrderResponseSchema = z.object({
  orderId: z.string(),
  cases: z.array(CaseDetailSchema),
});
export type CreateOrderResponse = z.infer<typeof CreateOrderResponseSchema>;

export const CancelCaseRequestSchema = z.object({ reason: z.string().trim().max(500).optional() });
export type CancelCaseRequest = z.infer<typeof CancelCaseRequestSchema>;

/** Staff/designer transitions (POST /v1/cases/:id/transition). Allowed only if the workflow permits it for the caller. */
export const CaseTransitionRequestSchema = z.object({
  to: z.string(),
  reasonCode: z.string().max(64).optional(),
  note: z.string().max(2000).optional(),
  /** For -> ASSIGNED: the designer (defaults to the caller). */
  assigneeUserId: z.string().optional(),
});
export type CaseTransitionRequest = z.infer<typeof CaseTransitionRequestSchema>;

export const ApproveRequestSchema = z.object({
  designVersionId: z.string(),
});
export type ApproveRequest = z.infer<typeof ApproveRequestSchema>;

/** 3D anchor for a pinned comment (position on the preview mesh). */
export const Anchor3DSchema = z.object({
  meshId: z.string(),
  position: z.tuple([z.number(), z.number(), z.number()]),
  normal: z.tuple([z.number(), z.number(), z.number()]).optional(),
  cameraPosition: z.tuple([z.number(), z.number(), z.number()]).optional(),
});
export type Anchor3D = z.infer<typeof Anchor3DSchema>;

export const RequestChangesRequestSchema = z.object({
  designVersionId: z.string(),
  categories: z.array(z.string()).default([]),
  comment: z.string().trim().min(1).max(4000),
  pins: z.array(z.object({ anchor: Anchor3DSchema, comment: z.string().max(2000) })).default([]),
  /**
   * Review loop: images / files / voice notes uploaded first (presign with a
   * REVIEW_ATTACHMENT_KINDS kind while the draft awaits review).
   */
  attachmentFileIds: z.array(z.string()).max(10).default([]),
});
export type RequestChangesRequest = z.infer<typeof RequestChangesRequestSchema>;

export const CommentDtoSchema = z.object({
  id: z.string(),
  body: z.string(),
  anchor: Anchor3DSchema.nullable(),
  designVersionId: z.string().nullable(),
  revisionId: z.string().nullable(),
  authorName: z.string().nullable(),
  /** true when written by the case's organisation (vs platform staff). */
  fromCustomer: z.boolean(),
  createdAt: z.string().datetime(),
});
export type CommentDto = z.infer<typeof CommentDtoSchema>;

/** GET /v1/cases/:id/design-versions/:versionId */
export const DesignVersionDetailSchema = z.object({
  id: z.string(),
  caseId: z.string(),
  number: z.number().int(),
  status: z.string(),
  notes: z.string().nullable(),
  submittedAt: z.string().datetime().nullable(),
  /**
   * Protected preview (watermarked, perturbed copy — never the manufacturable
   * file). Short-lived signed URL; ask again when it expires.
   */
  preview: z
    .object({
      fileId: z.string(),
      url: z.string().url(),
      expiresAt: z.string().datetime(),
      format: z.enum(['stl', 'glb']),
      sizeBytes: z.number().int(),
      watermarked: z.boolean(),
    })
    .nullable(),
  /** Final files of this version (metadata only; `locked` until paid). */
  outputs: z.array(CaseFileDtoSchema),
  /**
   * Review loop: the HTML 3D file of this version (designer upload) — null
   * when none was uploaded (one is generated from the preview on download).
   */
  designHtml: z
    .object({ fileId: z.string(), displayName: z.string(), sizeBytes: z.number().int() })
    .nullable()
    .optional(),
  comments: z.array(CommentDtoSchema),
  canApprove: z.boolean(),
  canRequestChanges: z.boolean(),
});
export type DesignVersionDetail = z.infer<typeof DesignVersionDetailSchema>;

/** Designer: POST /v1/cases/:id/design-versions (outputs uploaded first with kind OUTPUT_*). */
export const CreateDesignVersionRequestSchema = z.object({
  /** OUTPUT_* files, plus optionally one DESIGN_HTML (HTML 3D viewer for the doctor). */
  outputFileIds: z.array(z.string()).min(1).max(50),
  notes: z.string().max(4000).optional(),
  aiUsed: z.boolean().default(false),
});
export type CreateDesignVersionRequest = z.infer<typeof CreateDesignVersionRequestSchema>;

/** GET /v1/cases/:id/bundle — released final files with short-lived links (402 until paid). */
export const CaseBundleResponseSchema = z.object({
  caseId: z.string(),
  designVersionId: z.string(),
  files: z.array(
    z.object({
      fileId: z.string(),
      kind: FileKindSchema,
      displayName: z.string(),
      sizeBytes: z.number().int(),
      url: z.string().url(),
      expiresAt: z.string().datetime(),
    }),
  ),
});
export type CaseBundleResponse = z.infer<typeof CaseBundleResponseSchema>;
