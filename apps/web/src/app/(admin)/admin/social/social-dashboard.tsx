'use client';
/** Our own social media accounts: connect, publish, schedule, answer comments. */
import { SOCIAL_INFO, SOCIAL_PLATFORMS } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { ErrorState, LoadingBlock } from '@/components/ui/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Accounts } from './accounts';
import { Comments } from './comments';
import { Composer } from './composer';
import { Posts } from './posts';
import { SOCIAL, social } from './social-api';

export function SocialDashboard({
  connected,
  error,
}: {
  connected: string | null;
  error: string | null;
}) {
  const [tab, setTab] = useState('accounts');
  const q = useQuery({ queryKey: [...SOCIAL, 'accounts'], queryFn: social.accounts });
  const done = SOCIAL_PLATFORMS.find((p) => p === connected);

  return (
    <>
      <PageHeader eyebrow="Admin console · Marketing" title="Social media" />
      {error ? (
        <p
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-card bg-danger-bg px-4 py-3 text-small text-danger"
        >
          <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error.slice(0, 300)}
        </p>
      ) : done ? (
        <p
          role="status"
          className="mb-5 flex items-start gap-2.5 rounded-card bg-success-bg px-4 py-3 text-small text-success"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          {SOCIAL_INFO[done].name} is connected.
        </p>
      ) : null}
      {q.isPending ? (
        <LoadingBlock />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList label="Social media sections" className="mb-5">
            <TabsTrigger value="accounts">Accounts</TabsTrigger>
            <TabsTrigger value="compose">New post</TabsTrigger>
            <TabsTrigger value="posts">Posts</TabsTrigger>
            <TabsTrigger value="comments">Comments</TabsTrigger>
          </TabsList>
          <TabsContent value="accounts">
            <Accounts accounts={q.data} />
          </TabsContent>
          <TabsContent value="compose">
            <Composer accounts={q.data} onDone={() => setTab('posts')} />
          </TabsContent>
          <TabsContent value="posts">
            <Posts />
          </TabsContent>
          <TabsContent value="comments">
            <Comments accounts={q.data} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}
