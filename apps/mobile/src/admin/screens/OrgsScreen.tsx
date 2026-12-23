import { useState } from 'react';
import type { AdminOrgDto } from '@dd/shared';
import { Button } from '../../components/ui';
import { useCan } from '../AdminAuthProvider';
import { credits, date, num, titleCase } from '../format';
import {
  Actions,
  AdminListPage,
  ConfirmSheet,
  KV,
  Note,
  RowCard,
  SearchField,
  useAction,
} from '../kit';
import { adminApi } from '../session';
import { ORGS_KEY, useOrgList } from './formparts/queries';

/** Clinics and labs. */
export function OrgsScreen() {
  const canManage = useCan('org.manage');
  const { run } = useAction();
  const [search, setSearch] = useState('');
  const query = useOrgList(search);
  const [target, setTarget] = useState<AdminOrgDto | null>(null);
  const suspend = target?.status === 'ACTIVE';
  return (
    <>
      <AdminListPage
        title="Customers"
        query={query}
        keyOf={(o) => o.id}
        empty="No customers found"
        top={
          <>
            <Note>
              Clinics and labs. Suspending blocks new orders and sign-ins for the whole
              organisation.
            </Note>
            <SearchField value={search} onChangeText={setSearch} placeholder="Search by name" />
          </>
        }
        renderItem={(o) => (
          <RowCard
            title={o.displayName}
            subtitle={`${titleCase(o.typeCode)} · ${o.countryCode} · ${o.billingCurrency}`}
            meta={`since ${date(o.createdAt)}`}
            chip={{
              label: titleCase(o.status),
              tone: o.status === 'ACTIVE' ? 'success' : 'danger',
            }}
          >
            <KV label="Plan" value={o.planCode ?? '—'} />
            <KV label="Credits" value={credits(o.creditsBalanceCenti)} />
            <KV label="Members" value={num(o.memberCount)} />
            <KV label="Cases" value={num(o.caseCount)} />
            {o.isInternal ? (
              <Note>Internal</Note>
            ) : canManage ? (
              <Actions>
                <Button
                  label={o.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                  size="md"
                  variant="ghost"
                  onPress={() => setTarget(o)}
                />
              </Actions>
            ) : null}
          </RowCard>
        )}
      />
      <ConfirmSheet
        open={!!target}
        onClose={() => setTarget(null)}
        danger={suspend}
        title={`${suspend ? 'Suspend' : 'Reactivate'} ${target?.displayName ?? 'customer'}`}
        description={
          suspend
            ? 'Members are signed out and cannot order. Running cases continue.'
            : 'Members can sign in and order again.'
        }
        confirmLabel={suspend ? 'Suspend' : 'Reactivate'}
        onConfirm={async (reason) => {
          if (target)
            await run(
              'status',
              () =>
                adminApi().admin.updateOrg(target.id, {
                  status: suspend ? 'SUSPENDED' : 'ACTIVE',
                  reason,
                }),
              { success: 'Saved', invalidate: [ORGS_KEY], rethrow: true },
            );
        }}
      />
    </>
  );
}
