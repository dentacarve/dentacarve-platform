'use client';
import {
  SOCIAL_INFO,
  type SocialAccountDto,
  type SocialCommentDto,
  type SocialPlatform,
} from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Textarea } from '@/components/ui/field';
import { EmptyState, ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { dateTime } from '@/lib/format';
import { SOCIAL, social } from './social-api';

export function Comments({ accounts }: { accounts: SocialAccountDto[] }) {
  const ready = accounts.filter((a) => a.status === 'CONNECTED').map((a) => a.platform);
  const [chosen, setChosen] = useState<SocialPlatform | null>(null);
  const [paidOk, setPaidOk] = useState(false);
  const platform = chosen && ready.includes(chosen) ? chosen : ready[0];
  const paid = platform ? SOCIAL_INFO[platform].paidReads : false;
  const q = useQuery({
    queryKey: [...SOCIAL, 'comments', platform],
    queryFn: () => social.comments(platform!),
    enabled: Boolean(platform) && (!paid || paidOk),
    staleTime: 60_000,
    refetchOnWindowFocus: !paid,
  });

  return (
    <Card>
      <CardHeader
        title="Comments"
        description="From your latest posts, read live from each platform."
        actions={
          platform && (!paid || paidOk) ? (
            <Button
              size="sm"
              variant="secondary"
              loading={q.isFetching}
              onClick={() => q.refetch()}
            >
              Check for new
            </Button>
          ) : undefined
        }
      />
      {!platform ? (
        <EmptyState title="No account is connected yet">
          Connect at least one platform in Accounts first.
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 pb-4" role="group" aria-label="Platform">
            {ready.map((p) => (
              <Button
                key={p}
                size="sm"
                variant={p === platform ? 'primary' : 'secondary'}
                aria-pressed={p === platform}
                onClick={() => setChosen(p)}
              >
                {SOCIAL_INFO[p].name}
              </Button>
            ))}
          </div>
          {paid && !paidOk ? (
            <EmptyState
              title={`${SOCIAL_INFO[platform].name} charges for reading`}
              action={<Button onClick={() => setPaidOk(true)}>Load mentions</Button>}
            >
              About $0.005 for each one loaded, up to 20 at a time.
            </EmptyState>
          ) : q.isPending ? (
            <LoadingBlock />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : q.data.length === 0 ? (
            <EmptyState title="No comments yet" />
          ) : (
            <ul className="divide-y divide-border/70">
              {q.data.map((c) => (
                <CommentRow key={c.id} c={c} />
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}

function CommentRow({ c }: { c: SocialCommentDto }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-small font-semibold">{c.author}</span>
        {c.createdAt ? (
          <span className="text-caption text-ink-muted">{dateTime(c.createdAt)}</span>
        ) : null}
        {c.answered ? <Badge tone="success">Answered</Badge> : null}
      </div>
      <p className="mt-1 text-small whitespace-pre-line">{c.text}</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button size="sm" variant="ghost" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          Reply
        </Button>
        {c.postUrl ? (
          <a
            href={c.postUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="max-w-full truncate text-caption text-ink-muted underline-offset-4 hover:underline"
          >
            {c.postText ? `On: ${c.postText.slice(0, 80)}` : 'Open the post'}
          </a>
        ) : null}
      </div>
      {open ? (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <Textarea
            aria-label={`Reply to ${c.author}`}
            rows={2}
            maxLength={c.platform === 'X' ? 280 : 2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Button
            loading={busy}
            disabled={!text.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await social.reply({ platform: c.platform, replyTo: c.replyTo, text });
                qc.setQueryData<SocialCommentDto[]>([...SOCIAL, 'comments', c.platform], (l) =>
                  l?.map((x) => (x.id === c.id ? { ...x, answered: true } : x)),
                );
                setText('');
                setOpen(false);
                toast.success('Reply published');
              } catch (e) {
                toast.error(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Publish reply
          </Button>
        </div>
      ) : null}
    </li>
  );
}
