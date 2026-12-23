'use client';
import { UpsertTierRequestSchema, type AdminTierDto, type UpsertTierRequest } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { TranslationsEditor } from '@/components/admin/translations-editor';
import { PageHeader } from '@/components/shell/page-header';
import { useCan } from '@/components/shell/session-context';
import { TierBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input, Select } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { admin } from '@/lib/api/adapter';
import { notify } from '@/lib/api/hooks';
import { titleCase } from '@/lib/format';

const dur = (m: number) =>
  m % 1440 === 0
    ? `${m / 1440} day${m === 1440 ? '' : 's'}`
    : m % 60 === 0
      ? `${m / 60} h`
      : `${m} min`;
type Draft = UpsertTierRequest;

export function Tiers() {
  const qc = useQueryClient();
  const canEdit = useCan('price.edit');
  const q = useQuery({ queryKey: ['admin-tiers'], queryFn: admin.tiers });
  const [edit, setEdit] = useState<{ code: string | null; d: Draft } | null>(null);
  const [toggle, setToggle] = useState<AdminTierDto | null>(null);

  const p = (x: Partial<Draft>) => setEdit((e) => (e ? { ...e, d: { ...e.d, ...x } } : e));
  const d = edit?.d;

  return (
    <>
      <PageHeader
        eyebrow="Admin console · Configuration"
        title="Turnaround tiers"
        actions={
          canEdit ? (
            <Button
              variant="secondary"
              onClick={() =>
                setEdit({
                  code: null,
                  d: {
                    code: '',
                    name: '',
                    durationMinutes: 1440,
                    calendar: '24x7',
                    whenFull: 'SHOW_NEXT_SLOT',
                    priceMultiplierBps: 10_000,
                  },
                })
              }
            >
              <Plus className="size-4" aria-hidden /> New tier
            </Button>
          ) : null
        }
      />
      <Card className="relative">
        <CardHeader
          title="Tiers"
          description="SLA clock, calendar, capacity and price multiplier per tier."
          actions={<StubBadge show={q.data?.source === 'stub'} />}
        />
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : q.data.data.length === 0 ? (
          <EmptyState title="No tiers" />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>Tier</Th>
                  <Th>Turnaround</Th>
                  <Th>Calendar</Th>
                  <Th>Daily capacity</Th>
                  <Th>When full</Th>
                  <Th className="text-right">Price ×</Th>
                  <Th>On</Th>
                  {canEdit ? <Th className="text-right">Action</Th> : null}
                </tr>
              </THead>
              <tbody>
                {q.data.data.map((t) => (
                  <Tr key={t.code}>
                    <Td>
                      <TierBadge code={t.code} name={t.name} />
                    </Td>
                    <Td>
                      {dur(t.durationMinutes)}
                      {t.minDurationMinutes ? (
                        <span className="text-ink-muted"> (min {dur(t.minDurationMinutes)})</span>
                      ) : null}
                    </Td>
                    <Td>{t.calendar === '24x7' ? '24×7' : titleCase(t.calendar)}</Td>
                    <Td>{t.capacityLimit ?? 'Unlimited'}</Td>
                    <Td>{titleCase(t.whenFull)}</Td>
                    <Td className="text-right tabular-nums">
                      {(t.priceMultiplierBps / 10_000).toFixed(2)}
                    </Td>
                    <Td>
                      <Switch
                        checked={t.enabled}
                        disabled={!canEdit}
                        onCheckedChange={() => setToggle(t)}
                        label={`${t.enabled ? 'Disable' : 'Enable'} ${t.name}`}
                      />
                    </Td>
                    {canEdit ? (
                      <Td className="text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            setEdit({
                              code: t.code,
                              d: {
                                ...t,
                                calendar: t.calendar as Draft['calendar'],
                                whenFull: t.whenFull as Draft['whenFull'],
                              },
                            })
                          }
                        >
                          Edit
                        </Button>
                      </Td>
                    ) : null}
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Card>
      <ConfirmDialog
        open={!!edit}
        onOpenChange={(v) => {
          if (!v) {
            setEdit(null);
          }
        }}
        title={edit?.code ? `Edit ${d?.name}` : 'New tier'}
        description="New SLA times apply to cases submitted after saving."
        confirmLabel="Save tier"
        onConfirm={async (reason) => {
          const r = UpsertTierRequestSchema.safeParse(d);
          if (!r.success)
            throw new Error(
              r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
            );
          const out = await admin.saveTier(edit!.code, d!, reason);
          notify(out, 'Tier saved');
          await qc.invalidateQueries({ queryKey: ['admin-tiers'] });
        }}
      >
        {d ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" htmlFor="t-name">
              <Input id="t-name" value={d.name} onChange={(e) => p({ name: e.target.value })} />
            </Field>
            <Field label="Code" htmlFor="t-code">
              <Input
                id="t-code"
                className="font-mono"
                value={d.code ?? ''}
                disabled={!!edit?.code}
                onChange={(e) =>
                  p({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })
                }
              />
            </Field>
            <Field label="Turnaround (hours)" htmlFor="t-dur">
              <Input
                id="t-dur"
                type="number"
                min={0.5}
                step={0.5}
                value={d.durationMinutes / 60}
                onChange={(e) => p({ durationMinutes: Math.round(Number(e.target.value) * 60) })}
              />
            </Field>
            <Field label="Calendar" htmlFor="t-cal">
              <Select
                id="t-cal"
                value={d.calendar}
                onChange={(e) => p({ calendar: e.target.value as Draft['calendar'] })}
              >
                <option value="24x7">24×7</option>
                <option value="BUSINESS_HOURS">Business hours</option>
                <option value="STAFFED_HOURS">Staffed hours</option>
              </Select>
            </Field>
            <Field label="Daily capacity" htmlFor="t-cap" hint="Empty = unlimited">
              <Input
                id="t-cap"
                type="number"
                min={1}
                value={d.capacityLimit ?? ''}
                onChange={(e) =>
                  p({ capacityLimit: e.target.value ? Number(e.target.value) : null })
                }
              />
            </Field>
            <Field label="When full" htmlFor="t-full">
              <Select
                id="t-full"
                value={d.whenFull}
                onChange={(e) => p({ whenFull: e.target.value as Draft['whenFull'] })}
              >
                <option value="SHOW_NEXT_SLOT">Show next slot</option>
                <option value="WAITLIST">Waitlist</option>
                <option value="HIDE">Hide tier</option>
              </Select>
            </Field>
            <Field label="Price multiplier" htmlFor="t-mult" hint="1.00 = base price">
              <Input
                id="t-mult"
                type="number"
                step={0.05}
                min={0.1}
                value={(d.priceMultiplierBps ?? 10_000) / 10_000}
                onChange={(e) =>
                  p({ priceMultiplierBps: Math.round(Number(e.target.value) * 10_000) })
                }
              />
            </Field>
            <Field label="Time zone" htmlFor="t-tz">
              <Input
                id="t-tz"
                value={d.timeZone ?? 'Asia/Kolkata'}
                onChange={(e) => p({ timeZone: e.target.value })}
              />
            </Field>
            <div className="sm:col-span-2">
              <TranslationsEditor
                idPrefix="t-tr"
                fields={[{ key: 'name', label: 'Name', english: d.name }]}
                value={d.translations}
                onChange={(translations) => p({ translations })}
              />
            </div>
          </div>
        ) : null}
      </ConfirmDialog>
      <ConfirmDialog
        open={!!toggle}
        onOpenChange={(v) => !v && setToggle(null)}
        danger={toggle?.enabled}
        title={toggle ? `${toggle.enabled ? 'Disable' : 'Enable'} ${toggle.name}` : ''}
        description={
          toggle?.enabled
            ? 'Customers can no longer pick this tier. Running SLA clocks keep going.'
            : 'Customers can pick this tier again.'
        }
        confirmLabel={toggle?.enabled ? 'Disable' : 'Enable'}
        onConfirm={async (reason) => {
          if (!toggle) return;
          notify(await admin.toggleTier(toggle.code, !toggle.enabled, reason), 'Saved');
          await qc.invalidateQueries({ queryKey: ['admin-tiers'] });
        }}
      />
    </>
  );
}
