import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { PushAudience, PushBroadcastRequest, PushCampaignDto } from '@dd/shared';
import { Button, Text } from '../../../components/ui';
import { color, type Tone } from '../../../theme';
import { dateTime, num } from '../../format';
import {
  Actions,
  AdminPage,
  ConfirmSheet,
  Empty,
  KV,
  Loaded,
  Note,
  RowCard,
  Section,
  SwitchRow,
  useAction,
} from '../../kit';
import { MoreRows } from '../reports/MoreRows';
import { PUSH, pushAdmin, type PushFrame } from './api';

const STATUS: Record<PushCampaignDto['status'], { label: string; tone: Tone }> = {
  SCHEDULED: { label: 'Scheduled', tone: 'review' },
  SENDING: { label: 'Sending', tone: 'warning' },
  SENT: { label: 'Sent', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

export function Campaigns({
  title,
  below,
  notice,
  onReuse,
}: PushFrame & { onReuse: (draft: Partial<PushBroadcastRequest>) => void }) {
  const { run } = useAction();
  const [tests, setTests] = useState(true);
  const [cancel, setCancel] = useState<PushCampaignDto | null>(null);
  const q = useQuery({
    queryKey: [...PUSH, 'campaigns', tests],
    queryFn: () => pushAdmin.campaigns(tests),
    refetchInterval: 30_000,
  });

  return (
    <AdminPage title={title} below={below} onRefresh={() => q.refetch()}>
      {notice}
      <Section>
        <SwitchRow label="Show test sends" value={tests} onChange={setTests} />
        <Note>
          Accepted = handed to Apple / Google for delivery. Opened = taps reported by the app.
        </Note>
      </Section>
      <Loaded query={q}>
        {(rows) =>
          rows.length ? (
            <MoreRows
              rows={rows}
              render={(c) => <CampaignCard c={c} onCancel={() => setCancel(c)} onReuse={onReuse} />}
            />
          ) : (
            <Empty title="No broadcasts yet" body="Compose one, or send a test to yourself." />
          )
        }
      </Loaded>
      <ConfirmSheet
        open={!!cancel}
        onClose={() => setCancel(null)}
        danger
        title={`Cancel "${cancel?.title ?? ''}"?`}
        description="It will not be sent. You can reuse it later."
        confirmLabel="Cancel broadcast"
        onConfirm={async (reason) => {
          if (cancel)
            await run('cancel', () => pushAdmin.cancel(cancel.id, reason), {
              success: 'Broadcast cancelled',
              invalidate: [PUSH],
              rethrow: true,
            });
        }}
      />
    </AdminPage>
  );
}

function CampaignCard({
  c,
  onCancel,
  onReuse,
}: {
  c: PushCampaignDto;
  onCancel: () => void;
  onReuse: (draft: Partial<PushBroadcastRequest>) => void;
}) {
  const rate = c.succeeded > 0 ? Math.round((c.opened / c.succeeded) * 100) : null;
  return (
    <RowCard
      title={c.title}
      subtitle={c.body}
      meta={
        c.status === 'SCHEDULED'
          ? `Goes out ${dateTime(c.scheduledFor)}`
          : dateTime(c.sentAt ?? c.createdAt)
      }
      chip={STATUS[c.status]}
    >
      {c.link ? (
        <Text variant="caption" color={color.inkMuted}>
          {`Opens ${c.link}`}
        </Text>
      ) : null}
      {c.error ? <Note tone="danger">{c.error}</Note> : null}
      <KV label="Audience" value={c.test ? 'Test' : c.audienceLabel} />
      {c.attempted ? (
        <>
          <KV label="Targeted" value={num(c.attempted)} />
          <KV label="Accepted" value={num(c.succeeded)} />
          <KV
            label="Failed"
            value={`${num(c.failed)}${c.cleanedUp ? ` (${num(c.cleanedUp)} pruned)` : ''}`}
          />
          <KV label="Opened" value={`${num(c.opened)}${rate === null ? '' : ` (${rate}%)`}`} />
        </>
      ) : null}
      <KV label="By" value={c.sentBy?.name ?? '—'} />
      {c.status === 'SCHEDULED' || !c.test ? (
        <Actions>
          {c.status === 'SCHEDULED' ? (
            <Button label="Cancel" size="md" variant="ghost" onPress={onCancel} />
          ) : null}
          {!c.test ? (
            <Button
              label="Reuse"
              size="md"
              variant="ghost"
              onPress={() =>
                onReuse({
                  title: c.title,
                  body: c.body,
                  imageUrl: c.imageUrl ?? undefined,
                  link: c.link ?? undefined,
                  audience: c.audience as PushAudience,
                })
              }
            />
          ) : null}
        </Actions>
      ) : null}
    </RowCard>
  );
}
