import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { type PlanDto, planPeriodLabel } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react-native';
import { Button, Chip, IconButton } from '../../../components/ui';
import { color, spacing } from '../../../theme';
import { useCan } from '../../AdminAuthProvider';
import { credits, money } from '../../format';
import { Actions, AdminPage, Empty, KV, Loaded, Note, RowCard } from '../../kit';
import { adminApi } from '../../session';
import { type Draft, NEW_PLAN, PlanSheet, PLANS_KEY, toDraft } from './PlanSheet';

export function PlansTab({ pills }: { pills: ReactNode }) {
  const canEdit = useCan('plan.edit');
  const q = useQuery({ queryKey: PLANS_KEY, queryFn: () => adminApi().admin.plans() });
  const [form, setForm] = useState<{ n: number; code: string | null; draft: Draft } | null>(null);
  const [open, setOpen] = useState(false);
  const show = (code: string | null, draft: Draft) => {
    setForm((f) => ({ n: (f?.n ?? 0) + 1, code, draft }));
    setOpen(true);
  };
  return (
    <AdminPage
      title="Plans & credits"
      below={pills}
      onRefresh={() => q.refetch()}
      right={
        canEdit ? (
          <IconButton
            label="New plan"
            icon={<Plus size={22} color={color.primary} />}
            onPress={() => show(null, NEW_PLAN)}
          />
        ) : undefined
      }
    >
      <Note>
        Plans are memberships for clinics, labs and doctors: a % off every case, prepaid credits, or
        both, for 1, 6 or 12 months. Price changes apply to existing subscribers from their next
        period.
      </Note>
      <Loaded query={q}>
        {(rows) =>
          rows.length ? (
            rows.map((p) => (
              <PlanCard
                key={p.id}
                p={p}
                onEdit={canEdit ? () => show(p.code, toDraft(p)) : undefined}
              />
            ))
          ) : (
            <Empty title="No plans yet" />
          )
        }
      </Loaded>
      {form ? (
        <PlanSheet
          key={form.n}
          code={form.code}
          initial={form.draft}
          open={open}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </AdminPage>
  );
}

function PlanCard({ p, onEdit }: { p: PlanDto; onEdit?: () => void }) {
  const prices = Object.entries(p.prices);
  return (
    <RowCard
      title={p.name}
      subtitle={`${p.code} v${p.version}`}
      meta={`for ${planPeriodLabel(p.period)}`}
      value={money(p.priceMinor, p.currency)}
    >
      {p.visibility === 'PRIVATE' || !p.active ? (
        <View style={styles.chips}>
          {p.visibility === 'PRIVATE' ? <Chip label="Private" /> : null}
          {!p.active ? <Chip label="Inactive" tone="warning" /> : null}
        </View>
      ) : null}
      {p.perCaseDiscountBps ? (
        <KV label="Off every case" value={`${p.perCaseDiscountBps / 100}%`} />
      ) : null}
      <KV
        label="Credits included"
        value={
          p.includedCreditsCenti ? credits(p.includedCreditsCenti) : 'None (discount membership)'
        }
      />
      {prices.length > 1 ? (
        <KV label="All prices" value={prices.map(([c, v]) => money(v, c)).join(' · ')} />
      ) : null}
      <KV
        label="Overage"
        value={
          p.overageUnitMinor === null
            ? 'Not allowed'
            : `${money(p.overageUnitMinor, p.currency)} / credit`
        }
      />
      <KV label="Rollover" value={p.rolloverPeriods ? `${p.rolloverPeriods} period(s)` : 'None'} />
      {p.perks.length ? <Note>{p.perks.map((x) => `· ${x}`).join('\n')}</Note> : null}
      {onEdit ? (
        <Actions>
          <Button label="Edit plan" size="md" variant="ghost" onPress={onEdit} />
        </Actions>
      ) : null}
    </RowCard>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
});
