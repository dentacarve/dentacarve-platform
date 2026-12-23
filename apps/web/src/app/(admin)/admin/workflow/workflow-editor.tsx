'use client';
import type { WorkflowDefinition, WorkflowDto, WorkflowValidation } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CopyPlus, Send, Trash2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { useCan } from '@/components/shell/session-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Checkbox, Select } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { admin } from '@/lib/api/adapter';
import { notify, useAction } from '@/lib/api/hooks';
import { date, titleCase } from '@/lib/format';

const WorkflowGraph = dynamic(() => import('./graph').then((m) => m.WorkflowGraph), {
  ssr: false,
  loading: () => <div className="h-[560px] animate-pulse rounded-card bg-surface-raised" />,
});

export function WorkflowEditor() {
  const qc = useQueryClient();
  const canEdit = useCan('config.edit');
  const q = useQuery({ queryKey: ['workflows'], queryFn: admin.workflows });
  const list = q.data?.data ?? [];
  const [id, setId] = useState<string | null>(null);
  const wf: WorkflowDto | undefined =
    list.find((w) => w.id === id) ??
    list.find((w) => w.status === 'DRAFT') ??
    list.find((w) => w.active) ??
    list[0];
  const [edited, setEdited] = useState<{ id: string; def: WorkflowDefinition } | null>(null);
  const def: WorkflowDefinition | null =
    edited && edited.id === wf?.id ? edited.def : (wf?.definition ?? null);
  const setDef = (d: WorkflowDefinition) => wf && setEdited({ id: wf.id, def: d });
  const [edge, setEdge] = useState<string | null>(null);
  const [validation, setValidation] = useState<WorkflowValidation | null>(null);
  const [publish, setPublish] = useState(false);
  const { run, busy } = useAction();
  const isDraft = wf?.status === 'DRAFT';
  const editable = canEdit && isDraft;
  const dirty = !!wf && !!def && JSON.stringify(def) !== JSON.stringify(wf.definition);
  const update = (d: WorkflowDefinition) => {
    setDef(d);
    setValidation(null);
  };
  const selected = def?.transitions.find((t) => `${t.from}->${t.to}` === edge);

  return (
    <>
      <PageHeader
        eyebrow="Admin console · Configuration"
        title="Workflow"
        actions={
          <>
            {list.length > 1 ? (
              <Select
                aria-label="Workflow version"
                value={wf?.id ?? ''}
                onChange={(e) => setId(e.target.value)}
                className="w-auto"
              >
                {list.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} v{w.version} · {w.status.toLowerCase()}
                  </option>
                ))}
              </Select>
            ) : null}
            {!isDraft && canEdit && wf ? (
              <Button
                variant="secondary"
                loading={busy === 'draft'}
                onClick={() =>
                  run('draft', () => admin.createWorkflowDraft(wf.code), {
                    success: 'Draft created',
                    invalidate: [['workflows']],
                  })
                }
              >
                <CopyPlus className="size-4" aria-hidden /> Edit as new draft
              </Button>
            ) : null}
          </>
        }
      />
      {q.isPending ? (
        <LoadingBlock rows={10} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !wf || !def ? (
        <EmptyState title="No workflow defined" />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(280px,340px)]">
          <Card className="min-w-0 xl:col-span-2">
            <CardHeader
              title={`${wf.name} v${wf.version}`}
              description={
                editable
                  ? 'Draft. Drag from one status to another to add a transition; click a line to edit or remove it.'
                  : `${titleCase(wf.status)}${wf.publishedAt ? ` ${date(wf.publishedAt)}` : ''} · ${wf.caseCount} cases use it. Read-only.`
              }
              actions={
                <>
                  <StubBadge show={q.data?.source === 'stub'} />
                  <Badge tone={isDraft ? 'warning' : 'success'}>{wf.status.toLowerCase()}</Badge>
                </>
              }
            />
            <WorkflowGraph
              def={def}
              editable={editable}
              selectedEdge={edge}
              onSelectEdge={setEdge}
              onConnect={(c) => {
                if (!editable || !c.source || !c.target || c.source === c.target) return;
                if (def.transitions.some((t) => t.from === c.source && t.to === c.target)) return;
                update({
                  ...def,
                  transitions: [
                    ...def.transitions,
                    {
                      from: c.source,
                      to: c.target,
                      permissions: ['case.transition.ops'],
                      system: false,
                      requiresReason: false,
                    },
                  ],
                });
                setEdge(`${c.source}->${c.target}`);
              }}
            />
            <p className="mt-3 text-caption text-ink-muted">
              Solid line = staff action · animated = automatic (system) · dashed = needs a reason ·
              faded box = its step is switched off.
            </p>
          </Card>

          <div className="grid items-start gap-5 md:grid-cols-2 xl:col-span-2 xl:grid-cols-3">
            <Card>
              <CardHeader
                title="Steps"
                description="Turn optional steps off; locked steps (payment before release) stay on."
              />
              <ul className="flex flex-col gap-2">
                {def.steps.map((s) => (
                  <li key={s.code} className="flex items-center justify-between gap-2 text-small">
                    <span>
                      {s.label} {s.locked ? <Badge tone="dark">Locked</Badge> : null}
                    </span>
                    <Switch
                      checked={s.enabled}
                      disabled={!editable || s.locked}
                      onCheckedChange={(v) =>
                        update({
                          ...def,
                          steps: def.steps.map((x) =>
                            x.code === s.code ? { ...x, enabled: v } : x,
                          ),
                        })
                      }
                      label={`${s.enabled ? 'Turn off' : 'Turn on'} ${s.label}`}
                    />
                  </li>
                ))}
              </ul>
            </Card>
            {selected ? (
              <Card>
                <CardHeader title="Transition" description={`${selected.from} → ${selected.to}`} />
                <div className="flex flex-col gap-2">
                  {(['system', 'requiresReason'] as const).map((k) => (
                    <Checkbox
                      key={k}
                      label={k === 'system' ? 'Automatic (system)' : 'Needs a reason'}
                      checked={!!selected[k]}
                      disabled={!editable}
                      onChange={(e) =>
                        update({
                          ...def,
                          transitions: def.transitions.map((t) =>
                            t === selected ? { ...t, [k]: e.target.checked } : t,
                          ),
                        })
                      }
                    />
                  ))}
                  <p className="text-caption text-ink-muted">
                    Who can:{' '}
                    {selected.permissions?.length ? selected.permissions.join(', ') : 'system only'}
                  </p>
                  {editable ? (
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        update({
                          ...def,
                          transitions: def.transitions.filter((t) => t !== selected),
                        });
                        setEdge(null);
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden /> Remove transition
                    </Button>
                  ) : null}
                </div>
              </Card>
            ) : null}
            <Card>
              <CardHeader title="Check & publish" />
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  disabled={dirty}
                  loading={busy === 'validate'}
                  onClick={() =>
                    run(
                      'validate',
                      async () => {
                        const r = await admin.validateWorkflow(wf.id, def);
                        setValidation(r.data);
                        return r.data;
                      },
                      { success: 'Checked' },
                    )
                  }
                >
                  <CheckCircle2 className="size-4" aria-hidden /> Validate
                </Button>
                {editable ? (
                  <>
                    <Button
                      variant="secondary"
                      disabled={!dirty}
                      loading={busy === 'save'}
                      onClick={() =>
                        run('save', () => admin.updateWorkflowDraft(wf.id, def), {
                          success: 'Draft saved',
                          invalidate: [['workflows']],
                        }).then((r) => {
                          // Drop the local copy once saved: the server may order the keys differently.
                          if (r) setEdited((e) => (e?.def === def ? null : e));
                        })
                      }
                    >
                      Save draft
                    </Button>
                    <Button
                      disabled={dirty || validation?.valid === false}
                      onClick={() => setPublish(true)}
                    >
                      <Send className="size-4" aria-hidden /> Publish
                    </Button>
                  </>
                ) : null}
              </div>
              {dirty ? (
                <p className="mt-3 text-caption text-ink-muted">
                  Save the draft first. Validate and Publish use the saved draft.
                </p>
              ) : null}
              {validation ? (
                <div className="mt-3 text-small" role="status">
                  {validation.valid ? (
                    <p className="font-semibold text-success">Valid.</p>
                  ) : (
                    <p className="font-semibold text-danger">
                      {validation.errors.length} problem(s)
                    </p>
                  )}
                  <ul className="mt-1 flex flex-col gap-1">
                    {validation.errors.map((e, i) => (
                      <li key={`e${i}`} className="text-danger">
                        {e.path ? <span className="font-mono">{e.path}: </span> : null}
                        {e.message}
                      </li>
                    ))}
                    {validation.warnings.map((e, i) => (
                      <li key={`w${i}`} className="text-warning">
                        {e.message}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Card>
          </div>

          <Card className="xl:col-span-2">
            <CardHeader
              title="Statuses"
              description="Labels can differ for customers. Codes never change once used."
            />
            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <Th>Code</Th>
                    <Th>Label</Th>
                    <Th>Customer sees</Th>
                    <Th>Group</Th>
                    <Th>SLA clock</Th>
                    <Th>Step</Th>
                    <Th>Out</Th>
                  </tr>
                </THead>
                <tbody>
                  {def.statuses.map((s) => (
                    <Tr key={s.code}>
                      <Td className="font-mono text-[12.5px]">
                        {s.code}
                        {s.code === def.initialStatus ? (
                          <Badge tone="mint" className="ml-1">
                            start
                          </Badge>
                        ) : null}
                      </Td>
                      <Td>{s.label}</Td>
                      <Td>{s.customerLabel ?? s.label}</Td>
                      <Td>{titleCase(s.category)}</Td>
                      <Td>{titleCase(String(s.sla))}</Td>
                      <Td>{s.step ?? '—'}</Td>
                      <Td>
                        {s.terminal
                          ? 'end'
                          : def.transitions.filter((t) => t.from === s.code).length}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          </Card>
        </div>
      )}
      <ConfirmDialog
        open={publish}
        onOpenChange={setPublish}
        title={`Publish ${wf?.name} v${wf?.version}`}
        description="New cases use this version. Cases already running keep the version they started with."
        confirmLabel="Publish workflow"
        onConfirm={async (reason) => {
          notify(await admin.publishWorkflow(wf!.id, reason), 'Workflow published');
          await qc.invalidateQueries({ queryKey: ['workflows'] });
        }}
      />
    </>
  );
}
