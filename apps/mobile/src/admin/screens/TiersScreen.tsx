import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react-native';
import type { AdminTierDto } from '@dd/shared';
import { IconButton } from '../../components/ui';
import { color } from '../../theme';
import { useCan } from '../AdminAuthProvider';
import { titleCase } from '../format';
import {
  AdminPage,
  ConfirmSheet,
  Empty,
  KV,
  Loaded,
  Note,
  RowCard,
  SwitchRow,
  useAction,
} from '../kit';
import { adminApi } from '../session';
import { withDetails } from './config/shared';
import { CALENDARS, TIERS_KEY, TierSheet, WHEN_FULL } from './tiers/tier-sheet';

const duration = (m: number) =>
  m % 1440 === 0
    ? `${m / 1440} day${m === 1440 ? '' : 's'}`
    : m % 60 === 0
      ? `${m / 60} h`
      : `${m} min`;
const labelOf = (list: { value: string; label: string }[], v: string) =>
  list.find((x) => x.value === v)?.label ?? titleCase(v);

export function TiersScreen() {
  const canEdit = useCan('price.edit');
  const q = useQuery({ queryKey: TIERS_KEY, queryFn: () => adminApi().admin.tiers() });
  const { run } = useAction();
  const [editing, setEditing] = useState<{ source: AdminTierDto | null } | null>(null);
  const [toggle, setToggle] = useState<AdminTierDto | null>(null);
  return (
    <AdminPage
      title="Turnaround tiers"
      onRefresh={() => q.refetch()}
      right={
        canEdit ? (
          <IconButton
            label="New tier"
            icon={<Plus size={22} color={color.primary} />}
            onPress={() => setEditing({ source: null })}
          />
        ) : undefined
      }
    >
      <Note>SLA clock, calendar, capacity and price multiplier per tier.</Note>
      <Loaded query={q}>
        {(rows) =>
          rows.length ? (
            rows.map((t) => (
              <RowCard
                key={t.code}
                title={t.name}
                subtitle={t.code}
                value={duration(t.durationMinutes)}
                onPress={() => setEditing({ source: t })}
              >
                {t.minDurationMinutes ? (
                  <KV label="Shortest turnaround" value={duration(t.minDurationMinutes)} />
                ) : null}
                <KV label="Calendar" value={labelOf(CALENDARS, t.calendar)} />
                <KV label="Daily capacity" value={t.capacityLimit ?? 'Unlimited'} />
                <KV label="When full" value={labelOf(WHEN_FULL, t.whenFull)} />
                <KV label="Price ×" value={(t.priceMultiplierBps / 10_000).toFixed(2)} />
                <SwitchRow
                  label="On"
                  value={t.enabled}
                  disabled={!canEdit}
                  onChange={() => setToggle(t)}
                />
              </RowCard>
            ))
          ) : (
            <Empty title="No tiers" />
          )
        }
      </Loaded>

      {editing ? (
        <TierSheet
          key={editing.source?.code ?? 'new'}
          source={editing.source}
          readOnly={!canEdit}
          onClose={() => setEditing(null)}
        />
      ) : null}
      <ConfirmSheet
        open={!!toggle}
        onClose={() => setToggle(null)}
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
          await run(
            'toggle',
            () =>
              withDetails(() =>
                adminApi().admin.toggleTier(toggle.code, { enabled: !toggle.enabled, reason }),
              ),
            { success: 'Saved', invalidate: [TIERS_KEY], rethrow: true },
          );
        }}
      />
    </AdminPage>
  );
}
