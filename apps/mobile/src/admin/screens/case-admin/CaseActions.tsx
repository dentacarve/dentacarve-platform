import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { type CaseDetail, DEFAULT_WORKFLOW } from '@dd/shared';
import { Button } from '../../../components/ui';
import { useCan } from '../../AdminAuthProvider';
import { Actions, ConfirmSheet, errorMessage, Note, SelectField, useAction } from '../../kit';
import { adminApi } from '../../session';
import { statusLabel } from '../cases/labels';

/** The API always refuses these for staff: only the doctor's own submit, approve and change request set them. */
const DOCTOR_ONLY = ['SUBMITTED', 'APPROVED', 'REVISION_REQUESTED'];
/** Same list as POST /v1/cases/:id/transition. */
const MOVE = [
  'case.intake',
  'case.assign',
  'case.design',
  'case.qc',
  'payment.verify',
  'case.cancel.any',
];

function DesignerSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const q = useQuery({
    queryKey: ['admin', 'designers'],
    queryFn: () => adminApi().admin.designers(),
  });
  if (q.isError)
    return <Note tone="danger">{`Could not load the designers. ${errorMessage(q.error)}`}</Note>;
  if (q.data && !q.data.length)
    return <Note>No designers yet. Give a user the Designer role under Users.</Note>;
  return (
    <SelectField
      label="Designer"
      value={value}
      placeholder={q.data ? 'Choose' : 'Loading'}
      disabled={!q.data}
      onChange={onChange}
      options={(q.data ?? []).map((d) => ({
        value: d.userId,
        label: d.name ?? d.userId,
        hint: `${d.activeCases}/${d.maxActiveCases} active${d.onShift ? '' : ' · off shift'}`,
      }))}
    />
  );
}

/** Reassign and Force transition. */
export function CaseActions({ c }: { c: CaseDetail }) {
  const canAssign = useCan('case.assign');
  const canMove = useCan(MOVE);
  const { run } = useAction();
  const [open, setOpen] = useState<'reassign' | 'force' | null>(null);
  const [designer, setDesigner] = useState('');
  const [to, setTo] = useState('');

  const start = (what: 'reassign' | 'force') => {
    setDesigner('');
    setTo('');
    setOpen(what);
  };
  const invalidate = [
    ['admin', 'case', c.id],
    ['admin', 'cases'],
    ['admin', 'designers'],
    ['admin', 'kpis'],
  ];
  const targets = DEFAULT_WORKFLOW.transitions.filter(
    (t) => t.from === c.status && !DOCTOR_ONLY.includes(t.to) && (t.to !== 'ASSIGNED' || canAssign),
  );
  if (!canAssign && !canMove) return null;
  return (
    <>
      <Actions>
        {canAssign ? (
          <Button label="Reassign" size="md" variant="ghost" onPress={() => start('reassign')} />
        ) : null}
        {canMove ? (
          <Button
            label="Force transition"
            size="md"
            variant="ghost"
            onPress={() => start('force')}
          />
        ) : null}
      </Actions>
      <ConfirmSheet
        open={open === 'reassign'}
        onClose={() => setOpen(null)}
        title={`Reassign ${c.reference}`}
        description="The new designer is notified; the old one loses access."
        confirmLabel="Reassign"
        disabled={!designer}
        onConfirm={(note) =>
          run(
            'reassign',
            () =>
              adminApi().cases.assign(c.id, {
                designerUserId: designer,
                reasonCode: 'ADMIN_REASSIGN',
                note,
              }),
            { success: 'Case reassigned', invalidate, rethrow: true },
          )
        }
      >
        {open === 'reassign' ? <DesignerSelect value={designer} onChange={setDesigner} /> : null}
      </ConfirmSheet>
      <ConfirmSheet
        open={open === 'force'}
        onClose={() => setOpen(null)}
        danger
        title={`Force a transition on ${c.reference}`}
        description="Bypasses the normal flow. The workflow engine still rejects transitions that are not defined."
        confirmLabel="Force transition"
        disabled={!to || (to === 'ASSIGNED' && !designer)}
        onConfirm={(note) =>
          run(
            'force',
            () =>
              adminApi().cases.transition(c.id, {
                to,
                note,
                reasonCode: 'ADMIN_OVERRIDE',
                assigneeUserId: to === 'ASSIGNED' ? designer : undefined,
              }),
            { success: 'Status changed', invalidate, rethrow: true },
          )
        }
      >
        {targets.length ? (
          <SelectField
            label="Move to"
            value={to}
            onChange={setTo}
            options={targets.map((t) => ({ value: t.to, label: statusLabel(t.to) }))}
          />
        ) : (
          <Note>{`There is nowhere to move a case that is ${c.statusLabel}.`}</Note>
        )}
        {to === 'ASSIGNED' ? <DesignerSelect value={designer} onChange={setDesigner} /> : null}
      </ConfirmSheet>
    </>
  );
}
