import { z } from 'zod';
import { FileKindSchema, PriceBasisSchema } from '../enums';

export const InputSlotSchema = z.object({
  code: z.string(),
  label: z.string(),
  kinds: z.array(FileKindSchema).min(1),
  required: z.boolean(),
  /** Allowed file extensions (lower case, no dot). */
  extensions: z.array(z.string()).default([]),
  maxFiles: z.number().int().positive().default(1),
  /** Per-file size cap for this slot in bytes (server + client enforced); unset = global files.rules. */
  maxBytes: z.number().int().positive().optional(),
});
export type InputSlot = z.infer<typeof InputSlotSchema>;

/** One Rx form field, defined as DATA (FR-048). */
export const RxFieldSchema = z.object({
  key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,48}$/),
  label: z.string(),
  type: z.enum(['text', 'textarea', 'select', 'multiselect', 'number', 'boolean', 'shade']),
  required: z.boolean().default(false),
  options: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
  /** Options come from a reference list (e.g. MATERIAL) instead of `options`. */
  optionsList: z.string().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  unit: z.string().optional(),
  help: z.string().optional(),
  default: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]).optional(),
  /** Show only when another field has this value. */
  showWhen: z.object({ field: z.string(), equals: z.union([z.string(), z.boolean()]) }).optional(),
});
export type RxField = z.infer<typeof RxFieldSchema>;

export const RxFormSchema = z.object({
  version: z.number().int().positive(),
  fields: z.array(RxFieldSchema),
});
export type RxForm = z.infer<typeof RxFormSchema>;

export interface RxIssue {
  field: string;
  message: string;
}

/** Validate an Rx answer object against its form (FR-056). Used by the API at submit and by apps for inline errors. */
export function validateRx(
  form: RxForm,
  rx: Record<string, unknown>,
  listOptions: Record<string, string[]> = {},
): RxIssue[] {
  const issues: RxIssue[] = [];
  for (const f of form.fields) {
    if (f.showWhen && rx[f.showWhen.field] !== f.showWhen.equals) continue;
    const v = rx[f.key];
    const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
    if (empty) {
      if (f.required) issues.push({ field: f.key, message: `${f.label} is required` });
      continue;
    }
    const allowed =
      f.options?.map((o) => o.value) ?? (f.optionsList ? listOptions[f.optionsList] : undefined);
    switch (f.type) {
      case 'number':
        if (typeof v !== 'number' || Number.isNaN(v))
          issues.push({ field: f.key, message: `${f.label} must be a number` });
        else if ((f.min !== undefined && v < f.min) || (f.max !== undefined && v > f.max))
          issues.push({
            field: f.key,
            message: `${f.label} must be between ${f.min} and ${f.max}`,
          });
        break;
      case 'boolean':
        if (typeof v !== 'boolean')
          issues.push({ field: f.key, message: `${f.label} must be yes/no` });
        break;
      case 'multiselect':
        if (!Array.isArray(v) || v.some((x) => typeof x !== 'string'))
          issues.push({ field: f.key, message: `${f.label} must be a list` });
        else if (allowed && v.some((x) => !allowed.includes(x as string)))
          issues.push({ field: f.key, message: `${f.label} has an unknown option` });
        break;
      case 'select':
      case 'shade':
        if (typeof v !== 'string')
          issues.push({ field: f.key, message: `${f.label} must be text` });
        else if (allowed && !allowed.includes(v))
          issues.push({ field: f.key, message: `${f.label} has an unknown option` });
        break;
      default:
        if (typeof v !== 'string' || v.length > 4000)
          issues.push({ field: f.key, message: `${f.label} must be text (max 4000 chars)` });
    }
  }
  return issues;
}

export const CaseTypeDtoSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  category: z.string(),
  basis: PriceBasisSchema,
  creditWeightCenti: z.number().int(),
  eligibleTierCodes: z.array(z.string()),
  inputs: z.array(InputSlotSchema),
  /** Minimum / maximum teeth (units) selectable; null = no tooth chart (e.g. aligner). */
  minUnits: z.number().int().nullable(),
  maxUnits: z.number().int().nullable(),
  requiresConsecutiveTeeth: z.boolean(),
  rxFormVersionId: z.string().nullable(),
  /** The published Rx form for new cases (fields, required flags, options). */
  rxForm: RxFormSchema.nullable(),
  icon: z.string().nullable(),
  sortOrder: z.number().int(),
});
export type CaseTypeDto = z.infer<typeof CaseTypeDtoSchema>;

export const TierDtoSchema = z.object({
  id: z.string(),
  code: z.string(),
  name: z.string(),
  durationMinutes: z.number().int(),
  calendar: z.enum(['24x7', 'BUSINESS_HOURS', 'STAFFED_HOURS']),
  available: z.boolean(),
  nextAvailableAt: z.string().datetime().nullable(),
  /** Display range for the promise, e.g. 120 for "2–3 h". */
  minDurationMinutes: z.number().int().nullable().optional(),
  /** Upper bound of the promise (= durationMinutes, the SLA). */
  maxDurationMinutes: z.number().int().optional(),
});
export type TierDto = z.infer<typeof TierDtoSchema>;
