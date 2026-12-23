import { type ReactNode, useState } from 'react';
import type { AdminOrgDto } from '@dd/shared';
import { Button } from '../../../components/ui';
import { useCan } from '../../AdminAuthProvider';
import { credits } from '../../format';
import { Actions, AdminListPage, RowCard, SearchField } from '../../kit';
import { useOrgList } from '../formparts/queries';
import { AdjustCreditsSheet } from './AdjustCreditsSheet';

export function BalancesTab({ pills }: { pills: ReactNode }) {
  const canAdjust = useCan('credit.adjust');
  const [search, setSearch] = useState('');
  const query = useOrgList(search);
  const [target, setTarget] = useState<{ org: AdminOrgDto; n: number } | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <AdminListPage
        title="Plans & credits"
        below={pills}
        top={<SearchField value={search} onChangeText={setSearch} placeholder="Search customers" />}
        query={query}
        keyOf={(o) => o.id}
        empty="No customers found"
        renderItem={(o) => (
          <RowCard
            title={o.displayName}
            subtitle={o.planCode ?? 'Pay per case'}
            value={
              o.creditsBalanceCenti === null
                ? undefined
                : `${credits(o.creditsBalanceCenti)} credits`
            }
          >
            {canAdjust ? (
              <Actions>
                <Button
                  label="Adjust credits"
                  size="md"
                  variant="ghost"
                  onPress={() => {
                    setTarget((t) => ({ org: o, n: (t?.n ?? 0) + 1 }));
                    setOpen(true);
                  }}
                />
              </Actions>
            ) : null}
          </RowCard>
        )}
      />
      {target ? (
        <AdjustCreditsSheet
          key={target.n}
          org={target.org}
          open={open}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
