'use client';
import { CHAT_REASON_LABELS, CHAT_REPORT_LABELS, type AdminChatMessage } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, CheckCheck, EyeOff, Flag, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/states';
import { api } from '@/lib/api/client';
import { useAction } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';

function Message({
  m,
  onReview,
  busy,
}: {
  m: AdminChatMessage;
  onReview: () => void;
  busy: boolean;
}) {
  const flagged = m.moderation !== 'OK';
  const reports = m.reports ?? [];
  const open = (flagged && !m.reviewedAt) || reports.some((r) => !r.reviewedAt);
  return (
    <li
      className={cn(
        'rounded-xl border p-3',
        m.moderation === 'BREACH' || reports.some((r) => !r.reviewedAt)
          ? 'border-danger/50 bg-danger-bg/60'
          : m.moderation === 'WARN'
            ? 'border-warning/40 bg-warning-bg/50'
            : 'border-border bg-surface-raised',
      )}
    >
      <div className="flex flex-wrap items-center gap-2 text-caption">
        <span className="font-semibold">{m.authorLabel}</span>
        <span className="text-ink-muted">{dateTime(m.createdAt)}</span>
        {m.moderation === 'BREACH' ? (
          <Badge tone="danger">
            <ShieldAlert className="size-3" aria-hidden /> BREACH
          </Badge>
        ) : m.moderation === 'WARN' ? (
          <Badge tone="warning">WARN</Badge>
        ) : null}
        {m.hiddenAt ? (
          <Badge tone="outline">
            <EyeOff className="size-3" aria-hidden /> Hidden from recipient
          </Badge>
        ) : null}
        {m.kind !== 'TEXT' ? <Badge tone="outline">{m.kind}</Badge> : null}
        <span className="ml-auto">
          {open ? (
            <Button size="sm" variant="secondary" onClick={onReview} loading={busy}>
              <CheckCheck className="size-3.5" /> Mark reviewed
            </Button>
          ) : flagged && m.reviewedAt ? (
            <span className="text-ink-muted">
              Reviewed {dateTime(m.reviewedAt)}
              {m.reviewedByName ? ` by ${m.reviewedByName}` : ''}
            </span>
          ) : null}
        </span>
      </div>
      <p className="mt-1.5 whitespace-pre-wrap break-words text-small">
        {m.originalBody ?? m.body}
      </p>
      {m.originalBody && m.originalBody !== m.body ? (
        <p className="mt-1 text-caption text-ink-muted">
          Recipient saw:{' '}
          <span className="italic">{m.hiddenAt ? '(nothing — hidden)' : m.body}</span>
        </p>
      ) : null}
      {m.attachments.length ? (
        <p className="mt-1 text-caption text-ink-muted">
          {m.attachments.length} attachment{m.attachments.length === 1 ? '' : 's'} (
          {m.attachments.map((a) => a.kind.toLowerCase()).join(', ')})
        </p>
      ) : null}
      {reports.map((r) => (
        <div
          key={r.id}
          className="mt-2 rounded-md border border-border bg-surface p-2 text-caption"
        >
          <p className="flex flex-wrap items-center gap-1.5">
            <Flag className="size-3.5 text-danger" aria-hidden />
            <span className="font-semibold">Reported: {CHAT_REPORT_LABELS[r.reason]}</span>
            <span className="text-ink-muted">
              {r.reporterName ?? 'Unknown'} · {dateTime(r.createdAt)}
              {r.reviewedAt
                ? ` · Reviewed ${dateTime(r.reviewedAt)}${r.reviewedByName ? ` by ${r.reviewedByName}` : ''}`
                : ''}
            </span>
          </p>
          {r.note ? <p className="mt-1 whitespace-pre-wrap break-words">{r.note}</p> : null}
        </div>
      ))}
      {m.moderationReasons.length || m.aiVerdict ? (
        <div className="mt-2 flex flex-wrap items-center gap-1">
          {m.moderationReasons.map((r) => (
            <Badge key={r} tone="outline">
              {CHAT_REASON_LABELS[r]}
            </Badge>
          ))}
          {m.aiVerdict ? (
            <Badge
              tone={
                m.aiVerdict.verdict === 'breach'
                  ? 'danger'
                  : m.aiVerdict.verdict === 'warn'
                    ? 'warning'
                    : 'success'
              }
            >
              <Bot className="size-3" aria-hidden /> AI: {m.aiVerdict.verdict}
              {m.aiVerdict.reasons.length ? ` (${m.aiVerdict.reasons.join(', ')})` : ''}
            </Badge>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

export function ChatThreadView({ caseId }: { caseId: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['admin-chat', caseId],
    queryFn: () => api.adminChats.thread(caseId),
    refetchInterval: 15_000,
  });
  const { run, busy } = useAction();
  const review = (ids?: string[]) =>
    run(
      ids ? `review-${ids[0]}` : 'review-all',
      async () => {
        const r = await api.adminChats.review(caseId, ids);
        qc.setQueryData(['admin-chat', caseId], r);
        return r;
      },
      { success: 'Marked reviewed', invalidate: [['admin-chats']] },
    );

  const s = q.data?.summary;
  return (
    <>
      <PageHeader
        back={{ href: '/admin/chats', label: 'All chats' }}
        title={s ? `Chat · ${s.reference}` : 'Chat'}
        actions={
          s ? (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/admin/cases/${caseId}`}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                Open case
              </Link>
              {s.unreviewed ? (
                <Button size="sm" onClick={() => review()} loading={busy === 'review-all'}>
                  <CheckCheck className="size-3.5" /> Mark all reviewed ({s.unreviewed})
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />
      {q.isPending ? (
        <LoadingBlock />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
          <Card>
            <CardHeader
              title="Messages"
              description="Unmasked text as typed. Users cannot delete messages."
            />
            {q.data.messages.length === 0 ? (
              <EmptyState title="No messages yet" />
            ) : (
              <ul className="flex flex-col gap-2">
                {q.data.messages.map((m) => (
                  <Message
                    key={m.id}
                    m={m}
                    onReview={() => review([m.id])}
                    busy={busy === `review-${m.id}`}
                  />
                ))}
              </ul>
            )}
          </Card>
          <Card className="h-fit">
            <CardHeader title="Summary" />
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-small">
              <dt className="text-ink-muted">Customer</dt>
              <dd>{s?.organizationName ?? '—'}</dd>
              <dt className="text-ink-muted">Designer</dt>
              <dd>{s?.designerName ?? 'Unassigned'}</dd>
              <dt className="text-ink-muted">Designer strikes</dt>
              <dd>
                {s?.designerStrikes != null ? (
                  <Badge
                    tone={
                      s.designerStrikes >= 3 ? 'danger' : s.designerStrikes ? 'warning' : 'success'
                    }
                  >
                    {s.designerStrikes}
                  </Badge>
                ) : (
                  '—'
                )}
              </dd>
              <dt className="text-ink-muted">Messages</dt>
              <dd className="tabular-nums">{s?.messages}</dd>
              <dt className="text-ink-muted">Breaches</dt>
              <dd className="tabular-nums">{s?.breaches}</dd>
              <dt className="text-ink-muted">Warnings</dt>
              <dd className="tabular-nums">{s?.warnings}</dd>
              <dt className="text-ink-muted">Reported</dt>
              <dd className="tabular-nums">{s?.reports ?? 0}</dd>
              <dt className="text-ink-muted">To review</dt>
              <dd className="tabular-nums">{s?.unreviewed}</dd>
            </dl>
          </Card>
        </div>
      )}
    </>
  );
}
