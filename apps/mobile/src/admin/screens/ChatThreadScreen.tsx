import { useCallback } from 'react';
import { type RouteProp, useRoute } from '@react-navigation/native';
import { type InfiniteData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type { AdminChatMessage, AdminChatThread, AdminChatThreadSummary } from '@dd/shared';
import { Button, Chip } from '../../components/ui';
import { useCan } from '../AdminAuthProvider';
import { AdminListPage, KV, Note, Section, useAction } from '../kit';
import { adminApi } from '../session';
import type { AdminStackParamList } from '../types';
import { useAdminNav } from '../useAdminNav';
import { usePoll, usePullOnly } from './cases/hooks';
import { Message } from './chats/Message';

interface Page {
  items: AdminChatMessage[];
  summary: AdminChatThreadSummary;
}
const toPage = (t: AdminChatThread): Page => ({ items: t.messages, summary: t.summary });

export function ChatThreadScreen() {
  const { caseId } = useRoute<RouteProp<AdminStackParamList, 'ChatThread'>>().params;
  const nav = useAdminNav();
  const qc = useQueryClient();
  const canCase = useCan('case.view.all');
  const { run, busy } = useAction();
  const refetchInterval = usePoll(15_000);
  // The whole thread comes at once; as one "page" the list draws only what is on screen.
  const q = useInfiniteQuery({
    queryKey: ['admin', 'chat', caseId],
    initialPageParam: undefined as string | undefined,
    queryFn: async () => toPage(await adminApi().adminChats.thread(caseId)),
    getNextPageParam: () => undefined,
    refetchInterval,
  });
  const s = q.data?.pages[0]?.summary;

  const review = useCallback(
    (id?: string) =>
      run(
        id ? `review-${id}` : 'review-all',
        async () => {
          const t = await adminApi().adminChats.review(caseId, id ? [id] : undefined);
          await qc.cancelQueries({ queryKey: ['admin', 'chat', caseId] });
          qc.setQueryData<InfiniteData<Page, string | undefined>>(['admin', 'chat', caseId], {
            pages: [toPage(t)],
            pageParams: [undefined],
          });
        },
        { success: 'Marked reviewed', invalidate: [['admin', 'chats']] },
      ),
    [caseId, qc, run],
  );
  const reviewOne = useCallback((id: string) => void review(id), [review]);

  return (
    <AdminListPage<AdminChatMessage>
      title={s ? `Chat · ${s.reference}` : 'Chat'}
      query={usePullOnly(q)}
      keyOf={(m) => m.id}
      empty="No messages yet"
      renderItem={(m) => <Message m={m} busy={busy === `review-${m.id}`} onReview={reviewOne} />}
      top={
        s ? (
          <>
            <Section title="Summary">
              <KV label="Customer" value={s.organizationName ?? '—'} />
              <KV label="Designer" value={s.designerName ?? 'Unassigned'} />
              <KV
                label="Designer strikes"
                value={
                  s.designerStrikes != null ? (
                    <Chip
                      label={String(s.designerStrikes)}
                      tone={
                        s.designerStrikes >= 3
                          ? 'danger'
                          : s.designerStrikes
                            ? 'warning'
                            : 'success'
                      }
                    />
                  ) : (
                    '—'
                  )
                }
              />
              <KV label="Messages" value={s.messages} />
              <KV label="Breaches" value={s.breaches} />
              <KV label="Warnings" value={s.warnings} />
              <KV label="Reported" value={s.reports ?? 0} />
              <KV label="To review" value={s.unreviewed} />
              {canCase ? (
                <Button
                  label="Open case"
                  size="md"
                  variant="ghost"
                  onPress={() => nav.navigate('CaseAdmin', { caseId })}
                />
              ) : null}
            </Section>
            {s.unreviewed ? (
              <Button
                label={`Mark all reviewed (${s.unreviewed})`}
                loading={busy === 'review-all'}
                onPress={() => void review()}
              />
            ) : null}
            <Note>Unmasked text as typed. Users cannot delete messages.</Note>
          </>
        ) : null
      }
    />
  );
}
