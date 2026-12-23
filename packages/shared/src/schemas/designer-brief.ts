/**
 * GET /v1/designer/cases/:id/brief — everything a designer needs to design the
 * file, in one de-identified read (FR-026: never a patient reference, clinic
 * or doctor name, or price). Files use a plain `kind` string so kinds added
 * later (VOICE_NOTE, DESIGN_HTML) show up without a schema change.
 */
import { z } from 'zod';
import { SlaRiskSchema } from './designers';

export const BriefFileSchema = z.object({
  id: z.string(),
  kind: z.string(),
  slot: z.string().nullable(),
  displayName: z.string(),
  sizeBytes: z.number().int(),
  contentType: z.string().nullable(),
  uploadStatus: z.string(),
  createdAt: z.string().datetime(),
  /** Voice notes: recorded length when the uploader sent it. */
  durationSeconds: z.number().nullable(),
  /** Design files: crown | die | base | html | construction | project | other (from the upload name). */
  part: z.string().nullable(),
  /** FDI teeth named in a design file's upload name (exocad naming). */
  teeth: z.array(z.number().int()),
});
export type BriefFile = z.infer<typeof BriefFileSchema>;

export const BriefRxAnswerSchema = z.object({
  key: z.string(),
  label: z.string(),
  /** Display text (option labels resolved, booleans as Yes / No). */
  value: z.string(),
});
export type BriefRxAnswer = z.infer<typeof BriefRxAnswerSchema>;

export const BriefDraftSchema = z.object({
  id: z.string(),
  number: z.number().int(),
  status: z.string(),
  submittedAt: z.string().datetime().nullable(),
  /** Designer's note for this version (shown to the doctor). */
  notes: z.string().nullable(),
  aiUsed: z.boolean(),
  files: z.array(BriefFileSchema),
});
export type BriefDraft = z.infer<typeof BriefDraftSchema>;

export const BriefChangeRequestSchema = z.object({
  id: z.string(),
  versionNumber: z.number().int(),
  categories: z.array(z.string()),
  comment: z.string(),
  createdAt: z.string().datetime(),
  dueAt: z.string().datetime().nullable(),
  resolvedAt: z.string().datetime().nullable(),
  /** Follow-up comments on this change request (text). */
  comments: z.array(
    z.object({ id: z.string(), body: z.string(), fromDoctor: z.boolean(), createdAt: z.string() }),
  ),
  voiceNotes: z.array(BriefFileSchema),
  /** Photos / files the doctor attached to this change request. */
  attachments: z.array(BriefFileSchema),
});
export type BriefChangeRequest = z.infer<typeof BriefChangeRequestSchema>;

export const DoctorApprovalStatusSchema = z.enum([
  /** No version has reached the doctor yet. */
  'NOT_SENT',
  /** A preview is with the doctor. */
  'AWAITING_DOCTOR',
  'CHANGES_REQUESTED',
  'APPROVED',
]);
export type DoctorApprovalStatus = z.infer<typeof DoctorApprovalStatusSchema>;

export const DesignerCaseBriefSchema = z.object({
  caseId: z.string(),
  reference: z.string(),
  status: z.string(),
  caseTypeCode: z.string(),
  caseTypeName: z.string(),
  teeth: z.array(z.number().int()),
  /** Doctor's free-text comment from intake (Case.intakeNote). */
  intakeNote: z.string().nullable(),
  rxAnswers: z.array(BriefRxAnswerSchema),
  assignment: z.object({
    assignedToMe: z.boolean(),
    assignedAt: z.string().datetime().nullable(),
    /** MANUAL | ROUND_ROBIN | SKILL_CAPACITY | CLAIM | NEXT_CASE … */
    how: z.string().nullable(),
    myActiveCases: z.number().int(),
    myMaxActiveCases: z.number().int(),
  }),
  sla: z.object({
    tierCode: z.string(),
    tierName: z.string(),
    tierMinutes: z.number().int(),
    dueAt: z.string().datetime().nullable(),
    risk: SlaRiskSchema,
    minutesRemaining: z.number().int().nullable(),
    paused: z.boolean(),
  }),
  doctorUploads: z.object({
    scans: z.array(BriefFileSchema),
    attachments: z.array(BriefFileSchema),
    voiceNotes: z.array(BriefFileSchema),
  }),
  drafts: z.array(BriefDraftSchema),
  approval: z.object({
    status: DoctorApprovalStatusSchema,
    versionNumber: z.number().int().nullable(),
    approvedAt: z.string().datetime().nullable(),
    /** Paid (or covered by credits) and released to the doctor. */
    paid: z.boolean(),
    releasedAt: z.string().datetime().nullable(),
  }),
  /** Final files = the approved version's files (empty until approval). */
  final: z.object({
    versionNumber: z.number().int().nullable(),
    stl: z.array(BriefFileSchema),
    html: BriefFileSchema.nullable(),
  }),
  changeRequests: z.array(BriefChangeRequestSchema),
});
export type DesignerCaseBrief = z.infer<typeof DesignerCaseBriefSchema>;
