'use client';
import {
  FILE_KINDS,
  TIER_SEEDS,
  type RxForm,
  UpsertCaseTypeRequestSchema,
  type AdminCaseTypeDto,
  type UpsertCaseTypeRequest,
} from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { TranslationsEditor } from '@/components/admin/translations-editor';
import { PageHeader } from '@/components/shell/page-header';
import { useCan } from '@/components/shell/session-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Select } from '@/components/ui/field';
import { ListInput } from '@/components/ui/list-input';
import { Switch } from '@/components/ui/switch';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { admin } from '@/lib/api/adapter';
import { notify } from '@/lib/api/hooks';
import { credits, date, titleCase } from '@/lib/format';
import { RxBuilder, rxTranslationFields } from './rx-builder';

type Draft = Required<
  Pick<
    UpsertCaseTypeRequest,
    'name' | 'category' | 'basis' | 'creditWeightCenti' | 'eligibleTierCodes' | 'inputs'
  >
> &
  UpsertCaseTypeRequest;

const blank = (): Draft => ({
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

const fromDto = (c: AdminCaseTypeDto): Draft => ({
  code: c.code,
  name: c.name,
  category: c.category as Draft['category'],
  basis: c.basis,
  enabled: c.enabled,
  creditWeightCenti: c.creditWeightCenti,
  eligibleTierCodes: [...c.eligibleTierCodes],
  inputs: c.inputs.map((i) => ({ ...i })),
  minUnits: c.minUnits,
  maxUnits: c.maxUnits,
  requiresConsecutiveTeeth: c.requiresConsecutiveTeeth,
  skill: c.skill,
  qcChecklist: c.qcChecklist,
  icon: c.icon,
  sortOrder: c.sortOrder,
  rxForm: c.rxForm
    ? { version: c.rxForm.version, fields: c.rxForm.schema?.fields ?? [] }
    : { version: 1, fields: [] },
  translations: c.translations ?? {},
  rxFormTranslations: c.rxForm?.translations ?? {},
});

export function CaseTypes() {
  const qc = useQueryClient();
  const canEdit = useCan('price.edit');
  const q = useQuery({ queryKey: ['admin-case-types'], queryFn: admin.caseTypes });
  const tiers = useQuery({ queryKey: ['admin-tiers'], queryFn: admin.tiers });
  const [editing, setEditing] = useState<{
    code: string | null;
    draft: Draft;
    /** The Rx form as loaded: sending one publishes a new version, so only a changed form is sent. */
    savedRx: string | null;
  } | null>(null);
  const openNew = () => {
    setIssues([]);
    setEditing({ code: null, draft: blank(), savedRx: null });
  };
  const [toggle, setToggle] = useState<AdminCaseTypeDto | null>(null);
  const [save, setSave] = useState(false);
  const [issues, setIssues] = useState<string[]>([]);
  const tierCodes = (tiers.data?.data ?? []).map((t) => t.code);
  const allTiers = tierCodes.length ? tierCodes : TIER_SEEDS.map((t) => t.code);
  const d = editing?.draft;
  const patch = (p: Partial<Draft>) =>
    setEditing((e) => (e ? { ...e, draft: { ...e.draft, ...p } } : e));

  return (
    <>
      <PageHeader
        eyebrow="Admin console · Configuration"
        title="Case types"
        actions={
          canEdit ? (
            <Button variant="secondary" onClick={openNew}>
              <Plus className="size-4" aria-hidden /> New case type
            </Button>
          ) : null
        }
      />
      <Card className="relative">
        <CardHeader
          title="Catalogue"
          description="What customers can order: required files, allowed tiers, credit weight and the Rx form."
          actions={<StubBadge show={q.data?.source === 'stub'} />}
        />
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : q.data.data.length === 0 ? (
          <EmptyState
            title="No case types yet"
            action={canEdit ? <Button onClick={openNew}>Create one</Button> : undefined}
          />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>Case type</Th>
                  <Th>Category</Th>
                  <Th>Basis</Th>
                  <Th className="text-right">Credits</Th>
                  <Th>Tiers</Th>
                  <Th>Inputs</Th>
                  <Th>Rx form</Th>
                  <Th>On</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </THead>
              <tbody>
                {q.data.data.map((c) => (
                  <Tr key={c.code}>
                    <Td>
                      <p className="font-semibold">{c.name}</p>
                      <p className="font-mono text-caption text-ink-muted">{c.code}</p>
                    </Td>
                    <Td>{titleCase(c.category)}</Td>
                    <Td>{titleCase(c.basis)}</Td>
                    <Td className="text-right tabular-nums">{credits(c.creditWeightCenti)}</Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {c.eligibleTierCodes.map((t) => (
                          <Badge key={t} tone="outline">
                            {titleCase(t)}
                          </Badge>
                        ))}
                      </div>
                    </Td>
                    <Td className="text-small">
                      {c.inputs.filter((i) => i.required).length} required ·{' '}
                      {c.inputs.filter((i) => !i.required).length} optional
                    </Td>
                    <Td className="text-small">
                      {c.rxForm ? `v${c.rxForm.version} · ${date(c.rxForm.publishedAt)}` : '—'}
                    </Td>
                    <Td>
                      <Switch
                        checked={c.enabled}
                        disabled={!canEdit}
                        onCheckedChange={() => setToggle(c)}
                        label={`${c.enabled ? 'Disable' : 'Enable'} ${c.name}`}
                      />
                    </Td>
                    <Td className="text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const draft = fromDto(c);
                          setIssues([]);
                          setEditing({
                            code: c.code,
                            draft,
                            savedRx: JSON.stringify(draft.rxForm),
                          });
                        }}
                      >
                        {canEdit ? 'Edit' : 'View'}
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Card>

      <Dialog
        open={!!editing}
        onOpenChange={(v) => !v && setEditing(null)}
        title={editing?.code ? `${canEdit ? 'Edit ' : ''}${d?.name}` : 'New case type'}
        description="Changes apply to new orders. Existing cases keep the Rx form version they were created with."
        wide
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              {canEdit ? 'Cancel' : 'Close'}
            </Button>
            {canEdit ? (
              <Button
                onClick={() => {
                  const r = UpsertCaseTypeRequestSchema.safeParse(d);
                  if (!r.success)
                    return setIssues(
                      r.error.issues.map((i) => `${i.path.join('.') || 'form'}: ${i.message}`),
                    );
                  setIssues([]);
                  setSave(true);
                }}
              >
                Review & save
              </Button>
            ) : null}
          </>
        }
      >
        {d ? (
          <Tabs defaultValue="basics">
            <TabsList label="Case type sections" className="mb-4">
              <TabsTrigger value="basics">Basics</TabsTrigger>
              <TabsTrigger value="files">Required files</TabsTrigger>
              <TabsTrigger value="rx">Rx form ({d.rxForm?.fields.length ?? 0})</TabsTrigger>
              <TabsTrigger value="qc">QC checklist</TabsTrigger>
              <TabsTrigger value="i18n">Translations</TabsTrigger>
            </TabsList>
            <TabsContent value="basics">
              <fieldset disabled={!canEdit} className="min-w-0">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Name" htmlFor="ct-name">
                    <Input
                      id="ct-name"
                      value={d.name}
                      onChange={(e) => patch({ name: e.target.value })}
                    />
                  </Field>
                  <Field
                    label="Code"
                    htmlFor="ct-code"
                    hint={editing?.code ? 'Codes cannot change.' : 'UPPER_SNAKE'}
                  >
                    <Input
                      id="ct-code"
                      className="font-mono"
                      value={d.code ?? ''}
                      disabled={!!editing?.code}
                      onChange={(e) =>
                        patch({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })
                      }
                    />
                  </Field>
                  <Field label="Category" htmlFor="ct-cat">
                    <Select
                      id="ct-cat"
                      value={d.category}
                      onChange={(e) => patch({ category: e.target.value as Draft['category'] })}
                    >
                      {['FIXED', 'IMPLANT', 'REMOVABLE', 'ORTHO', 'SURGICAL', 'AESTHETIC'].map(
                        (c) => (
                          <option key={c} value={c}>
                            {titleCase(c)}
                          </option>
                        ),
                      )}
                    </Select>
                  </Field>
                  <Field label="Price basis" htmlFor="ct-basis">
                    <Select
                      id="ct-basis"
                      value={d.basis}
                      onChange={(e) => patch({ basis: e.target.value as Draft['basis'] })}
                    >
                      {['PER_UNIT', 'PER_ARCH', 'PER_CASE'].map((c) => (
                        <option key={c} value={c}>
                          {titleCase(c)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field
                    label="Credit weight"
                    htmlFor="ct-credit"
                    hint="Plan credits used per unit (1.00 = one crown)."
                  >
                    <Input
                      id="ct-credit"
                      type="number"
                      step="0.25"
                      min={0}
                      value={d.creditWeightCenti / 100}
                      onChange={(e) =>
                        patch({ creditWeightCenti: Math.round(Number(e.target.value) * 100) })
                      }
                    />
                  </Field>
                  <Field label="Designer skill" htmlFor="ct-skill">
                    <Input
                      id="ct-skill"
                      value={d.skill ?? ''}
                      onChange={(e) => patch({ skill: e.target.value.toUpperCase() || null })}
                      placeholder="CROWN_BRIDGE"
                    />
                  </Field>
                  <Field label="Min units" htmlFor="ct-min">
                    <Input
                      id="ct-min"
                      type="number"
                      min={1}
                      value={d.minUnits ?? ''}
                      onChange={(e) =>
                        patch({ minUnits: e.target.value ? Number(e.target.value) : null })
                      }
                    />
                  </Field>
                  <Field label="Max units" htmlFor="ct-max">
                    <Input
                      id="ct-max"
                      type="number"
                      min={1}
                      value={d.maxUnits ?? ''}
                      onChange={(e) =>
                        patch({ maxUnits: e.target.value ? Number(e.target.value) : null })
                      }
                    />
                  </Field>
                </div>
                <fieldset className="mt-4">
                  <legend className="mb-2 text-label font-semibold">Allowed tiers</legend>
                  <div className="flex flex-wrap gap-4">
                    {allTiers.map((t) => (
                      <Checkbox
                        key={t}
                        label={titleCase(t)}
                        checked={d.eligibleTierCodes.includes(t)}
                        onChange={(e) =>
                          patch({
                            eligibleTierCodes: e.target.checked
                              ? [...d.eligibleTierCodes, t]
                              : d.eligibleTierCodes.filter((x) => x !== t),
                          })
                        }
                      />
                    ))}
                  </div>
                </fieldset>
                <div className="mt-4 flex flex-wrap gap-6">
                  <Checkbox
                    label="Teeth must be next to each other (bridges)"
                    checked={!!d.requiresConsecutiveTeeth}
                    onChange={(e) => patch({ requiresConsecutiveTeeth: e.target.checked })}
                  />
                  <Checkbox
                    label="Enabled"
                    checked={d.enabled !== false}
                    onChange={(e) => patch({ enabled: e.target.checked })}
                  />
                </div>
              </fieldset>
            </TabsContent>
            <TabsContent value="files">
              <fieldset disabled={!canEdit} className="min-w-0">
                <div className="flex flex-col gap-3">
                  {d.inputs.map((s, i) => {
                    const set = (p: Partial<typeof s>) =>
                      patch({ inputs: d.inputs.map((x, j) => (j === i ? { ...x, ...p } : x)) });
                    return (
                      <div
                        key={i}
                        className="grid items-end gap-2 rounded-card border border-border bg-surface-raised p-3 md:grid-cols-[110px_1fr_170px_1fr_auto]"
                      >
                        <Field label="Code" htmlFor={`in-c-${i}`}>
                          <Input
                            id={`in-c-${i}`}
                            className="font-mono"
                            value={s.code}
                            onChange={(e) => set({ code: e.target.value.toUpperCase() })}
                          />
                        </Field>
                        <Field label="Label" htmlFor={`in-l-${i}`}>
                          <Input
                            id={`in-l-${i}`}
                            value={s.label}
                            onChange={(e) => set({ label: e.target.value })}
                          />
                        </Field>
                        <Field label="File kind" htmlFor={`in-k-${i}`}>
                          <Select
                            id={`in-k-${i}`}
                            value={s.kinds[0]}
                            onChange={(e) =>
                              set({ kinds: [e.target.value as (typeof FILE_KINDS)[number]] })
                            }
                          >
                            {FILE_KINDS.filter(
                              (k) => !k.startsWith('OUTPUT') && !k.startsWith('PREVIEW'),
                            ).map((k) => (
                              <option key={k} value={k}>
                                {titleCase(k)}
                              </option>
                            ))}
                          </Select>
                        </Field>
                        <Field label="Extensions" htmlFor={`in-e-${i}`}>
                          <ListInput
                            id={`in-e-${i}`}
                            value={s.extensions ?? []}
                            transform={(x) => x.toLowerCase().replace(/^\.+/, '')}
                            onChange={(extensions) => set({ extensions })}
                          />
                        </Field>
                        <div className="flex items-center gap-2 pb-2">
                          <Checkbox
                            label="Required"
                            checked={s.required}
                            onChange={(e) => set({ required: e.target.checked })}
                          />
                          <Button
                            variant="ghost"
                            size="iconSm"
                            aria-label={`Remove ${s.label}`}
                            onClick={() => patch({ inputs: d.inputs.filter((_, j) => j !== i) })}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                  <Button
                    variant="secondary"
                    onClick={() =>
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
                      })
                    }
                  >
                    <Plus className="size-4" aria-hidden /> Add file slot
                  </Button>
                </div>
              </fieldset>
            </TabsContent>
            <TabsContent value="rx">
              <fieldset disabled={!canEdit} className="min-w-0">
                <RxBuilder
                  form={(d.rxForm ?? { version: 1, fields: [] }) as RxForm}
                  onChange={(rxForm) => patch({ rxForm })}
                />
              </fieldset>
            </TabsContent>
            <TabsContent value="i18n">
              <div className="flex flex-col gap-3">
                <TranslationsEditor
                  title="Name and file slots"
                  idPrefix="ct-tr"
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
                  idPrefix="rx-tr"
                  fields={rxTranslationFields((d.rxForm ?? { version: 1, fields: [] }) as RxForm)}
                  value={d.rxFormTranslations}
                  onChange={(rxFormTranslations) => patch({ rxFormTranslations })}
                />
              </div>
            </TabsContent>
            <TabsContent value="qc">
              <fieldset disabled={!canEdit} className="min-w-0">
                <div className="flex flex-col gap-2">
                  {(d.qcChecklist ?? []).map((c, i) => {
                    const set = (p: Partial<typeof c>) =>
                      patch({
                        qcChecklist: (d.qcChecklist ?? []).map((x, j) =>
                          j === i ? { ...x, ...p } : x,
                        ),
                      });
                    return (
                      <div
                        key={i}
                        className="grid items-center gap-2 md:grid-cols-[140px_1fr_auto_auto]"
                      >
                        <Input
                          aria-label="Code"
                          className="font-mono"
                          value={c.code}
                          onChange={(e) => set({ code: e.target.value.toUpperCase() })}
                        />
                        <Input
                          aria-label="Label"
                          value={c.label}
                          onChange={(e) => set({ label: e.target.value })}
                        />
                        <Checkbox
                          label="Required"
                          checked={c.required}
                          onChange={(e) => set({ required: e.target.checked })}
                        />
                        <Button
                          variant="ghost"
                          size="iconSm"
                          aria-label={`Remove ${c.label}`}
                          onClick={() =>
                            patch({ qcChecklist: (d.qcChecklist ?? []).filter((_, j) => j !== i) })
                          }
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    );
                  })}
                  <Button
                    variant="secondary"
                    onClick={() =>
                      patch({
                        qcChecklist: [
                          ...(d.qcChecklist ?? []),
                          {
                            code: 'NEW_CHECK',
                            label: 'New check',
                            required: true,
                            reasonCode: null,
                          },
                        ],
                      })
                    }
                  >
                    <Plus className="size-4" aria-hidden /> Add check
                  </Button>
                </div>
              </fieldset>
            </TabsContent>
            {issues.length ? (
              <ul
                role="alert"
                className="mt-4 rounded-md bg-danger-bg px-3 py-2 text-small text-danger"
              >
                {issues.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            ) : null}
          </Tabs>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={save}
        onOpenChange={setSave}
        title={`Save ${d?.name ?? 'case type'}`}
        description="A changed Rx form is published as a new version. Pricing for this case type is managed under Pricing."
        confirmLabel="Save case type"
        onConfirm={async (reason) => {
          if (!editing) return;
          const { rxForm, ...rest } = editing.draft;
          const rxChanged = JSON.stringify(rxForm) !== editing.savedRx;
          const r = await admin.saveCaseType(
            editing.code,
            rxChanged ? { ...rest, rxForm } : rest,
            reason,
          );
          notify(r, 'Case type saved');
          setEditing(null);
          await qc.invalidateQueries({ queryKey: ['admin-case-types'] });
        }}
      />
      <ConfirmDialog
        open={!!toggle}
        onOpenChange={(v) => !v && setToggle(null)}
        danger={toggle?.enabled}
        title={toggle ? `${toggle.enabled ? 'Disable' : 'Enable'} ${toggle.name}` : ''}
        description={
          toggle?.enabled
            ? 'Customers can no longer order it. Open cases are not affected.'
            : 'Customers can order it again.'
        }
        confirmLabel={toggle?.enabled ? 'Disable' : 'Enable'}
        onConfirm={async (reason) => {
          if (!toggle) return;
          const r = await admin.toggleCaseType(toggle.code, !toggle.enabled, reason);
          notify(r, 'Saved');
          await qc.invalidateQueries({ queryKey: ['admin-case-types'] });
        }}
      />
    </>
  );
}
