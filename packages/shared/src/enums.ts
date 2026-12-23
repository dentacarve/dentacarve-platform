/**
 * Truly fixed vocabularies only. Anything an admin can add or rename (case
 * types, statuses, tiers, plans, roles, payment methods, reason codes) is a
 * DATA ROW, not an enum — see ./seed for the default definitions.
 */
import { z } from 'zod';

export const IDENTIFIER_TYPES = ['PHONE', 'EMAIL'] as const;
export const IdentifierTypeSchema = z.enum(IDENTIFIER_TYPES);
export type IdentifierType = z.infer<typeof IdentifierTypeSchema>;

export const OTP_PURPOSES = [
  'LOGIN',
  'ADD_IDENTIFIER',
  'CHANGE_IDENTIFIER',
  'STEP_UP',
  'MERGE',
] as const;
export const OtpPurposeSchema = z.enum(OTP_PURPOSES);
export type OtpPurpose = z.infer<typeof OtpPurposeSchema>;

/** Delivery channels for OTP (providers sit behind the OtpChannel interface). */
export const OTP_CHANNEL_TYPES = ['SMS', 'EMAIL'] as const;
export const OtpChannelTypeSchema = z.enum(OTP_CHANNEL_TYPES);
export type OtpChannelType = z.infer<typeof OtpChannelTypeSchema>;

/**
 * File kinds = what a stored object IS (slots per case type are configured
 * on the case type and reference these kinds).
 */
export const FILE_KINDS = [
  'SCAN_PREP',
  'SCAN_OPPOSING',
  'SCAN_BITE',
  'SCAN_ARCH',
  'SCANNER_EXPORT_ZIP',
  'CBCT_DICOM',
  'PHOTO',
  'XRAY',
  'ATTACHMENT',
  'OUTPUT_RESTORATION',
  'OUTPUT_MODEL',
  'OUTPUT_SIDECAR',
  'OUTPUT_PROJECT',
  'OUTPUT_GUIDE_PDF',
  'CASE_SUMMARY_PDF',
  'PREVIEW_GLB',
  /** Protected preview mesh (decimated / watermarked STL) generated server-side. */
  'PREVIEW_MESH',
  /** Phase 4: AI prep package — oriented, cleaned copy of an input scan for the designer (server-created). */
  'AI_PREP_SCAN',
  /** Doctor's (or designer's) recorded voice note — intake comment or chat message. */
  'VOICE_NOTE',
  /**
   * Review loop: standalone HTML 3D viewer of one design version (designer
   * upload, e.g. an exocad webview export, or server-generated from the
   * protected preview mesh). Downloadable while the draft awaits approval —
   * NOT a manufacturable file, so never locked like OUTPUT_*.
   */
  'DESIGN_HTML',
] as const;
export const FileKindSchema = z.enum(FILE_KINDS);
export type FileKind = z.infer<typeof FileKindSchema>;

/** Kinds a customer uploads as case inputs. */
export const INPUT_FILE_KINDS: readonly FileKind[] = [
  'SCAN_PREP',
  'SCAN_OPPOSING',
  'SCAN_BITE',
  'SCAN_ARCH',
  'SCANNER_EXPORT_ZIP',
  'CBCT_DICOM',
  'PHOTO',
  'XRAY',
  'ATTACHMENT',
  'VOICE_NOTE',
];
/** Kinds a designer uploads as the final (manufacturable) bundle — locked until paid (BR-01). */
export const OUTPUT_FILE_KINDS: readonly FileKind[] = [
  'OUTPUT_RESTORATION',
  'OUTPUT_MODEL',
  'OUTPUT_SIDECAR',
  'OUTPUT_PROJECT',
  'OUTPUT_GUIDE_PDF',
  'CASE_SUMMARY_PDF',
];
/** Review loop: designer-uploaded (or generated) HTML viewer per design version. */
export const DESIGN_HTML_FILE_KINDS: readonly FileKind[] = ['DESIGN_HTML'];
export const DESIGN_HTML_EXTENSIONS: readonly string[] = ['html', 'htm'];
/**
 * Review loop: what a doctor may attach to a change request (text + images +
 * voice notes). Uploaded while the draft awaits review; stored with
 * slot REVIEW_ATTACHMENT_SLOT so they never show up as case scans.
 */
export const REVIEW_ATTACHMENT_KINDS: readonly FileKind[] = ['PHOTO', 'ATTACHMENT', 'VOICE_NOTE'];
export const REVIEW_ATTACHMENT_SLOT = 'change-request';
/** Kinds only the server creates (protected previews). */
export const PREVIEW_FILE_KINDS: readonly FileKind[] = ['PREVIEW_GLB', 'PREVIEW_MESH'];
/** Phase 4: server-created designer working files (never shown to customers). */
export const PREP_FILE_KINDS: readonly FileKind[] = ['AI_PREP_SCAN'];
/** Phase 4: input kinds that get an automatic scan pre-check (meshes). */
export const ANALYZABLE_FILE_KINDS: readonly FileKind[] = [
  'SCAN_PREP',
  'SCAN_OPPOSING',
  'SCAN_BITE',
  'SCAN_ARCH',
  'SCANNER_EXPORT_ZIP',
];

/** Scopes for settings / flags, least -> most specific precedence is global < country < plan < organization < user. */
export const SCOPE_TYPES = ['GLOBAL', 'COUNTRY', 'PLAN', 'ORGANIZATION', 'ROLE', 'USER'] as const;
export const ScopeTypeSchema = z.enum(SCOPE_TYPES);
export type ScopeType = z.infer<typeof ScopeTypeSchema>;
export const SCOPE_PRECEDENCE: readonly ScopeType[] = [
  'USER',
  'ORGANIZATION',
  'PLAN',
  'ROLE',
  'COUNTRY',
  'GLOBAL',
];

/** SLA clock behaviour of a workflow status. */
export const SLA_BEHAVIOURS = [
  'NOT_STARTED',
  'RUNNING',
  'PAUSED',
  'STOPPED',
  'REVISION_RUNNING',
] as const;
export const SlaBehaviourSchema = z.enum(SLA_BEHAVIOURS);
export type SlaBehaviour = z.infer<typeof SlaBehaviourSchema>;

export const PRICE_BASES = ['PER_UNIT', 'PER_ARCH', 'PER_CASE'] as const;
export const PriceBasisSchema = z.enum(PRICE_BASES);
export type PriceBasis = z.infer<typeof PriceBasisSchema>;

export const PLATFORMS = ['ios', 'android', 'web'] as const;
export const PlatformSchema = z.enum(PLATFORMS);
export type Platform = z.infer<typeof PlatformSchema>;

export const LEDGER_ENTRY_TYPES = [
  'GRANT',
  'DEBIT',
  'REFUND',
  'EXPIRY',
  'ROLLOVER',
  'ADJUSTMENT',
] as const;
export const LedgerEntryTypeSchema = z.enum(LEDGER_ENTRY_TYPES);
export type LedgerEntryType = z.infer<typeof LedgerEntryTypeSchema>;
