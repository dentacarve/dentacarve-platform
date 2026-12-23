import { useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Film } from 'lucide-react-native';
import { SOCIAL_INFO, type SocialPostDto, type SocialTargetDto } from '@dd/shared';
import { reachableUrl } from '../../../lib/api';
import { Button } from '../../../components/ui';
import { color, radius, spacing, type Tone } from '../../../theme';
import { dateTime, num } from '../../format';
import {
  Actions,
  AdminPage,
  ConfirmSheet,
  Empty,
  Loaded,
  Note,
  Row,
  RowCard,
  useAction,
} from '../../kit';
import { MoreRows } from '../reports/MoreRows';
import { POSTS, socialAdmin, type SocialFrame } from './api';

const STATUS: Record<SocialPostDto['status'], { label: string; tone: Tone }> = {
  SCHEDULED: { label: 'Scheduled', tone: 'review' },
  PUBLISHING: { label: 'Publishing', tone: 'warning' },
  PUBLISHED: { label: 'Published', tone: 'success' },
  PARTIAL: { label: 'Partly published', tone: 'warning' },
  FAILED: { label: 'Failed', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};
const TARGET: Record<SocialTargetDto['status'], { label: string; tone: Tone }> = {
  WAITING: { label: 'Waiting', tone: 'neutral' },
  PUBLISHING: STATUS.PUBLISHING,
  PUBLISHED: STATUS.PUBLISHED,
  FAILED: STATUS.FAILED,
  CANCELLED: STATUS.CANCELLED,
};

type Ask = { kind: 'cancel'; p: SocialPostDto } | { kind: 'retry'; id: string; t: SocialTargetDto };

export function Posts(frame: SocialFrame) {
  const { run, busy } = useAction();
  const [ask, setAsk] = useState<Ask | null>(null);
  const q = useQuery({
    queryKey: POSTS,
    queryFn: socialAdmin.posts,
    refetchInterval: (s) => (s.state.data?.some((p) => p.status === 'PUBLISHING') ? 4_000 : 60_000),
  });
  const name = ask?.kind === 'retry' ? SOCIAL_INFO[ask.t.platform].name : '';

  return (
    <AdminPage {...frame} onRefresh={() => q.refetch()}>
      <Loaded query={q}>
        {(rows) =>
          rows.length ? (
            <MoreRows
              rows={rows}
              render={(p) => (
                <PostCard
                  key={p.id}
                  p={p}
                  refreshing={busy === p.id}
                  onRefresh={() =>
                    void run(p.id, () => socialAdmin.refreshPost(p.id), {
                      success: 'Numbers updated',
                      invalidate: [POSTS],
                    })
                  }
                  onCancel={() => setAsk({ kind: 'cancel', p })}
                  onRetry={(t) => setAsk({ kind: 'retry', id: p.id, t })}
                />
              )}
            />
          ) : (
            <Empty title="No posts yet" body="Write one under New post." />
          )
        }
      </Loaded>
      <ConfirmSheet
        open={!!ask}
        onClose={() => setAsk(null)}
        requireReason={false}
        danger={ask?.kind === 'cancel'}
        title={ask?.kind === 'retry' ? `Send to ${name} again?` : 'Cancel this post?'}
        description={
          ask?.kind === 'retry'
            ? `The first try may have gone out. Open ${name} and check first, or it could appear twice.${
                ask.t.platform === 'X' ? ' X charges for every try that goes out.' : ''
              }`
            : 'It will not be published.'
        }
        confirmLabel={ask?.kind === 'retry' ? 'Send again' : 'Cancel post'}
        onConfirm={async () => {
          if (ask)
            await run(
              ask.kind,
              () =>
                ask.kind === 'retry'
                  ? socialAdmin.retry(ask.id, ask.t.id)
                  : socialAdmin.cancel(ask.p.id),
              {
                success: ask.kind === 'retry' ? 'Sending again' : 'Post cancelled',
                invalidate: [POSTS],
                rethrow: true,
              },
            );
        }}
      />
    </AdminPage>
  );
}

function PostCard({
  p,
  refreshing,
  onRefresh,
  onCancel,
  onRetry,
}: {
  p: SocialPostDto;
  refreshing: boolean;
  onRefresh: () => void;
  onCancel: () => void;
  onRetry: (t: SocialTargetDto) => void;
}) {
  // Every reload signs a new address for the same picture; keep the first so it does not flicker.
  const [picture] = useState(p.mediaType === 'IMAGE' ? p.mediaUrl : null);
  const out = p.targets.filter((t) => t.status === 'PUBLISHED');
  return (
    <RowCard
      title={p.title || p.text || (p.mediaType === 'VIDEO' ? 'Video' : 'Picture')}
      subtitle={p.title && p.text ? p.text : null}
      meta={`${
        p.status === 'SCHEDULED'
          ? `Goes out ${dateTime(p.scheduledFor)}`
          : dateTime(p.scheduledFor ?? p.createdAt)
      }${p.createdBy ? ` · ${p.createdBy}` : ''}`}
      chip={STATUS[p.status]}
      icon={
        picture ? (
          <Image
            source={{ uri: reachableUrl(picture) }}
            style={styles.thumb}
            accessibilityLabel="Picture of the post"
          />
        ) : p.mediaType === 'VIDEO' ? (
          <View style={[styles.thumb, styles.video]}>
            <Film size={22} color={color.primary} />
          </View>
        ) : undefined
      }
    >
      {p.targets.map((t) => (
        <View key={t.id} style={styles.target}>
          <Row
            title={SOCIAL_INFO[t.platform].name}
            subtitle={
              t.status === 'PUBLISHED' && (t.likes !== null || t.comments !== null)
                ? `${num(t.likes)} likes · ${num(t.comments)} comments`
                : null
            }
            chip={TARGET[t.status]}
          />
          {t.error ? <Note tone="danger">{t.error}</Note> : null}
          {t.url || t.status === 'FAILED' ? (
            <Actions>
              {t.url ? (
                <Button
                  label="Open"
                  size="md"
                  variant="ghost"
                  onPress={() => void Linking.openURL(t.url ?? '').catch(() => undefined)}
                />
              ) : null}
              {t.status === 'FAILED' ? (
                <Button label="Send again" size="md" variant="ghost" onPress={() => onRetry(t)} />
              ) : null}
            </Actions>
          ) : null}
        </View>
      ))}
      {out.length || p.status === 'SCHEDULED' ? (
        <Actions>
          {out.length ? (
            <Button
              label="Refresh numbers"
              size="md"
              variant="ghost"
              loading={refreshing}
              onPress={onRefresh}
            />
          ) : null}
          {p.status === 'SCHEDULED' ? (
            <Button label="Cancel post" size="md" variant="ghost" onPress={onCancel} />
          ) : null}
        </Actions>
      ) : null}
      {out.some((t) => SOCIAL_INFO[t.platform].paidReads) ? (
        <Note>X charges a small amount each time you refresh the numbers.</Note>
      ) : null}
    </RowCard>
  );
}

const styles = StyleSheet.create({
  thumb: { width: 56, height: 56, borderRadius: radius.md, backgroundColor: color.border },
  video: { alignItems: 'center', justifyContent: 'center' },
  target: {
    gap: spacing[2],
    paddingTop: spacing[3],
    borderTopWidth: 1,
    borderTopColor: color.border,
  },
});
