'use client';
import { IntakeBadge } from '@/components/customer/bits';
import { DEFAULT_WORKFLOW } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, UserCog } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { RxSummary } from '@/components/domain/rx-summary';
import { ToothChart } from '@/components/domain/tooth-chart';
import { BandNotice, PageHeader } from '@/components/shell/page-header';
import { useCan } from '@/components/shell/session-context';
import { Badge, StatusBadge, TierBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Select } from '@/components/ui/field';
import { ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { admin, caseWork } from '@/lib/api/adapter';
import { notify } from '@/lib/api/hooks';
import { bytes, credits, dateTime, money, titleCase } from '@/lib/format';

/** The API refuses these for staff: only the doctor's own submit, approve and change request set them. */
const DOCTOR_ONLY = ['SUBMITTED', 'APPROVED', 'REVISION_REQUESTED'];

export function CaseAdmin({ id }: { id: string }) {
  const qc = useQueryClient();
  const canAssign = useCan('case.assign');
  const q = useQuery({ queryKey: ['case', id], queryFn: () => caseWork.get(id) });
  const designers = useQuery({ queryKey: ['admin-designers'], queryFn: admin.designers });
  const [reassign, setReassign] = useState(false);
  const [force, setForce] = useState(false);
  const [designer, setDesigner] = useState('');
  const [to, setTo] = useState('');
  const canMove = useCan(
    'case.intake',
    'case.assign',
    'case.design',
    'case.qc',
    'payment.verify',
    'case.cancel.any',
  );

  if (q.isPending)
    return (
      <>
        <PageHeader back={{ href: '/admin/cases', label: 'Cases' }} title="Loading…" />
        <LoadingBlock rows={8} />
      </>
    );
  if (q.isError || !q.data)
    return (
      <>
        <PageHeader back={{ href: '/admin/cases', label: 'Cases' }} title="Case" />
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </>
    );
  const c = q.data.data;
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['case', id] }),
      qc.invalidateQueries({ queryKey: ['admin-cases'] }),
    ]);

  return (
    <>
      <PageHeader
        back={{ href: '/admin/cases', label: 'Cases' }}
        eyebrow={`${c.caseTypeName} · ${c.tierName}`}
        title={c.reference}
        actions={
          <>
            <StubBadge show={q.data.source === 'stub'} className="bg-warning-bg" />
            {canAssign ? (
              <Button variant="secondary" onClick={() => setReassign(true)}>
                <UserCog className="size-4" aria-hidden /> Reassign
              </Button>
            ) : null}
            {canMove ? (
              <Button variant="secondary" onClick={() => setForce(true)}>
                <ArrowRightLeft className="size-4" aria-hidden /> Force transition
              </Button>
            ) : null}
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <StatusBadge label={c.statusLabel} category={c.statusCategory} />
        <TierBadge code={c.tierCode} name={c.tierName} />
        <Badge tone="outline">{credits(c.creditsCenti)} credits</Badge>
        {c.amountMinor != null ? (
          <Badge tone="outline">{money(c.amountMinor, c.currency)}</Badge>
        ) : null}
        {c.coveredByCredits ? <Badge tone="success">Covered by plan credits</Badge> : null}
        <IntakeBadge channel={c.intakeChannel} />
        <span className="text-small text-ink-muted">SLA due {dateTime(c.slaDueAt)}</span>
      </div>
      {c.openPayment ? (
        <BandNotice
          action={
            <Link href="/admin/payments" className="underline">
              Open payments
            </Link>
          }
        >
          Unfinished payment: {money(c.openPayment.amountMinor, c.openPayment.currency)} via{' '}
          {titleCase(c.openPayment.provider)} · {titleCase(c.openPayment.status)}
        </BandNotice>
      ) : null}
      <div className="grid gap-5 xl:grid-cols-3">
        <Card>
          <CardHeader title="Rx" />
          <RxSummary rx={c.rx} caseTypeCode={c.caseTypeCode} />
        </Card>
        <Card>
          <CardHeader title="Teeth" />
          <ToothChart selected={c.teeth} />
        </Card>
        <Card>
          <CardHeader title="Design versions" />
          {c.designVersions.length === 0 ? (
            <p className="text-small text-ink-muted">No versions yet.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {c.designVersions.map((v) => (
                <li
                  key={v.id}
                  className="flex items-center justify-between rounded-md bg-surface-raised px-3 py-2 text-small"
                >
                  <span className="font-semibold">v{v.number}</span>
                  <Badge tone="outline">{titleCase(v.status)}</Badge>
                  <span className="text-caption text-ink-muted">{dateTime(v.submittedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="xl:col-span-2">
          <CardHeader title="Files" />
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>Name</Th>
                  <Th>Kind</Th>
                  <Th className="text-right">Size</Th>
                  <Th>Status</Th>
                </tr>
              </THead>
              <tbody>
                {c.files.map((f) => (
                  <Tr key={f.id}>
                    <Td>{f.displayName}</Td>
                    <Td>{titleCase(f.kind)}</Td>
                    <Td className="text-right">{bytes(f.sizeBytes)}</Td>
                    <Td>{titleCase(f.processingStatus ?? f.uploadStatus)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        </Card>
        <Card>
          <CardHeader title="Activity" description="Status history (audit)." />
          {c.timeline.length === 0 ? (
            <p className="text-small text-ink-muted">No history yet.</p>
          ) : (
            <ol className="flex flex-col gap-2">
              {c.timeline.map((t, i) => (
                <li key={i} className="text-small">
                  <span className="font-semibold">
                    {t.label}
                    {t.note ? ` — ${t.note}` : ''}
                  </span>
                  <span className="block text-caption text-ink-muted">{dateTime(t.at)}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <ConfirmDialog
        open={reassign}
        onOpenChange={setReassign}
        title={`Reassign ${c.reference}`}
        description="The new designer is notified; the old one loses access."
        confirmLabel="Reassign"
        onConfirm={async (reason) => {
          if (!designer) throw new Error('Pick a designer.');
          const r = await admin.assign(id, {
            designerUserId: designer,
            reasonCode: 'ADMIN_REASSIGN',
            note: reason,
          });
          notify(r, 'Case reassigned');
          await refresh();
        }}
      >
        <Field label="Designer" htmlFor="ra-d">
          <Select id="ra-d" value={designer} onChange={(e) => setDesigner(e.target.value)}>
            <option value="">Choose…</option>
            {(designers.data?.data ?? []).map((d) => (
              <option key={d.userId} value={d.userId}>
                {d.name ?? d.userId} · {d.activeCases}/{d.maxActiveCases} active
                {d.onShift ? '' : ' · off shift'}
              </option>
            ))}
          </Select>
        </Field>
      </ConfirmDialog>
      <ConfirmDialog
        open={force}
        onOpenChange={setForce}
        danger
        title={`Force a transition on ${c.reference}`}
        description="Bypasses the normal flow. The workflow engine still rejects transitions that are not defined."
        confirmLabel="Force transition"
        onConfirm={async (reason) => {
          if (!to) throw new Error('Pick a target status.');
          if (to === 'ASSIGNED' && !designer) throw new Error('Pick a designer.');
          const r = await admin.forceTransition(
            id,
            to,
            reason,
            to === 'ASSIGNED' ? designer : undefined,
          );
          notify(r, 'Status changed');
          await refresh();
        }}
      >
        <Field label="Move to" htmlFor="ft-to">
          <Select id="ft-to" value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">Choose…</option>
            {DEFAULT_WORKFLOW.transitions
              .filter(
                (t) =>
                  t.from === c.status &&
                  !DOCTOR_ONLY.includes(t.to) &&
                  (t.to !== 'ASSIGNED' || canAssign),
              )
              .map((t) => (
                <option key={t.to} value={t.to}>
                  {DEFAULT_WORKFLOW.statuses.find((s) => s.code === t.to)?.label ?? t.to}
                </option>
              ))}
          </Select>
        </Field>
      </ConfirmDialog>
    </>
  );
}
