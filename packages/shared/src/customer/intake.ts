/**
 * Upload-first intake (founder, 2026-12): the doctor's files reach the server
 * before anything else. A new case starts as a DRAFT with the hidden
 * UNSPECIFIED case type and two universal slots (scan + other), plus an
 * optional comment (Case.intakeNote) and voice note (CaseFile kind
 * VOICE_NOTE). Case type, teeth, Rx and turnaround follow on one details page.
 * Shared by apps/api (enforcement), apps/mobile and apps/web (same messages).
 */
import { z } from 'zod';
import type { FileKind } from '../enums';
import type { InputSlot } from '../schemas/catalog';
import { fileExtension } from './files';

/** Hidden, disabled case type that intake drafts carry until the doctor picks one. */
export const UNSPECIFIED_CASE_TYPE = 'UNSPECIFIED';

const MB = 1024 * 1024;

const ext = z.string().regex(/^[a-z0-9]{1,8}$/, 'Lower-case extension without the dot, e.g. stl');

/**
 * Admin-configurable intake limits (settings key 'files.intake'). The numbers
 * below are the defaults; the server reads the setting and the apps fetch it
 * from GET /v1/files/intake-limits (falling back to these offline / in demo).
 */
export const IntakeLimitsSchema = z.object({
  scanMaxMb: z
    .number()
    .int()
    .min(1)
    .max(2048)
    .describe('Largest scan file (MB). Also capped by files.rules.maxFileBytes.'),
  scanMaxFiles: z.number().int().min(1).max(50).describe('Scan files per case.'),
  scanExtensions: z
    .array(ext)
    .min(1)
    .max(20)
    .describe('Scan file types (also allowed in files.allowedExtensions.input).'),
  otherMaxMb: z
    .number()
    .int()
    .min(1)
    .max(500)
    .describe('Largest photo / X-ray / PDF attachment (MB).'),
  otherMaxFiles: z.number().int().min(1).max(50).describe('Other attachments per case.'),
  otherExtensions: z.array(ext).min(1).max(20).describe('Attachment file types.'),
  voiceMaxMb: z.number().int().min(1).max(100).describe('Largest voice note (MB).'),
  voiceMaxSeconds: z
    .number()
    .int()
    .min(10)
    .max(600)
    .describe('Longest voice note the apps record (seconds).'),
});
export type IntakeLimits = z.infer<typeof IntakeLimitsSchema>;

/** Founder defaults: scan 150 MB × 5, other 50 MB × 10, voice 20 MB / 120 s. */
export const DEFAULT_INTAKE_LIMITS: IntakeLimits = {
  scanMaxMb: 150,
  scanMaxFiles: 5,
  scanExtensions: ['stl', 'ply', 'obj', 'zip'],
  otherMaxMb: 50,
  otherMaxFiles: 10,
  otherExtensions: ['pdf', 'jpg', 'jpeg', 'png'],
  voiceMaxMb: 20,
  voiceMaxSeconds: 120,
};

/**
 * Limits actually enforced: no slot may exceed the global per-file cap
 * (files.rules.maxFileBytes), so a scan limit above it is clamped down to it.
 */
export function effectiveIntakeLimits(
  limits: IntakeLimits,
  maxFileBytes = Number.POSITIVE_INFINITY,
): IntakeLimits {
  const capMb = Math.max(1, Math.floor(maxFileBytes / MB));
  return {
    ...limits,
    scanMaxMb: Math.min(limits.scanMaxMb, capMb),
    otherMaxMb: Math.min(limits.otherMaxMb, capMb),
    voiceMaxMb: Math.min(limits.voiceMaxMb, capMb),
  };
}

/** The two universal intake slots for a given set of limits. */
export function intakeSlots(limits: IntakeLimits = DEFAULT_INTAKE_LIMITS): {
  scan: InputSlot;
  other: InputSlot;
} {
  return {
    // Scanner exports: meshes or a ZIP of the scanner's export.
    scan: {
      code: 'scan',
      label: 'Scan file',
      kinds: ['SCAN_ARCH', 'SCANNER_EXPORT_ZIP', 'SCAN_PREP', 'SCAN_OPPOSING', 'SCAN_BITE'],
      required: true,
      extensions: [...limits.scanExtensions],
      maxFiles: limits.scanMaxFiles,
      maxBytes: limits.scanMaxMb * MB,
    },
    // Photos, X-ray images, PDFs (lab slips, referral letters).
    other: {
      code: 'other',
      label: 'Other attachments',
      kinds: ['ATTACHMENT', 'PHOTO', 'XRAY'],
      required: false,
      extensions: [...limits.otherExtensions],
      maxFiles: limits.otherMaxFiles,
      maxBytes: limits.otherMaxMb * MB,
    },
  };
}

/** Default scan slot (150 MB, 5 files); live values come from the 'files.intake' setting. */
export const INTAKE_SCAN_SLOT: InputSlot = intakeSlots().scan;

/** Default other-attachments slot (50 MB, 10 files). */
export const INTAKE_OTHER_SLOT: InputSlot = intakeSlots().other;

/** Accepted by every case type (in addition to the case type's own slots). */
export const INTAKE_SLOTS: readonly InputSlot[] = [INTAKE_SCAN_SLOT, INTAKE_OTHER_SLOT];

