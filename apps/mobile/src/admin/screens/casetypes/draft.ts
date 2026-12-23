import type { AdminCaseTypeDto, RxForm, UpsertCaseTypeRequest } from '@dd/shared';
import type { TranslationField } from '../config/translations';

export type CaseTypeDraft = Required<
  Pick<
    UpsertCaseTypeRequest,
    'name' | 'category' | 'basis' | 'creditWeightCenti' | 'eligibleTierCodes' | 'inputs'
  >
> &
  Omit<UpsertCaseTypeRequest, 'rxForm'> & { rxForm: RxForm };

export const blankCaseType = (): CaseTypeDraft => ({
  code: '',
  name: '',
  category: 'FIXED',
  basis: 'PER_UNIT',
  enabled: true,
  creditWeightCenti: 100,
  eligibleTierCodes: ['STANDARD'],
  inputs: [
    {
      code: 'PREP',
      label: 'Prepared arch',
      kinds: ['SCAN_PREP'],
      required: true,
      extensions: ['stl'],
      maxFiles: 1,
    },
  ],
  minUnits: 1,
  maxUnits: null,
  requiresConsecutiveTeeth: false,
  skill: null,
  qcChecklist: [],
  icon: null,
  sortOrder: 0,
  rxForm: { version: 1, fields: [] },
});

export const caseTypeDraft = (c: AdminCaseTypeDto): CaseTypeDraft => ({
  code: c.code,
  name: c.name,
  category: c.category as CaseTypeDraft['category'],
  basis: c.basis,
  enabled: c.enabled,
  creditWeightCenti: c.creditWeightCenti,
  eligibleTierCodes: c.eligibleTierCodes,
  inputs: c.inputs,
  minUnits: c.minUnits,
  maxUnits: c.maxUnits,
  requiresConsecutiveTeeth: c.requiresConsecutiveTeeth,
  skill: c.skill,
  qcChecklist: c.qcChecklist,
  icon: c.icon,
  sortOrder: c.sortOrder,
  rxForm: { version: c.rxForm?.version ?? 1, fields: c.rxForm?.schema?.fields ?? [] },
  translations: c.translations ?? {},
  rxFormTranslations: c.rxForm?.translations ?? {},
});

/** Translatable Rx text. The API reads these exact keys. */
export function rxTranslationFields(form: RxForm): TranslationField[] {
  return form.fields.flatMap((f) => [
    { key: `${f.key}.label`, label: `${f.key} · label`, english: f.label },
    ...(f.help ? [{ key: `${f.key}.help`, label: `${f.key} · help`, english: f.help }] : []),
    ...(f.options ?? []).map((o) => ({
      key: `${f.key}.options.${o.value}`,
      label: `${f.key} · option ${o.value}`,
      english: o.label,
    })),
  ]);
}
