import type { ReactNode } from 'react';
import { credits } from '../../format';
import { AdminPage, Empty, KV, Loaded, Section } from '../../kit';
import { useCaseTypeCatalog } from '../formparts/queries';

export function WeightsTab({ pills }: { pills: ReactNode }) {
  const q = useCaseTypeCatalog();
  return (
    <AdminPage title="Plans & credits" below={pills} onRefresh={() => q.refetch()}>
      <Section
        title="Credit weights"
        description="Credits used per unit of each case type. Edit under Case types."
      >
        <Loaded query={q}>
          {(rows) =>
            rows.length ? (
              rows.map((c) => (
                <KV key={c.code} label={c.name} value={credits(c.creditWeightCenti)} />
              ))
            ) : (
              <Empty title="No case types" />
            )
          }
        </Loaded>
      </Section>
    </AdminPage>
  );
}
