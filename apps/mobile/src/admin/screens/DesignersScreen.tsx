import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { DesignerProfileDto } from '@dd/shared';
import { Button, Chip } from '../../components/ui';
import { useCan } from '../AdminAuthProvider';
import { money, titleCase } from '../format';
import { Actions, AdminPage, Empty, KV, Loaded, Note, RowCard } from '../kit';
import { adminApi } from '../session';
import { ChipRow } from './cases/ChipRow';
import { DesignerSheet } from './designers/DesignerSheet';
import { Meter } from './designers/Meter';
import { hm } from './designers/time';

export function DesignersScreen() {
  const canEdit = useCan('designer.manage');
  const q = useQuery({
    queryKey: ['admin', 'designers'],
    queryFn: () => adminApi().admin.designers(),
  });
  const [edit, setEdit] = useState<DesignerProfileDto | null>(null);
  return (
    <AdminPage title="Designers" onRefresh={() => q.refetch()}>
      <Note>Skills decide which cases a designer sees. Capacity caps auto-assignment.</Note>
      <Loaded query={q}>
        {(rows) =>
          rows.length ? (
            rows.map((p) => (
              <RowCard
                key={p.userId}
                title={p.name ?? p.userId}
                subtitle={`${p.isFreelancer ? 'Freelancer' : 'In-house'}${p.seniority ? ` · ${p.seniority}` : ''}`}
                chip={
                  !p.active
                    ? { label: 'Inactive' }
                    : p.onShift
                      ? { label: 'On shift', tone: 'success' }
                      : { label: 'Off shift' }
                }
              >
                {p.skills.length ? (
                  <ChipRow>
                    {p.skills.map((s) => (
                      <Chip key={s} label={titleCase(s)} />
                    ))}
                  </ChipRow>
                ) : null}
                <KV label="Load" value={`${p.activeCases}/${p.maxActiveCases} active`} />
                <Meter
                  value={p.activeCases}
                  max={p.maxActiveCases}
                  tone={p.activeCases >= p.maxActiveCases ? 'danger' : 'brand'}
                  label={`${p.name ?? 'Designer'} load`}
                />
                <KV
                  label="Shift"
                  value={`${hm(p.shiftStartMinute) || '—'} to ${hm(p.shiftEndMinute) || '—'} · ${p.timeZone}`}
                />
                <KV label="Per day" value={p.capacityPerDay ?? '—'} />
                <KV
                  label="Rate / credit"
                  value={money(p.rateCard?.defaultPerCreditMinor, p.payoutCurrency ?? 'USD')}
                />
                {canEdit ? (
                  <Actions>
                    <Button label="Edit" size="md" variant="ghost" onPress={() => setEdit(p)} />
                  </Actions>
                ) : null}
              </RowCard>
            ))
          ) : (
            <Empty
              title="No designers yet"
              body="Give a user the Designer or Freelancer role under Users."
            />
          )
        }
      </Loaded>
      {edit ? <DesignerSheet key={edit.userId} p={edit} onClose={() => setEdit(null)} /> : null}
    </AdminPage>
  );
}
