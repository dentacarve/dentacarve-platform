import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { AdminChatFilter, AdminChatThreadSummary } from '@dd/shared';
import { Chip } from '../../components/ui';
import { useNow } from '../../hooks/useNow';
import { ago } from '../format';
import { AdminListPage, Note, Pills, RowCard, SearchField } from '../kit';
import { adminApi } from '../session';
import { useAdminNav } from '../useAdminNav';
import { ChipRow } from './cases/ChipRow';
import { useDebounced, usePoll, usePullOnly } from './cases/hooks';

const FILTERS: { value: AdminChatFilter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'BREACH', label: 'Breach (red)' },
  { value: 'WARN', label: 'Warnings' },
  { value: 'REPORTED', label: 'Reported' },
  { value: 'UNREVIEWED', label: 'Unreviewed' },
];

export function ChatsScreen() {
  const nav = useAdminNav();
  const now = useNow().getTime();
  const [filter, setFilter] = useState<AdminChatFilter>('ALL');
  const [text, setText] = useState('');
  const search = useDebounced(text.trim());
  const refetchInterval = usePoll(30_000);
  // The API answers with one list (red first, no cursor); one "page" lets the list draw only what is on screen.
  const q = useInfiniteQuery({
    queryKey: ['admin', 'chats', filter, search],
    initialPageParam: undefined as string | undefined,
    queryFn: async () => ({
      items: await adminApi().adminChats.list({ filter, q: search || undefined }),
    }),
    getNextPageParam: () => undefined,
    refetchInterval,
  });
  return (
    <AdminListPage<AdminChatThreadSummary>
      title="Chats"
      below={
        <>
          <SearchField
            value={text}
            onChangeText={setText}
            placeholder="Case reference"
            maxLength={60}
            accessibilityLabel="Search by case reference"
          />
          <Pills options={FILTERS} value={filter} onChange={setFilter} />
        </>
      }
      top={
        <Note>
          Every chat is kept. RED = a reported message, contact details or an off-platform offer
          that nobody has reviewed yet.
        </Note>
      }
      query={usePullOnly(q)}
      keyOf={(t) => t.caseId}
      empty="Nothing here"
      emptyBody="No chats match this filter."
      renderItem={(t) => (
        <RowCard
          title={t.reference}
          subtitle={t.organizationName ?? '—'}
          meta={`${t.designerName ?? 'Unassigned'} · ${t.messages} message${t.messages === 1 ? '' : 's'} · ${ago(t.lastMessageAt, now)}`}
          chip={t.red ? { label: 'RED', tone: 'danger' } : undefined}
          onPress={() => nav.navigate('ChatThread', { caseId: t.caseId })}
        >
          <ChipRow>
            {t.breaches ? <Chip label={`${t.breaches} breach`} tone="danger" /> : null}
            {t.warnings ? <Chip label={`${t.warnings} warn`} tone="warning" /> : null}
            {t.reports ? <Chip label={`${t.reports} reported`} tone="danger" /> : null}
            {t.unreviewed ? <Chip label={`${t.unreviewed} to review`} /> : null}
            {!t.breaches && !t.warnings && !t.reports ? (
              <Chip label="Clean" tone="success" />
            ) : null}
            {t.designerStrikes ? (
              <Chip
                label={`Designer: ${t.designerStrikes} strike${t.designerStrikes === 1 ? '' : 's'}`}
                tone={t.designerStrikes >= 3 ? 'danger' : 'warning'}
              />
            ) : null}
          </ChipRow>
        </RowCard>
      )}
    />
  );
}