/** Voice notes: m4a/aac (iOS/Android recorder), webm/ogg (browser MediaRecorder), mp3/wav (attached). */
export const VOICE_NOTE_EXTENSIONS = ['m4a', 'aac', 'mp4', 'webm', 'ogg', 'mp3', 'wav'] as const;
export const VOICE_NOTE_MAX_BYTES = DEFAULT_INTAKE_LIMITS.voiceMaxMb * MB;
export const VOICE_NOTE_MAX_SECONDS = DEFAULT_INTAKE_LIMITS.voiceMaxSeconds;
export const INTAKE_NOTE_MAX = 4000;

/**
 * Universal intake slots first, then the case type's own. The codes 'scan' and
 * 'other' are reserved for the universal slots: their limits always come from
 * the 'files.intake' setting (a case type's stored copy, e.g. UNSPECIFIED's, is
 * replaced), so an admin change applies to every case type at once.
 */
export function slotsFor(
  caseTypeInputs: readonly InputSlot[],
  limits: IntakeLimits = DEFAULT_INTAKE_LIMITS,
): InputSlot[] {
  const { scan, other } = intakeSlots(limits);
  return [scan, other, ...caseTypeInputs.filter((s) => s.code !== 'scan' && s.code !== 'other')];
}

export function formatMb(bytes: number): string {
  return `${Math.round(bytes / MB)} MB`;
}

/** Stored kind for a file dropped in an intake slot. */
export function intakeKindFor(slotCode: string, name: string): FileKind {
  const ext = fileExtension(name);
  if (slotCode === 'scan') return ext === 'zip' ? 'SCANNER_EXPORT_ZIP' : 'SCAN_ARCH';
  if (slotCode === 'voice') return 'VOICE_NOTE';
  return ext === 'pdf' ? 'ATTACHMENT' : 'PHOTO';
}

/** Content type for upload (covers the intake extensions, including audio). */
export function intakeContentType(name: string): string {
  switch (fileExtension(name)) {
    case 'stl':
      return 'model/stl';
    case 'ply':
      return 'application/ply';
    case 'obj':
      return 'model/obj';
    case 'zip':
      return 'application/zip';
    case 'pdf':
      return 'application/pdf';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'm4a':
    case 'mp4':
      return 'audio/mp4';
    case 'aac':
      return 'audio/aac';
    case 'webm':
      return 'audio/webm';
    case 'ogg':
      return 'audio/ogg';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    default:
      return 'application/octet-stream';
  }
}

/**
 * Why a file can't go into a slot (null = fine). Same wording on server and clients.
 * `already` = files currently in the slot (uploading or done).
 */
export function checkSlotFile(
  slot: Pick<InputSlot, 'label' | 'extensions' | 'maxFiles' | 'maxBytes'>,
  name: string,
  sizeBytes: number,
  already = 0,
): string | null {
  const ext = fileExtension(name);
  if (slot.extensions.length && !slot.extensions.includes(ext))
    return `${name}: ${slot.label} accepts ${slot.extensions.map((e) => e.toUpperCase()).join(', ')} files only`;
  if (slot.maxBytes && sizeBytes > slot.maxBytes)
    return `${name} is ${formatMb(sizeBytes)} — ${slot.label} files can be at most ${formatMb(slot.maxBytes)}`;
  if (already >= slot.maxFiles)
    return `${slot.label} takes at most ${slot.maxFiles} file${slot.maxFiles === 1 ? '' : 's'} — remove one first`;
  return null;
}

export function checkVoiceNote(
  name: string,
  sizeBytes: number,
  limits: Pick<IntakeLimits, 'voiceMaxMb'> = DEFAULT_INTAKE_LIMITS,
): string | null {
  if (!(VOICE_NOTE_EXTENSIONS as readonly string[]).includes(fileExtension(name)))
    return `Voice notes must be ${VOICE_NOTE_EXTENSIONS.map((e) => e.toUpperCase()).join(', ')} audio`;
  const max = limits.voiceMaxMb * MB;
  if (sizeBytes > max) return `Voice notes can be at most ${formatMb(max)}`;
  return null;
}

const SCAN_LIKE: readonly FileKind[] = [
  'SCAN_PREP',
  'SCAN_OPPOSING',
  'SCAN_BITE',
  'SCAN_ARCH',
  'SCANNER_EXPORT_ZIP',
  'CBCT_DICOM',
];
const OTHER_LIKE: readonly FileKind[] = ['PHOTO', 'ATTACHMENT', 'XRAY'];

/**
 * Required slots still empty. A file in a universal slot satisfies the case
 * type's own slots of the same family: any 'scan' upload covers prep /
 * opposing / bite / arch / CBCT (the designer sorts the export), any 'other'
 * upload covers photo / attachment slots.
 */
export function missingSlots(
  slots: readonly Pick<InputSlot, 'code' | 'kinds' | 'required'>[],
  files: readonly { slot: string | null; kind: string }[],
): string[] {
  const hasScan = files.some((f) => f.slot === 'scan');
  const hasOther = files.some((f) => f.slot === 'other');
  return slots
    .filter((s) => s.required)
    .filter(
      (s) =>
        !files.some(
          (f) => f.slot === s.code || (!f.slot && s.kinds.includes(f.kind as FileKind)),
        ) &&
        !(hasScan && s.kinds.some((k) => SCAN_LIKE.includes(k))) &&
        !(hasOther && s.kinds.some((k) => OTHER_LIKE.includes(k))),
    )
    .map((s) => s.code);
}
