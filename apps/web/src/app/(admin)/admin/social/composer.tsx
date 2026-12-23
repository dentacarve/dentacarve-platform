'use client';
import { NetworkError } from '@dd/api-client';
import {
  hasLink,
  SOCIAL_INFO,
  SOCIAL_TITLE_MAX,
  type SocialAccountDto,
  type SocialPlatform,
  socialIssue,
  socialTextLength,
} from '@dd/shared';
import { useQueryClient } from '@tanstack/react-query';
import { ImagePlus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Textarea } from '@/components/ui/field';
import { EmptyState, errorMessage } from '@/components/ui/states';
import { dateTime } from '@/lib/format';
import { type PickedMedia, pickMedia } from './media';
import { SOCIAL, social } from './social-api';

export function Composer({
  accounts,
  onDone,
}: {
  accounts: SocialAccountDto[];
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const ready = accounts.filter((a) => a.status === 'CONNECTED').map((a) => a.platform);
  const [picked, setPicked] = useState<SocialPlatform[]>([]);
  const [text, setText] = useState('');
  const [title, setTitle] = useState('');
  const [media, setMedia] = useState<PickedMedia | null>(null);
  const [later, setLater] = useState(false);
  const [at, setAt] = useState('');
  const [ask, setAsk] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  /** Already uploaded for this file, so trying again does not upload twice. */
  const uploaded = useRef<{ file: Blob; key: string } | null>(null);
  useEffect(() => () => void (media && URL.revokeObjectURL(media.url)), [media]);

  const issues = picked.map((p) => ({ p, issue: socialIssue(p, { text, title, media }) }));
  const started = Boolean(text.trim() || media);
  const ok = picked.length > 0 && issues.every((i) => !i.issue) && (!later || at !== '');
  const names = picked.map((p) => SOCIAL_INFO[p].name).join(', ');

  if (ready.length === 0)
    return (
      <Card>
        <EmptyState title="No account is connected yet">
          Connect at least one platform in Accounts first.
        </EmptyState>
      </Card>
    );

  return (
    <Card>
      <CardHeader title="New post" description="Write once, publish to every platform you tick." />
      <div>
        <fieldset>
          <legend className="mb-2 text-small font-semibold">Where</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {accounts.map((a) => (
              <Checkbox
                key={a.platform}
                label={SOCIAL_INFO[a.platform].name}
                disabled={!ready.includes(a.platform)}
                checked={picked.includes(a.platform)}
                onChange={(e) =>
                  setPicked((l) =>
                    e.target.checked ? [...l, a.platform] : l.filter((x) => x !== a.platform),
                  )
                }
              />
            ))}
          </div>
        </fieldset>

        {picked.includes('YOUTUBE') ? (
          <Field label="YouTube title" htmlFor="sp-title" className="mt-4">
            <Input
              id="sp-title"
              value={title}
              maxLength={SOCIAL_TITLE_MAX}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
        ) : null}
        <Field
          label="Text"
          htmlFor="sp-text"
          className="mt-4"
          hint={
            picked.length
              ? picked
                  .map(
                    (p) =>
                      `${SOCIAL_INFO[p].name} ${socialTextLength(p, text)}/${SOCIAL_INFO[p].maxText}`,
                  )
                  .join(' · ')
              : undefined
          }
        >
          <Textarea
            id="sp-text"
            rows={6}
            maxLength={5000}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </Field>

        <div className="mt-4">
          <input
            ref={input}
            type="file"
            accept="image/*,video/mp4,video/quicktime"
            className="sr-only"
            aria-label="Picture or video"
            tabIndex={-1}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                setMedia(await pickMedia(f));
              } catch (err) {
                toast.error(errorMessage(err));
              }
            }}
          />
          {media ? (
            <div className="relative inline-block">
              {media.type === 'IMAGE' ? (
                // eslint-disable-next-line @next/next/no-img-element -- local preview, not a remote image
                <img
                  src={media.url}
                  alt="Chosen picture"
                  className="max-h-64 rounded-card border border-border"
                />
              ) : (
                <video
                  src={media.url}
                  controls
                  className="max-h-64 rounded-card border border-border"
                />
              )}
              <Button
                size="iconSm"
                variant="secondary"
                className="absolute top-2 right-2"
                aria-label="Remove"
                onClick={() => setMedia(null)}
              >
                <X className="size-4" aria-hidden />
              </Button>
            </div>
          ) : (
            <Button variant="secondary" onClick={() => input.current?.click()}>
              <ImagePlus className="size-4" aria-hidden /> Add a picture or video
            </Button>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-4">
          <Checkbox
            label="Publish later"
            checked={later}
            onChange={(e) => setLater(e.target.checked)}
          />
          {later ? (
            <Field label="Date and time (your time)" htmlFor="sp-at">
              <Input
                id="sp-at"
                type="datetime-local"
                value={at}
                onChange={(e) => setAt(e.target.value)}
              />
            </Field>
          ) : null}
        </div>

        {picked.includes('X') ? (
          <p className="mt-4 text-caption text-ink-muted">
            X charges about{' '}
            {hasLink(text) ? '$0.20 for this post, because it has a link' : '$0.015 for this post'}.
          </p>
        ) : null}
        {started && issues.some((i) => i.issue) ? (
          <ul
            role="alert"
            className="mt-4 rounded-md bg-danger-bg px-3 py-2 text-small text-danger"
          >
            {[...new Set(issues.flatMap((i) => (i.issue ? [i.issue] : [])))].map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        ) : null}
        <div className="mt-6 flex justify-end">
          <Button disabled={!ok} onClick={() => setAsk(true)}>
            {later ? 'Schedule' : 'Publish now'}
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={ask}
        onOpenChange={setAsk}
        requireReason={false}
        title={later ? 'Schedule this post?' : 'Publish this post now?'}
        description={
          later
            ? `It goes to ${names} on ${at ? dateTime(new Date(at).toISOString()) : ''}. You can cancel it until then.`
            : `Everyone can see it on ${names} straight away.`
        }
        confirmLabel={later ? 'Schedule' : 'Publish'}
        onConfirm={async () => {
          let mediaKey: string | null = null;
          if (media) {
            if (uploaded.current?.file !== media.file)
              uploaded.current = {
                file: media.file,
                key: await social.upload(media.file, media.contentType),
              };
            mediaKey = uploaded.current.key;
          }
          const r = await social
            .create({
              text,
              title: picked.includes('YOUTUBE') ? title.trim() : null,
              mediaKey,
              platforms: picked,
              scheduledFor: later ? new Date(at).toISOString() : null,
            })
            .catch((e: unknown) => {
              // A blind second try could publish the same post twice.
              if (e instanceof NetworkError)
                throw new Error(
                  'No answer from the server. The post may have gone out: check Posts before you send again.',
                );
              throw e;
            });
          await qc.invalidateQueries({ queryKey: [...SOCIAL, 'posts'] });
          if (r.status === 'PUBLISHED') toast.success('Published');
          else if (r.status === 'SCHEDULED') toast.success('Scheduled');
          else if (r.status === 'PUBLISHING')
            toast.success('Sending. This can take a few minutes.');
          else toast.error('Not every platform took it. See the details in Posts.');
          onDone();
        }}
      />
    </Card>
  );
}
