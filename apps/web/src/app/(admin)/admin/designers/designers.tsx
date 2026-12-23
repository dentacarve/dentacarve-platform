'use client';
import type { DesignerProfileDto, UpsertDesignerProfileRequest } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, Meter } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input } from '@/components/ui/field';
import { ListInput } from '@/components/ui/list-input';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { admin } from '@/lib/api/adapter';
import { notify } from '@/lib/api/hooks';
import { money, moneyStep, titleCase, toMajor, toMinor } from '@/lib/format';

const hm = (m: number | null) =>
  m == null
    ? '—'
    : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMin = (s: string) => {
  const [h, m] = s.split(':').map(Number);
  return Number.isFinite(h) ? (h ?? 0) * 60 + (m ?? 0) : null;
};

export function Designers() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin-designers'], queryFn: admin.designers });
  const [edit, setEdit] = useState<{
    p: DesignerProfileDto;
    d: UpsertDesignerProfileRequest;
  } | null>(null);
  const d = edit?.d;
  const payout = edit?.p.payoutCurrency ?? 'USD';
  const set = (x: Partial<UpsertDesignerProfileRequest>) =>
    setEdit((e) => (e ? { ...e, d: { ...e.d, ...x } } : e));
  return (
    <>
      <PageHeader eyebrow="Admin console · Operations" title="Designers" />
      <Card className="relative">
        <CardHeader
          title="Design team"
          description="Skills decide which cases a designer sees. Capacity caps auto-assignment."
          actions={<StubBadge show={q.data?.source === 'stub'} />}
        />
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : q.data.data.length === 0 ? (
          <EmptyState title="No designers yet">
            Give a user the Designer or Freelancer role under Users.
          </EmptyState>
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>Designer</Th>
                  <Th>Skills</Th>
                  <Th>Shift</Th>
                  <Th>Load</Th>
                  <Th className="text-right">Per day</Th>
                  <Th className="text-right">Rate / credit</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </THead>
              <tbody>
                {q.data.data.map((p) => (
                  <Tr key={p.userId}>
                    <Td>
                      <p className="font-semibold">{p.name ?? p.userId}</p>
                      <p className="text-caption text-ink-muted">
                        {p.isFreelancer ? 'Freelancer' : 'In-house'}
                        {p.seniority ? ` · ${p.seniority}` : ''}
                      </p>
                    </Td>
                    <Td>
                      <div className="flex max-w-60 flex-wrap gap-1">
                        {p.skills.map((s) => (
                          <Badge key={s} tone="outline">
                            {titleCase(s)}
                          </Badge>
                        ))}
                      </div>
                    </Td>
                    <Td className="text-small">
                      {hm(p.shiftStartMinute)}–{hm(p.shiftEndMinute)}
                      <span className="block text-caption text-ink-muted">{p.timeZone}</span>
                    </Td>
                    <Td className="min-w-32">
                      <p className="mb-1 text-caption">
                        {p.activeCases}/{p.maxActiveCases} active
                      </p>
                      <Meter
                        value={p.activeCases}
                        max={p.maxActiveCases}
                        tone={p.activeCases >= p.maxActiveCases ? 'danger' : 'brand'}
                        label={`${p.name} load`}
                      />
                    </Td>
                    <Td className="text-right tabular-nums">{p.capacityPerDay ?? '—'}</Td>
                    <Td className="text-right tabular-nums">
                      {p.rateCard
                        ? money(p.rateCard.defaultPerCreditMinor, p.payoutCurrency ?? 'USD')
                        : '—'}
                    </Td>
                    <Td>
                      <Badge tone={!p.active ? 'neutral' : p.onShift ? 'success' : 'outline'}>
                        {!p.active ? 'Inactive' : p.onShift ? 'On shift' : 'Off shift'}
                      </Badge>
                    </Td>
                    <Td className="text-right">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setEdit({
                            p,
                            d: {
                              skills: p.skills,
                              isFreelancer: p.isFreelancer,
                              shiftStartMinute: p.shiftStartMinute,
                              shiftEndMinute: p.shiftEndMinute,
                              capacityPerDay: p.capacityPerDay,
                              maxActiveCases: p.maxActiveCases,
                              rateCard: p.rateCard,
                              active: p.active,
                              timeZone: p.timeZone,
                            },
                          })
                        }
                      >
                        Edit
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Card>
      <ConfirmDialog
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        title={`Edit ${edit?.p.name ?? 'designer'}`}
        description="Changes affect new assignments. Cases already assigned stay with the designer."
        confirmLabel="Save"
        onConfirm={async (reason) => {
          if (!edit) return;
          notify(await admin.saveDesigner(edit.p.userId, edit.d, reason), 'Designer saved');
          await qc.invalidateQueries({ queryKey: ['admin-designers'] });
        }}
      >
        {d ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label="Skills"
              htmlFor="d-skills"
              hint="Comma separated, e.g. CROWN_BRIDGE, IMPLANT"
              className="sm:col-span-2"
            >
              <ListInput
                id="d-skills"
                value={d.skills ?? []}
                transform={(x) => x.toUpperCase()}
                onChange={(skills) => set({ skills })}
              />
            </Field>
            <Field label="Shift start" htmlFor="d-s">
              <Input
                id="d-s"
                type="time"
                value={d.shiftStartMinute == null ? '' : hm(d.shiftStartMinute)}
                onChange={(e) => set({ shiftStartMinute: toMin(e.target.value) })}
              />
            </Field>
            <Field label="Shift end" htmlFor="d-e">
              <Input
                id="d-e"
                type="time"
                value={d.shiftEndMinute == null ? '' : hm(d.shiftEndMinute)}
                onChange={(e) => set({ shiftEndMinute: toMin(e.target.value) })}
              />
            </Field>
            <Field label="Max active cases" htmlFor="d-max">
              <Input
                id="d-max"
                type="number"
                min={1}
                max={100}
                value={d.maxActiveCases ?? 1}
                onChange={(e) => set({ maxActiveCases: Number(e.target.value) })}
              />
            </Field>
            <Field label="Cases per day" htmlFor="d-cap">
              <Input
                id="d-cap"
                type="number"
                min={1}
                value={d.capacityPerDay ?? ''}
                onChange={(e) =>
                  set({ capacityPerDay: e.target.value ? Number(e.target.value) : null })
                }
              />
            </Field>
            <Field label="Rate per credit" htmlFor="d-rate">
              <Input
                id="d-rate"
                type="number"
                min={0}
                step={moneyStep(payout)}
                value={toMajor(d.rateCard?.defaultPerCreditMinor ?? 0, payout)}
                onChange={(e) =>
                  set({
                    rateCard: {
                      byCaseType: d.rateCard?.byCaseType ?? {},
                      defaultPerCreditMinor: toMinor(e.target.value, payout),
                    },
                  })
                }
              />
            </Field>
            <Field label="Time zone" htmlFor="d-tz">
              <Input
                id="d-tz"
                value={d.timeZone ?? ''}
                onChange={(e) => set({ timeZone: e.target.value })}
              />
            </Field>
            <Checkbox
              label="Freelancer"
              checked={!!d.isFreelancer}
              onChange={(e) => set({ isFreelancer: e.target.checked })}
            />
            <Checkbox
              label="Active (receives cases)"
              checked={d.active !== false}
              onChange={(e) => set({ active: e.target.checked })}
            />
          </div>
        ) : null}
      </ConfirmDialog>
    </>
  );
}
