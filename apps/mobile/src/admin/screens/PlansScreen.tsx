import { useState } from 'react';
import { useCan } from '../AdminAuthProvider';
import { AdminPage, Empty, Pills } from '../kit';
import { BalancesTab } from './plans/BalancesTab';
import { PlansTab } from './plans/PlansTab';
import { WeightsTab } from './plans/WeightsTab';

type Tab = 'plans' | 'weights' | 'balances';

/** Memberships for customers, credit weights, and credit balances. */
export function PlansScreen() {
  const plans = useCan(['plan.edit', 'plan.view']);
  const weights = useCan(['price.edit', 'price.view', 'config.view']);
  const balances = useCan('org.view.all');
  const options = [
    ...(plans ? [{ value: 'plans' as const, label: 'Plans' }] : []),
    ...(balances ? [{ value: 'balances' as const, label: 'Subscribers & balances' }] : []),
    ...(weights ? [{ value: 'weights' as const, label: 'Credit weights' }] : []),
  ];
  const [picked, setTab] = useState<Tab | null>(null);
  const tab = picked ?? options[0]?.value;
  const pills = tab ? <Pills<Tab> options={options} value={tab} onChange={setTab} /> : null;
  if (tab === 'plans') return <PlansTab pills={pills} />;
  if (tab === 'balances') return <BalancesTab pills={pills} />;
  if (tab === 'weights') return <WeightsTab pills={pills} />;
  return (
    <AdminPage title="Plans & credits">
      <Empty
        title="Your role cannot open this"
        body="Ask an admin for the plan or customer permissions."
      />
    </AdminPage>
  );
}
