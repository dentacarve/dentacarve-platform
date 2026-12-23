import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Button } from '../../../components/ui';
import { Empty, ErrorNote, Loading, Row, SearchField, Sheet } from '../../kit';
import { adminApi } from '../../session';
import { useDebounced } from '../config/shared';

export interface PickedOrg {
  id: string;
  name: string;
}

export const ANY_CUSTOMER = 'Any customer (list price)';

/** Customer for the price preview, searched on the server. */
export function OrgPicker({
  value,
  onChange,
}: {
  value: PickedOrg | null;
  onChange: (o: PickedOrg | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const q = useDebounced(text.trim());
  const orgs = useInfiniteQuery({
    queryKey: ['admin', 'pricing-orgs', q],
    enabled: open,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      adminApi().admin.orgs({ q: q || undefined, limit: 30, cursor: pageParam }),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const rows = (orgs.data?.pages.flatMap((p) => p.items) ?? []).filter((o) => !o.isInternal);
  const pick = (o: PickedOrg | null) => {
    onChange(o);
    setOpen(false);
  };
  return (
    <>
      <Row
        title="Organisation"
        subtitle={value?.name ?? ANY_CUSTOMER}
        onPress={() => setOpen(true)}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title="Organisation">
        <SearchField value={text} onChangeText={setText} placeholder="Search by name" />
        <Row title={ANY_CUSTOMER} onPress={() => pick(null)} />
        {rows.map((o) => (
          <Row
            key={o.id}
            title={o.displayName || o.id}
            subtitle={[o.countryCode, o.planCode].filter(Boolean).join(' · ')}
            onPress={() => pick({ id: o.id, name: o.displayName || o.id })}
          />
        ))}
        {orgs.isPending ? (
          <Loading />
        ) : orgs.isError ? (
          <ErrorNote error={orgs.error} onRetry={() => void orgs.refetch()} />
        ) : !rows.length && !orgs.hasNextPage ? (
          <Empty title="Nothing matches" />
        ) : null}
        {orgs.hasNextPage ? (
          <Button
            label="Load more"
            variant="ghost"
            size="md"
            loading={orgs.isFetchingNextPage}
            onPress={() => void orgs.fetchNextPage()}
          />
        ) : null}
      </Sheet>
    </>
  );
}
