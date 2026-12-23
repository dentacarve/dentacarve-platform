import {
  areConsecutive,
  checkSlotFile as checkSlotFileShared,
  checkVoiceNote as checkVoiceNoteShared,
  DEFAULT_INTAKE_LIMITS,
  fileExtension,
  formatMb,
  type InputSlot,
  type IntakeLimits,
  VOICE_NOTE_EXTENSIONS,
  validateTeeth as validateTeethShared,
  REFERENCE_LIST_SEEDS,
  type RxField,
  type RxForm,
  type RxIssue,
  validateRx,
} from '@dd/shared';
import { getLocale, t, tDynamic } from '../../i18n/core';

const english = () => getLocale() === 'en';

// ── Upload-first flow (founder, 2026-12): Upload → Details → Review ──
export type OrderStep = 'upload' | 'details' | 'review';
export const ORDER_STEPS: readonly OrderStep[] = ['upload', 'details', 'review'];

export interface IntakeUpload {
  slot: string;
  status: 'uploading' | 'done' | 'error';
  progress: number;
}

/** Why the upload step can't continue yet (null = ready). At least one scan, nothing in flight. */
export function uploadStepIssue(
  uploads: readonly IntakeUpload[],
  voiceUploading = false,
): string | null {
  if (uploads.some((u) => u.status === 'uploading') || voiceUploading)
    return t('order.upload.waitUploads');
  if (!uploads.some((u) => u.slot === 'scan' && u.status === 'done'))
    return t('order.upload.addScan');
  return null;
}

/** "42%" for a 0..1 fraction (never shows 100% before the server confirms). */
export function progressLabel(fraction: number, done = false): string {
  if (done) return '100%';
  return `${Math.min(99, Math.max(0, Math.floor(fraction * 100)))}%`;
}

/** m:ss for a voice-note length. */
export function clipDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Details page issues in display order: case type, teeth, then the Rx form. */
export function detailsIssue(input: {
  caseType: {
    minUnits: number | null;
    maxUnits: number | null;
    requiresConsecutiveTeeth: boolean;
  } | null;
  teeth: number[];
  rxIssueCount: number;
}): string | null {
  if (!input.caseType) return t('order.details.chooseType');
  if (input.caseType.minUnits != null) {
    const issue = validateTeeth(input.caseType, input.teeth);
    if (issue) return issue;
  }
  if (input.rxIssueCount) return t('order.details.completeRx');
  return null;
}

/**
 * Validation for the teeth step (pure — unit tested). Rules live in @dd/shared
 * (shared with web); this rebuilds the message in the active language.
 */
export function validateTeeth(
  ct: Parameters<typeof validateTeethShared>[0],
  teeth: number[],
): string | null {
  const issue = validateTeethShared(ct, teeth);
  if (!issue || english() || ct.minUnits == null) return issue;
  if (teeth.length < ct.minUnits)
    return ct.minUnits === 1
      ? t('order.details.teethMinOne')
      : t('order.details.teethMin', { count: ct.minUnits });
  if (ct.maxUnits != null && teeth.length > ct.maxUnits)
    return t('order.details.teethMax', { count: ct.maxUnits });
  if (ct.requiresConsecutiveTeeth && !areConsecutive(teeth))
    return t('order.details.teethAdjacent');
  return issue;
}

// ── Intake file checks (same rules as @dd/shared, localized wording) ──

/** Universal intake slot label in the active language (server labels are English). */
export function slotLabel(slot: Pick<InputSlot, 'code' | 'label'>): string {
  if (english()) return slot.label;
  return tDynamic(`order.slots.${slot.code}`) ?? slot.label;
}

/** checkSlotFile from @dd/shared with the message in the active language. */
export function checkSlotFile(
  slot: Pick<InputSlot, 'code' | 'label' | 'extensions' | 'maxFiles' | 'maxBytes'>,
  name: string,
  sizeBytes: number,
  already = 0,
): string | null {
  const issue = checkSlotFileShared(slot, name, sizeBytes, already);
  if (!issue || english()) return issue;
  const label = slotLabel(slot);
  if (slot.extensions.length && !slot.extensions.includes(fileExtension(name)))
    return t('order.fileCheck.wrongType', {
      name,
      slot: label,
      types: slot.extensions.map((e) => e.toUpperCase()).join(', '),
    });
  if (slot.maxBytes && sizeBytes > slot.maxBytes)
    return t('order.fileCheck.tooBig', {
      name,
      size: formatMb(sizeBytes),
      slot: label,
      max: formatMb(slot.maxBytes),
    });
  return t('order.fileCheck.tooMany', { slot: label, count: slot.maxFiles });
}

/** checkVoiceNote from @dd/shared with the message in the active language. */
export function checkVoiceNote(
  name: string,
  sizeBytes: number,
  limits: Pick<IntakeLimits, 'voiceMaxMb'> = DEFAULT_INTAKE_LIMITS,
): string | null {
  const issue = checkVoiceNoteShared(name, sizeBytes, limits);
  if (!issue || english()) return issue;
  if (!(VOICE_NOTE_EXTENSIONS as readonly string[]).includes(fileExtension(name)))
    return t('order.fileCheck.voiceType', {
      types: VOICE_NOTE_EXTENSIONS.map((e) => e.toUpperCase()).join(', '),
    });
  return t('order.fileCheck.voiceSize', { max: formatMb(limits.voiceMaxMb * 1024 * 1024) });
}

