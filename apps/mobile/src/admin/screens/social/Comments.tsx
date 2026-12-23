import { useState } from 'react';
import { Linking } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { NetworkError } from '@dd/api-client';
import { SOCIAL_INFO, type SocialCommentDto, type SocialPlatform } from '@dd/shared';
import { Button, TextField } from '../../../components/ui';
import { dateTime } from '../../format';
import {
  Actions,
  AdminPage,
  Empty,
  Loaded,
  Note,
  Pills,
  RowCard,
  Section,
  useAction,
} from '../../kit';
import { MoreRows } from '../reports/MoreRows';
import { ACCOUNTS, commentsKey, socialAdmin, type SocialFrame } from './api';

export function Comments(frame: SocialFrame) {
  const qc = useQueryClient();
  const [picked, setPicked] = useState<SocialPlatform | null>(null);
  const accounts = useQuery({ queryKey: ACCOUNTS, queryFn: socialAdmin.accounts });
  const connected = (accounts.data ?? [])
    .filter((a) => a.status === 'CONNECTED')
    .map((a) => a.platform);
  const platform = picked && connected.includes(picked) ? picked : (connected[0] ?? null);

  return (
    <AdminPage
      {...frame}
      onRefresh={() =>
        Promise.all([
          accounts.refetch(),
          // A pull must never cost money: paid platforms have their own button.
          platform && !SOCIAL_INFO[platform].paidReads
            ? qc.invalidateQueries({ queryKey: commentsKey(platform) })
            : null,
        ])
      }
    >
      <Loaded query={accounts}>
        {() =>
          platform ? (
            <>
              <Pills
                options={connected.map((p) => ({ value: p, label: SOCIAL_INFO[p].name }))}
                value={platform}
                onChange={setPicked}
              />
              <PlatformComments key={platform} platform={platform} />
            </>
          ) : (
            <Empty title="No account is connected" body="Open Accounts and connect one first." />
          )
        }
      </Loaded>
    </AdminPage>
  );
}

function PlatformComments({ platform }: { platform: SocialPlatform }) {
  const { name, paidReads } = SOCIAL_INFO[platform];
  const q = useQuery({
    queryKey: commentsKey(platform),
    queryFn: () => socialAdmin.comments(platform),
    enabled: !paidReads,
    ...(paidReads ? { retry: false } : {}),
  });
  const load = (
    <Section>
      <Note>{`${name} charges a small amount each time comments are loaded.`}</Note>
      <Button
        label={q.data ? 'Load again' : 'Load comments'}
        size="md"
        variant="ghost"
        loading={q.isFetching}
        onPress={() => void q.refetch()}
      />
    </Section>
  );
  if (paidReads && !q.data && !q.isError) return load;
  return (
    <>
      {paidReads ? load : null}
      <Loaded query={q}>
        {(rows) =>
          rows.length ? (
            <MoreRows rows={rows} render={(c) => <CommentCard key={c.id} c={c} />} />
          ) : (
            <Empty title="No comments yet" />
          )
        }
      </Loaded>
    </>
  );
}

function CommentCard({ c }: { c: SocialCommentDto }) {
  const qc = useQueryClient();
  const { run, busy } = useAction();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');

  const send = () =>
    void run(
      'reply',
      async () => {
        try {
          await socialAdmin.reply({ platform: c.platform, replyTo: c.replyTo, text: text.trim() });
        } catch (e) {
          if (e instanceof NetworkError)
            throw new Error(
              'No answer from the server. The reply may have gone out: check before you send again.',
            );
          throw e;
        }
        // Marked here instead of loading the list again, which X would charge for.
        qc.setQueryData<SocialCommentDto[]>(commentsKey(c.platform), (list) =>
          list?.map((x) => (x.id === c.id ? { ...x, answered: true } : x)),
        );
        setText('');
        setOpen(false);
      },
      { success: 'Reply sent' },
    );

  return (
    <RowCard
      title={c.author}
      subtitle={c.text}
      meta={[c.createdAt ? dateTime(c.createdAt) : null, c.postText ? `On: ${c.postText}` : null]
        .filter(Boolean)
        .join(' · ')}
      chip={c.answered ? { label: 'Answered', tone: 'success' } : undefined}
    >
      {open ? (
        <TextField
          label="Your reply"
          value={text}
          onChangeText={setText}
          maxLength={c.platform === 'X' ? 280 : 2000}
          multiline
          multilineHeight={84}
          autoFocus
        />
      ) : null}
      <Actions>
        {open ? (
          <Button
            label="Send reply"
            size="md"
            loading={busy === 'reply'}
            disabled={!text.trim()}
            onPress={send}
          />
        ) : null}
        <Button
          label={open ? 'Close' : 'Reply'}
          size="md"
          variant="ghost"
          onPress={() => setOpen(!open)}
        />
        {c.postUrl ? (
          <Button
            label="Open post"
            size="md"
            variant="ghost"
            onPress={() => void Linking.openURL(c.postUrl ?? '').catch(() => undefined)}
          />
        ) : null}
      </Actions>
    </RowCard>
  );
}
