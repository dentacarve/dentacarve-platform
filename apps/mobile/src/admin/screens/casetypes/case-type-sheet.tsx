import { useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { type AdminCaseTypeDto, FILE_KINDS, UpsertCaseTypeRequestSchema } from '@dd/shared';
import { Button, TextField } from '../../../components/ui';
import { spacing } from '../../../theme';
import { titleCase } from '../../format';
import {
  errorMessage,
  MultiSelect,
  Note,
  Pills,
  SelectField,
  SwitchRow,
  Two,
  useAction,
} from '../../kit';
import { adminApi } from '../../session';
import { EditSheet, FieldHint, Fold, NumField, ParsedField, withDetails } from '../config/shared';
import { TranslationsEditor } from '../config/translations';
import { TIERS_KEY } from '../tiers/tier-sheet';
import { blankCaseType, type CaseTypeDraft, caseTypeDraft, rxTranslationFields } from './draft';
import { RxBuilder } from './rx-builder';

export const CASE_TYPES_KEY = ['admin', 'case-types'];

type Tab = 'basics' | 'files' | 'rx' | 'qc' | 'i18n';
type FileKind = (typeof FILE_KINDS)[number];

const options = <V extends string>(codes: readonly V[]) =>
  codes.map((c) => ({ value: c, label: titleCase(c) }));
const CATEGORIES = options([
  'FIXED',
  'IMPLANT',
  'REMOVABLE',
  'ORTHO',
  'SURGICAL',
  'AESTHETIC',
] as const);
const BASES = options(['PER_UNIT', 'PER_ARCH', 'PER_CASE'] as const);
const KINDS = options(
  FILE_KINDS.filter((k) => !k.startsWith('OUTPUT') && !k.startsWith('PREVIEW')),
);

/** Create or edit one case type (`source` null = new). */
export function CaseTypeSheet({
  source,
  readOnly,
  onClose,
}: {
  source: AdminCaseTypeDto | null;
  readOnly: boolean;
  onClose: () => void;
}) {
  const { run } = useAction();
  const tiers = useQuery({ queryKey: TIERS_KEY, queryFn: () => adminApi().admin.tiers() });
  const [initial] = useState<CaseTypeDraft>(() =>
    source ? caseTypeDraft(source) : blankCaseType(),
  );
  const [d, setD] = useState(initial);
  const [tab, setTab] = useState<Tab>('basics');
  const [openSlot, setOpenSlot] = useState<number | null>(null);
  const [openCheck, setOpenCheck] = useState<number | null>(null);
  const patch = (p: Partial<CaseTypeDraft>) => setD((x) => ({ ...x, ...p }));

  const known = tiers.data?.map((t) => t.code) ?? [];
  const tierCodes = [...new Set([...known, ...d.eligibleTierCodes])];
  const qc = d.qcChecklist ?? [];
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);

  const save = (reason: string) =>
    run(
      'save',
      () =>
        withDetails(() => {
          const { rxForm, ...rest } = UpsertCaseTypeRequestSchema.parse(d);
          // Any rxForm in the request publishes a new form version, so send it only when it changed.
          const rxChanged = !source || JSON.stringify(d.rxForm) !== JSON.stringify(initial.rxForm);
          const body = { ...rest, ...(rxChanged ? { rxForm } : {}), reason };
          return source
            ? adminApi().admin.updateCaseType(source.code, body)
            : adminApi().admin.createCaseType(body);
        }),
      { success: 'Case type saved', invalidate: [CASE_TYPES_KEY], rethrow: true },
    );

  return (
    <EditSheet
      title={source ? `${readOnly ? '' : 'Edit '}${source.name}` : 'New case type'}
      description="Changes apply to new orders. Existing cases keep the Rx form version they were created with."
      dirty={dirty}
      readOnly={readOnly}
      check={() => {
        const r = UpsertCaseTypeRequestSchema.safeParse(d);
        const found = r.success
          ? []
          : r.error.issues.map((i) => `${i.path.join('.') || 'form'}: ${i.message}`);
        if (!source && !d.code) found.unshift('code: Required');
        return found;
      }}
      confirmTitle={`Save ${d.name || 'case type'}`}
      confirmDescription="A changed Rx form is published as a new version. Pricing for this case type is managed under Pricing."
      confirmLabel="Save case type"
      onSave={save}
      onClose={onClose}
    >
      <Pills<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'basics', label: 'Basics' },
          { value: 'files', label: 'Required files' },
          { value: 'rx', label: `Rx form (${d.rxForm.fields.length})` },
          { value: 'qc', label: 'QC checklist' },
          { value: 'i18n', label: 'Translations' },
        ]}
      />
      {tab === 'basics' ? (
        <View pointerEvents={readOnly ? 'none' : 'auto'} style={{ gap: spacing[3] }}>
          <TextField
            label="Name"
            value={d.name}
            maxLength={120}
            onChangeText={(name) => patch({ name })}
          />
          <TextField
            label="Code"
            value={d.code ?? ''}
            editable={!source}
            autoCapitalize="characters"
            autoCorrect={false}
            onChangeText={(t) => patch({ code: t.toUpperCase().replace(/[^A-Z0-9_]/g, '') })}
          />
          <FieldHint>{source ? 'Codes cannot change.' : 'UPPER_SNAKE'}</FieldHint>
          <SelectField
            label="Category"
            value={d.category}
            options={CATEGORIES}
            onChange={(category) => patch({ category })}
          />
          <SelectField
            label="Price basis"
            value={d.basis}
            options={BASES}
            onChange={(basis) => patch({ basis })}
          />
          <NumField
            label="Credit weight"
            hint="Plan credits used per unit (1.00 = one crown)."
            scale={100}
            min={0}
            value={d.creditWeightCenti}
            onChange={(v) => patch({ creditWeightCenti: v ?? NaN })}
          />
          <TextField
            label="Designer skill"
            placeholder="CROWN_BRIDGE"
            value={d.skill ?? ''}
            maxLength={40}
            autoCapitalize="characters"
            autoCorrect={false}
            onChangeText={(t) => patch({ skill: t.toUpperCase() || null })}
          />
          <Two>
            <NumField
              label="Min units"
              min={1}
              value={d.minUnits}
              onChange={(minUnits) => patch({ minUnits })}
            />
            <NumField
              label="Max units"
              min={1}
              value={d.maxUnits}
              onChange={(maxUnits) => patch({ maxUnits })}
            />
          </Two>
          <MultiSelect
            label="Allowed tiers"
            values={d.eligibleTierCodes}
            options={options(tierCodes)}
            onChange={(eligibleTierCodes) => patch({ eligibleTierCodes })}
          />
          {tiers.isError ? (
            <Note tone="danger">{`Could not load the tiers. ${errorMessage(tiers.error)}`}</Note>
          ) : null}
          <SwitchRow
            label="Teeth must be next to each other (bridges)"
            value={!!d.requiresConsecutiveTeeth}
            onChange={(requiresConsecutiveTeeth) => patch({ requiresConsecutiveTeeth })}
          />
          <SwitchRow
            label="Enabled"
            value={d.enabled !== false}
            onChange={(enabled) => patch({ enabled })}
          />
        </View>
      ) : null}

      {tab === 'files' ? (
        <>
          {d.inputs.map((s, i) => {
            const set = (p: Partial<typeof s>) =>
              patch({ inputs: d.inputs.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            return (
              <Fold
                key={i}
                title={s.label || s.code || 'File'}
                subtitle={`${s.kinds.map(titleCase).join(', ')} · ${s.required ? 'required' : 'optional'}`}
                open={openSlot === i}
                onToggle={() => setOpenSlot(openSlot === i ? null : i)}
              >
                <View pointerEvents={readOnly ? 'none' : 'auto'} style={{ gap: spacing[3] }}>
                  <TextField
                    label="Label"
                    value={s.label}
                    onChangeText={(label) => set({ label })}
                  />
                  <TextField
                    label="Code"
                    value={s.code}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    onChangeText={(t) => set({ code: t.toUpperCase() })}
                  />
                  <SelectField<FileKind>
                    label="File kind"
                    value={s.kinds[0] ?? ''}
                    options={KINDS}
                    onChange={(k) => set({ kinds: [k] })}
                  />
                  {s.kinds.length > 1 ? (
                    <FieldHint>
                      {`Accepts ${s.kinds.map(titleCase).join(', ')}. Choosing a kind here keeps only that one.`}
                    </FieldHint>
                  ) : null}
                  <ParsedField<string[]>
                    label="Extensions"
                    hint="Comma separated, e.g. stl, ply"
                    value={s.extensions ?? []}
                    format={(v) => v.join(', ')}
                    parse={(t) =>
                      t
                        .split(',')
                        .map((x) => x.trim().toLowerCase().replace(/^\./, ''))
                        .filter(Boolean)
                    }
                    onChange={(extensions) => set({ extensions })}
                  />
                  <SwitchRow
                    label="Required"
                    value={s.required}
                    onChange={(required) => set({ required })}
                  />
                  {readOnly ? null : (
                    <Button
                      label="Remove file slot"
                      variant="ghost"
                      size="md"
                      onPress={() => {
                        patch({ inputs: d.inputs.filter((_, j) => j !== i) });
                        setOpenSlot(null);
                      }}
                    />
                  )}
                </View>
              </Fold>
            );
          })}
          {readOnly ? null : (
            <Button
              label="Add file slot"
              variant="ghost"
              size="md"
              onPress={() => {
                setOpenSlot(d.inputs.length);
                patch({
                  inputs: [
                    ...d.inputs,
                    {
                      code: `SLOT${d.inputs.length + 1}`,
                      label: 'New file',
                      kinds: ['ATTACHMENT'],
                      required: false,
                      extensions: [],
                      maxFiles: 1,
                    },
                  ],
                });
              }}
            />
          )}
        </>
      ) : null}

      {tab === 'rx' ? (
        <RxBuilder form={d.rxForm} readOnly={readOnly} onChange={(rxForm) => patch({ rxForm })} />
      ) : null}

      {tab === 'qc' ? (
        <>
          {qc.length ? null : <Note>No checks yet.</Note>}
          {qc.map((c, i) => {
            const set = (p: Partial<typeof c>) =>
              patch({ qcChecklist: qc.map((x, j) => (j === i ? { ...x, ...p } : x)) });
            return (
              <Fold
                key={i}
                title={c.label || c.code || 'Check'}
                subtitle={c.required === false ? 'Optional' : 'Required'}
                open={openCheck === i}
                onToggle={() => setOpenCheck(openCheck === i ? null : i)}
              >
                <View pointerEvents={readOnly ? 'none' : 'auto'} style={{ gap: spacing[3] }}>
                  <TextField
                    label="Label"
                    value={c.label}
                    maxLength={200}
                    onChangeText={(label) => set({ label })}
                  />
                  <TextField
                    label="Code"
                    value={c.code}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    onChangeText={(t) => set({ code: t.toUpperCase() })}
                  />
                  <SwitchRow
                    label="Required"
                    value={c.required !== false}
                    onChange={(required) => set({ required })}
                  />
                  {readOnly ? null : (
                    <Button
                      label="Remove check"
                      variant="ghost"
                      size="md"
                      onPress={() => {
                        patch({ qcChecklist: qc.filter((_, j) => j !== i) });
                        setOpenCheck(null);
                      }}
                    />
                  )}
                </View>
              </Fold>
            );
          })}
          {readOnly ? null : (
            <Button
              label="Add check"
              variant="ghost"
              size="md"
              onPress={() => {
                setOpenCheck(qc.length);
                patch({
                  qcChecklist: [
                    ...qc,
                    { code: 'NEW_CHECK', label: 'New check', required: true, reasonCode: null },
                  ],
                });
              }}
            />
          )}
        </>
      ) : null}

      {tab === 'i18n' ? (
        <>
          <TranslationsEditor
            title="Name and file slots"
            readOnly={readOnly}
            fields={[
              { key: 'name', label: 'Name', english: d.name },
              ...d.inputs.map((s) => ({
                key: `inputs.${s.code}.label`,
                label: `File slot ${s.code}`,
                english: s.label,
              })),
            ]}
            value={d.translations}
            onChange={(translations) => patch({ translations })}
          />
          <TranslationsEditor
            title="Rx form"
            readOnly={readOnly}
            fields={rxTranslationFields(d.rxForm)}
            value={d.rxFormTranslations}
            onChange={(rxFormTranslations) => patch({ rxFormTranslations })}
          />
        </>
      ) : null}
    </EditSheet>
  );
}