/** Due time preview for a tier starting now (24×7 tiers; staffed-hours tiers are approximate). */
export function dueAt(durationMinutes: number, from: Date = new Date()): Date {
  return new Date(from.getTime() + durationMinutes * 60_000);
}

export const SHADES = ['A1', 'A2', 'A3', 'A3.5', 'B1', 'B2', 'C1', 'D2', 'BL2'] as const;

// ── Rx (prescription) form ───────────────────────────────────────────
// The order form is DATA: each case type carries an admin-edited Rx form
// (FR-048). The app renders whatever fields it has, so a field the admin marks
// required (e.g. manufacturing method) is asked for here instead of failing at
// submit. These helpers are pure so they can be unit tested.

export type RxOption = { value: string; label: string };
export type RxValue = Record<string, unknown>;

/** Used only when a case type has no published Rx form (older API / mock mode). */
export const FALLBACK_RX_FORM: RxForm = {
  version: 1,
  fields: [
    { key: 'shade', label: 'Shade (VITA classical)', type: 'shade', required: false },
    {
      key: 'material',
      label: 'Material',
      type: 'select',
      required: false,
      optionsList: 'MATERIAL',
    },
    { key: 'notes', label: 'Notes for the designer', type: 'textarea', required: false },
  ],
};

/** FALLBACK_RX_FORM with its labels in the active language. */
export function fallbackRxForm(): RxForm {
  if (english()) return FALLBACK_RX_FORM;
  const label: Record<string, string> = {
    shade: t('order.rx.fallbackShade'),
    material: t('order.rx.fallbackMaterial'),
    notes: t('order.rx.fallbackNotes'),
  };
  return {
    ...FALLBACK_RX_FORM,
    fields: FALLBACK_RX_FORM.fields.map((f) => ({ ...f, label: label[f.key] ?? f.label })),
  };
}

/** Starting answers: the form's own defaults, plus the app's usual A2 / zirconia picks when offered. */
export function initialRx(form: RxForm, options: Record<string, RxOption[]> = {}): RxValue {
  const rx: RxValue = {};
  for (const f of form.fields) {
    if (f.default !== undefined) rx[f.key] = f.default;
    else if (f.type === 'shade') rx[f.key] = 'A2';
    else if (f.key === 'material' && optionsFor(f, options).some((o) => o.value === 'ZIRCONIA'))
      rx[f.key] = 'ZIRCONIA';
  }
  return rx;
}

/** Fields shown for the current answers (honours showWhen). */
export function visibleRxFields(form: RxForm, rx: RxValue): RxField[] {
  return form.fields.filter((f) => !f.showWhen || rx[f.showWhen.field] === f.showWhen.equals);
}

/** Choices for a select/multiselect/shade field: inline options, else its reference list (seed fallback). */
export function optionsFor(f: RxField, lists: Record<string, RxOption[]> = {}): RxOption[] {
  if (f.options?.length) return f.options;
  if (f.optionsList) {
    const live = lists[f.optionsList];
    if (live?.length) return live;
    return (REFERENCE_LIST_SEEDS[f.optionsList] ?? []).map((d) => ({
      value: d.code,
      label: d.label,
    }));
  }
  if (f.type === 'shade') return SHADES.map((s) => ({ value: s, label: s }));
  return [];
}

/** Same rules the API applies at submit, so the user sees them on the form instead. */
export function rxIssues(
  form: RxForm,
  rx: RxValue,
  lists: Record<string, RxOption[]> = {},
): RxIssue[] {
  const allowed: Record<string, string[]> = {};
  for (const f of form.fields)
    if (f.optionsList) allowed[f.optionsList] = optionsFor(f, lists).map((o) => o.value);
  return validateRx(form, rx, allowed).map((i) => localizeRxIssue(form, i));
}

/** validateRx messages are "<label> <rule>" in English; rebuild them in the active language. */
const RX_RULES: [RegExp, string][] = [
  [/ is required$/, 'order.rx.required'],
  [/ must be a number$/, 'order.rx.number'],
  [/ must be between (.+) and (.+)$/, 'order.rx.range'],
  [/ must be yes\/no$/, 'order.rx.yesNo'],
  [/ must be a list$/, 'order.rx.list'],
  [/ has an unknown option$/, 'order.rx.unknownOption'],
  [/ must be text \(max 4000 chars\)$/, 'order.rx.textMax'],
  [/ must be text$/, 'order.rx.text'],
];

function localizeRxIssue(form: RxForm, issue: RxIssue): RxIssue {
  if (english()) return issue;
  const f = form.fields.find((x) => x.key === issue.field);
  if (!f || !issue.message.startsWith(f.label)) return issue;
  const rest = issue.message.slice(f.label.length);
  for (const [re, key] of RX_RULES) {
    const m = re.exec(rest);
    if (m) {
      const message = tDynamic(key, { label: f.label, min: m[1], max: m[2] });
      return message ? { ...issue, message } : issue;
    }
  }
  return issue;
}

/** Human label for one answer, for the review screen. */
export function rxAnswerLabel(
  f: RxField,
  v: unknown,
  lists: Record<string, RxOption[]> = {},
): string {
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return '';
  const opts = optionsFor(f, lists);
  const one = (x: unknown) => opts.find((o) => o.value === x)?.label ?? String(x);
  if (Array.isArray(v)) return v.map(one).join(', ');
  if (typeof v === 'boolean') return v ? t('order.rx.yes') : t('order.rx.no');
  if (typeof v === 'number') return f.unit ? `${v} ${f.unit}` : String(v);
  return one(v);
}
