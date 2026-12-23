import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { WorkflowDefinition, WorkflowTransition, WorkflowValidation } from '@dd/shared';
import { Button, Chip } from '../../components/ui';
import { useCan } from '../AdminAuthProvider';
import { date, titleCase } from '../format';
import {
  Actions,
  AdminPage,
  ConfirmSheet,
  Empty,
  KV,
  Loaded,
  Note,
  Row,
  RowCard,
  Section,
  SelectField,
  Sheet,
  SwitchRow,
  useAction,
} from '../kit';
import { adminApi } from '../session';
import { Chips, FieldHint, useUnsavedGuard, withDetails } from './config/shared';
import { TransitionSheet } from './workflow/transition-sheet';

const KEY = ['admin', 'workflows'];
const edgeId = (t: { from: string; to: string }) => `${t.from}->${t.to}`;

export function WorkflowScreen() {
  const canEdit = useCan('config.edit');
  const { run, busy } = useAction();
  const q = useQuery({ queryKey: KEY, queryFn: () => adminApi().admin.workflows() });
  const list = q.data ?? [];
  const [id, setId] = useState<string | null>(null);
  const wf =
    list.find((w) => w.id === id) ??
    list.find((w) => w.status === 'DRAFT') ??
    list.find((w) => w.active) ??
    list[0];
  const [edited, setEdited] = useState<{ id: string; def: WorkflowDefinition } | null>(null);
  const [edge, setEdge] = useState<string | null>(null);
  const [addFrom, setAddFrom] = useState<string | null>(null);
  const [checked, setChecked] = useState<{ id: string; result: WorkflowValidation } | null>(null);
  const [publish, setPublish] = useState(false);

  const def = edited && edited.id === wf?.id ? edited.def : wf?.definition;
  const isDraft = wf?.status === 'DRAFT';
  const editable = canEdit && isDraft;
  const dirty = !!wf && JSON.stringify(def) !== JSON.stringify(wf.definition);
  const validation = checked && checked.id === wf?.id ? checked.result : null;
  useUnsavedGuard(dirty);

  const update = (next: WorkflowDefinition) => {
    if (!wf) return;
    setEdited({ id: wf.id, def: next });
    setChecked(null);
  };
  const label = (code: string) => def?.statuses.find((s) => s.code === code)?.label ?? code;
  const selected = def?.transitions.find((t) => edgeId(t) === edge);
  const targets = (from: string) =>
    (def?.statuses ?? []).filter(
      (s) => s.code !== from && !def?.transitions.some((t) => t.from === from && t.to === s.code),
    );
  const outOf = (code: string) => def?.transitions.filter((t) => t.from === code) ?? [];
  const stepOff = (step: string | undefined) =>
    !!step && def?.steps.find((s) => s.code === step)?.enabled === false;

  const save = async () => {
    if (!wf || !def) return;
    const ok = await run(
      'save',
      () => withDetails(() => adminApi().admin.updateWorkflowDraft(wf.id, { definition: def })),
      { success: 'Draft saved', invalidate: [KEY] },
    );
    if (ok) setEdited(null);
  };

  return (
    <AdminPage
      title="Workflow"
      subtitle={wf ? `${wf.name} v${wf.version} · ${wf.status.toLowerCase()}` : undefined}
      onRefresh={() => q.refetch()}
      footer={
        editable && wf ? (
          dirty ? (
            <>
              <Button label="Save draft" loading={busy === 'save'} onPress={() => void save()} />
              <Button
                label="Discard changes"
                variant="ghost"
                size="md"
                disabled={busy === 'save'}
                onPress={() => {
                  setEdited(null);
                  setChecked(null);
                }}
              />
            </>
          ) : (
            <Button
              label={`Publish v${wf.version}`}
              disabled={validation?.valid === false}
              onPress={() => setPublish(true)}
            />
          )
        ) : undefined
      }
    >
      <Loaded query={q}>
        {() =>
          !wf || !def ? (
            <Empty title="No workflow defined" />
          ) : (
            <>
              {list.length > 1 ? (
                <SelectField
                  label="Workflow version"
                  value={wf.id}
                  disabled={dirty}
                  options={list.map((w) => ({
                    value: w.id,
                    label: `${w.name} v${w.version} · ${w.status.toLowerCase()}`,
                  }))}
                  onChange={(v) => {
                    setId(v);
                    setEdge(null);
                  }}
                />
              ) : null}
              <Note>
                {isDraft
                  ? 'Draft. Tap a line under a status to edit or remove it, or add a new one.'
                  : `${titleCase(wf.status)}${wf.publishedAt ? ` ${date(wf.publishedAt)}` : ''} · ${wf.caseCount} cases use it. Read-only.`}
              </Note>
              {!isDraft && canEdit ? (
                <Button
                  label="Edit as new draft"
                  variant="ghost"
                  size="md"
                  loading={busy === 'draft'}
                  onPress={() =>
                    void run(
                      'draft',
                      async () => {
                        const created = await withDetails(() =>
                          adminApi().admin.createWorkflowDraft({ code: wf.code }),
                        );
                        setId(created.id);
                      },
                      { success: 'Draft created', invalidate: [KEY] },
                    )
                  }
                />
              ) : null}

              <Section
                title="Steps"
                description="Turn optional steps off; locked steps (payment before release) stay on."
              >
                {def.steps.map((s) => (
                  <SwitchRow
                    key={s.code}
                    label={s.label}
                    hint={s.locked ? 'Locked' : undefined}
                    value={s.enabled}
                    disabled={!editable || s.locked}
                    onChange={(enabled) =>
                      update({
                        ...def,
                        steps: def.steps.map((x) => (x.code === s.code ? { ...x, enabled } : x)),
                      })
                    }
                  />
                ))}
              </Section>

              <Section title="Check the workflow">
                {dirty ? (
                  <Note>Save the draft first. The check runs on the saved draft.</Note>
                ) : null}
                <Actions>
                  <Button
                    label="Validate"
                    variant="ghost"
                    size="md"
                    disabled={dirty}
                    loading={busy === 'validate'}
                    onPress={() =>
                      void run(
                        'validate',
                        async () => {
                          const result = await adminApi().admin.validateWorkflow(wf.id);
                          setChecked({ id: wf.id, result });
                        },
                        { success: 'Checked' },
                      )
                    }
                  />
                </Actions>
                {validation ? (
                  <>
                    {validation.valid ? (
                      <Chip label="Valid" tone="success" />
                    ) : (
                      <Note tone="danger">{`${validation.errors.length} problem(s)`}</Note>
                    )}
                    {validation.errors.map((e, i) => (
                      <Note key={`e${i}`} tone="danger">
                        {e.path ? `${e.path}: ${e.message}` : e.message}
                      </Note>
                    ))}
                    {validation.warnings.map((e, i) => (
                      <Note key={`w${i}`} tone="warning">
                        {e.message}
                      </Note>
                    ))}
                  </>
                ) : null}
              </Section>

              <Section
                title="Statuses"
                description="Labels can differ for customers. Codes never change once used."
              />
              {def.statuses.map((s) => {
                const out = outOf(s.code);
                return (
                  <RowCard
                    key={s.code}
                    title={s.label}
                    subtitle={s.code}
                    chip={{ label: titleCase(s.category) }}
                  >
                    {s.code === def.initialStatus || s.terminal || stepOff(s.step) ? (
                      <Chips>
                        {s.code === def.initialStatus ? <Chip label="Start" tone="review" /> : null}
                        {s.terminal ? <Chip label="End" tone="success" /> : null}
                        {stepOff(s.step) ? <Chip label="Step is off" tone="warning" /> : null}
                      </Chips>
                    ) : null}
                    <KV label="Customer sees" value={s.customerLabel ?? s.label} />
                    <KV label="SLA clock" value={titleCase(s.sla)} />
                    <KV label="Step" value={s.step ?? '—'} />
                    {out.length ? <FieldHint>{`Can go to (${out.length})`}</FieldHint> : null}
                    {out.map((t) => (
                      <Row
                        key={edgeId(t)}
                        title={`→ ${label(t.to)}`}
                        subtitle={[
                          t.system ? 'Automatic' : 'Staff action',
                          t.requiresReason ? 'needs a reason' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        onPress={() => setEdge(edgeId(t))}
                      />
                    ))}
                    {editable && targets(s.code).length ? (
                      <Button
                        label="Add transition"
                        variant="ghost"
                        size="md"
                        onPress={() => setAddFrom(s.code)}
                      />
                    ) : null}
                  </RowCard>
                );
              })}
            </>
          )
        }
      </Loaded>

      {def && selected ? (
        <TransitionSheet
          transition={selected}
          label={label}
          editable={editable}
          onClose={() => setEdge(null)}
          onChange={(next) =>
            update({
              ...def,
              transitions: def.transitions.map((t) => (t === selected ? next : t)),
            })
          }
          onRemove={() => {
            update({ ...def, transitions: def.transitions.filter((t) => t !== selected) });
            setEdge(null);
          }}
        />
      ) : null}
      <Sheet
        open={!!addFrom}
        onClose={() => setAddFrom(null)}
        title="Add transition"
        description={addFrom ? `From ${label(addFrom)} to:` : undefined}
      >
        {addFrom && def
          ? targets(addFrom).map((s) => (
              <Row
                key={s.code}
                title={s.label}
                subtitle={s.code}
                onPress={() => {
                  const added: WorkflowTransition = {
                    from: addFrom,
                    to: s.code,
                    permissions: ['case.transition.ops'],
                    system: false,
                    requiresReason: false,
                  };
                  update({ ...def, transitions: [...def.transitions, added] });
                  setAddFrom(null);
                }}
              />
            ))
          : null}
      </Sheet>
      <ConfirmSheet
        open={publish}
        onClose={() => setPublish(false)}
        title={`Publish ${wf?.name ?? ''} v${wf?.version ?? ''}`}
        description="New cases use this version. Cases already running keep the version they started with."
        confirmLabel="Publish workflow"
        onConfirm={async (reason) => {
          if (!wf) return;
          await run(
            'publish',
            () => withDetails(() => adminApi().admin.publishWorkflow(wf.id, reason)),
            { success: 'Workflow published', invalidate: [KEY], rethrow: true },
          );
        }}
      />
    </AdminPage>
  );
}
