'use client';
import { SOCIAL_INFO, type SocialPostDto, type SocialTargetDto } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { EmptyState, ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { dateTime } from '@/lib/format';
import { SOCIAL, social } from './social-api';

const STATUS: Record<
  SocialPostDto['status'] | SocialTargetDto['status'],
  { label: string; tone: BadgeTone }
> = {
  SCHEDULED: { label: 'Scheduled', tone: 'mint' },
  WAITING: { label: 'Waiting', tone: 'mint' },
  PUBLISHING: { label: 'Sending', tone: 'warning' },
  PUBLISHED: { label: 'Published', tone: 'success' },
  PARTIAL: { label: 'Partly published', tone: 'warning' },
  FAILED: { label: 'Failed', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};
type Ask =
  | { kind: 'cancel'; post: SocialPostDto }
  | { kind: 'retry'; post: SocialPostDto; target: SocialTargetDto };

export function Posts() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: [...SOCIAL, 'posts'],
    queryFn: social.posts,
    refetchInterval: (s) => (s.state.data?.some((p) => p.status === 'PUBLISHING') ? 5_000 : 60_000),
  });
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const reload = () => qc.invalidateQueries({ queryKey: [...SOCIAL, 'posts'] });

  return (
    <Card>
      <CardHeader title="Posts" description="Posts sent from here, newest first." />
      {q.isPending ? (
        <LoadingBlock />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.data.length === 0 ? (
        <EmptyState title="Nothing posted from here yet" />
      ) : (
        <ul className="divide-y divide-border/70">
          {q.data.map((p) => (
            <li key={p.id} className="flex flex-col gap-4 py-4 sm:flex-row">
              {p.mediaUrl && p.mediaType === 'IMAGE' ? (
                // eslint-disable-next-line @next/next/no-img-element -- short-lived signed link
                <img
                  src={p.mediaUrl}
                  alt=""
                  loading="lazy"
                  className="size-24 shrink-0 rounded-md border border-border object-cover"
                />
              ) : p.mediaUrl ? (
                <video
                  src={p.mediaUrl}
                  preload="metadata"
                  className="size-24 shrink-0 rounded-md border border-border object-cover"
                />
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={STATUS[p.status].tone}>{STATUS[p.status].label}</Badge>
                  <span className="text-caption text-ink-muted">
                    {dateTime(p.scheduledFor ?? p.createdAt)}
                    {p.createdBy ? ` · ${p.createdBy}` : ''}
                  </span>
                </div>
                {p.title ? <p className="mt-2 text-small font-semibold">{p.title}</p> : null}
                {p.text ? (
                  <p className="mt-1 line-clamp-3 text-small whitespace-pre-line">{p.text}</p>
                ) : null}
                <ul className="mt-3 space-y-1.5">
                  {p.targets.map((t) => (
                    <li
                      key={t.id}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-small"
                    >
                      <span className="w-20 font-semibold">{SOCIAL_INFO[t.platform].name}</span>
                      <Badge tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Badge>
                      {t.likes !== null || t.comments !== null ? (
                        <span className="text-caption text-ink-muted">
                          {t.likes ?? 0} likes · {t.comments ?? 0} comments
                        </span>
                      ) : null}
                      {t.url ? (
                        <a
                          href={t.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-primary underline-offset-4 hover:underline"
                        >
                          Open <ExternalLink className="size-3.5" aria-hidden />
                        </a>
                      ) : null}
                      {t.status === 'FAILED' ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setAsk({ kind: 'retry', post: p, target: t })}
                        >
                          Send again
                        </Button>
                      ) : null}
                      {t.error ? (
                        <span className="basis-full text-caption text-danger">{t.error}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="shrink-0">
                {p.status === 'SCHEDULED' ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setAsk({ kind: 'cancel', post: p })}
                  >
                    Cancel
                  </Button>
                ) : p.targets.some((t) => t.status === 'PUBLISHED') ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={busy === p.id}
                    onClick={async () => {
                      setBusy(p.id);
                      try {
                        await social.refreshPost(p.id);
                        await reload();
                      } catch (e) {
                        toast.error(errorMessage(e));
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    <RefreshCw className="size-3.5" aria-hidden /> Update numbers
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!ask}
        onOpenChange={(v) => !v && setAsk(null)}
        requireReason={false}
        danger={ask?.kind === 'cancel'}
        title={
          ask?.kind === 'retry'
            ? `Send again to ${SOCIAL_INFO[ask.target.platform].name}?`
            : 'Cancel this post?'
        }
        description={
          ask?.kind === 'retry'
            ? 'First look at the page: if the post is already there, sending again would publish it twice.'
            : 'It will not be published.'
        }
        confirmLabel={ask?.kind === 'retry' ? 'Send again' : 'Cancel post'}
        onConfirm={async () => {
          if (!ask) return;
          if (ask.kind === 'retry') await social.retry(ask.post.id, ask.target.id);
          else await social.cancel(ask.post.id);
          await reload();
        }}
      />
    </Card>
  );
}
