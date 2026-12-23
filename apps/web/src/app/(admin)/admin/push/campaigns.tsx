'use client';
/** Campaign history (the earlier app push page "recent pushes" + PushDispatch analytics rows). */
import type { PushAudience, PushBroadcastRequest, PushCampaignDto } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { dateTime } from '@/lib/format';
import { pushAdmin } from './push-api';

const STATUS: Record<PushCampaignDto['status'], { label: string; tone: BadgeTone }> = {
  SCHEDULED: { label: 'Scheduled', tone: 'mint' },
  SENDING: { label: 'Sending', tone: 'warning' },
  SENT: { label: 'Sent', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

/** Opened ÷ accepted, as a whole percent (null when nothing was accepted). */
export function openRate(c: Pick<PushCampaignDto, 'opened' | 'succeeded'>): number | null {
  return c.succeeded > 0 ? Math.round((c.opened / c.succeeded) * 100) : null;
}

export function Campaigns({
  onDuplicate,
}: {
  onDuplicate: (draft: Partial<PushBroadcastRequest>) => void;
}) {
  const qc = useQueryClient();
  const [tests, setTests] = useState(true);
  const q = useQuery({
    queryKey: ['push', 'campaigns', tests],
    queryFn: () => pushAdmin.campaigns(tests),
    refetchInterval: 30_000,
  });
  const [cancel, setCancel] = useState<PushCampaignDto | null>(null);
  const rows = q.data?.data ?? [];

  return (
    <Card>
      <CardHeader
        title="Campaigns"
        description="Accepted = handed to Apple / Google for delivery. Opened = taps reported by the app."
        actions={
          <>
            <StubBadge show={q.data?.source === 'stub'} />
            <Checkbox
              label="Show test sends"
              checked={tests}
              onChange={(e) => setTests(e.target.checked)}
            />
          </>
        }
      />
      {q.isPending ? (
        <LoadingBlock />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState title="No broadcasts yet">Compose one, or send a test to yourself.</EmptyState>
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <tr>
                <Th>When</Th>
                <Th>Message</Th>
                <Th>Audience</Th>
                <Th>Status</Th>
                <Th className="text-right">Targeted</Th>
                <Th className="text-right">Accepted</Th>
                <Th className="text-right">Failed</Th>
                <Th className="text-right">Opened</Th>
                <Th>By</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </THead>
            <tbody>
              {rows.map((c) => {
                const st = STATUS[c.status];
                const rate = openRate(c);
                return (
                  <Tr key={c.id}>
                    <Td className="whitespace-nowrap">
                      {c.status === 'SCHEDULED'
                        ? `⏱ ${dateTime(c.scheduledFor)}`
                        : dateTime(c.sentAt ?? c.createdAt)}
                    </Td>
                    <Td className="max-w-72">
                      <p className="truncate font-semibold">{c.title}</p>
                      <p className="truncate text-caption text-ink-muted">{c.body}</p>
                      {c.link ? (
                        <p className="truncate text-caption text-ink-muted">→ {c.link}</p>
                      ) : null}
                    </Td>
                    <Td className="text-caption">
                      {c.test ? <Badge tone="outline">Test</Badge> : c.audienceLabel}
                    </Td>
                    <Td>
                      <Badge tone={st.tone} title={c.error ?? undefined}>
                        {st.label}
                      </Badge>
                    </Td>
                    <Td className="text-right tabular-nums">{c.attempted || '—'}</Td>
                    <Td className="text-right tabular-nums">{c.succeeded || '—'}</Td>
                    <Td className="text-right tabular-nums">
                      {c.failed ? <span className="text-danger">{c.failed}</span> : '—'}
                      {c.cleanedUp ? (
                        <span className="block text-caption text-ink-muted">
                          {c.cleanedUp} pruned
                        </span>
                      ) : null}
                    </Td>
                    <Td className="text-right tabular-nums">
                      {c.opened}
                      {rate !== null ? (
                        <span className="block text-caption text-ink-muted">{rate}%</span>
                      ) : null}
                    </Td>
                    <Td className="text-caption">{c.sentBy?.name ?? '—'}</Td>
                    <Td className="whitespace-nowrap">
                      {c.status === 'SCHEDULED' ? (
                        <Button size="sm" variant="ghost" onClick={() => setCancel(c)}>
                          <XCircle className="size-3.5" aria-hidden /> Cancel
                        </Button>
                      ) : null}
                      {!c.test ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Copy into the composer"
                          onClick={() =>
                            onDuplicate({
                              title: c.title,
                              body: c.body,
                              imageUrl: c.imageUrl ?? undefined,
                              link: c.link ?? undefined,
                              audience: c.audience as PushAudience,
                            })
                          }
                        >
                          <Copy className="size-3.5" aria-hidden /> Reuse
                        </Button>
                      ) : null}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </TableWrap>
      )}
      <ConfirmDialog
        open={!!cancel}
        onOpenChange={(v) => !v && setCancel(null)}
        danger
        title={`Cancel “${cancel?.title ?? ''}”?`}
        description="It will not be sent. You can reuse it later."
        confirmLabel="Cancel broadcast"
        onConfirm={async (reason) => {
          if (!cancel) return;
          await pushAdmin.cancel(cancel.id, reason);
          await qc.invalidateQueries({ queryKey: ['push'] });
        }}
      />
    </Card>
  );
}
