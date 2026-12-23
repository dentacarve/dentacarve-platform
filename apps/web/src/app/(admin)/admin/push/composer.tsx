'use client';
/** Broadcast composer (the earlier app broadcast-form.tsx): audience → reach preview → test to me → send / schedule. */
import {
  PushBroadcastRequestSchema,
  type PushAudienceKind,
  type PushBroadcastRequest,
  type PushTargetOption,
} from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Search, Send, Smartphone } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Select, Textarea } from '@/components/ui/field';
import { errorMessage } from '@/components/ui/states';
import { Segmented } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import { DESTINATIONS, type Draft, fromRequest, toRequest } from './draft';
import { pushAdmin } from './push-api';

const KINDS: { value: PushAudienceKind; label: string }[] = [
  { value: 'all', label: 'Everyone' },
  { value: 'customers', label: 'Customers' },
  { value: 'designers', label: 'Designers' },
  { value: 'staff', label: 'Staff' },
  { value: 'org', label: 'One organisation' },
  { value: 'user', label: 'One user' },
];

function useDebounced<T>(v: T, ms = 400): T {
  const [x, setX] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setX(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return x;
}

export function Composer({
  initial,
  onSent,
}: {
  initial?: Partial<PushBroadcastRequest>;
  onSent: () => void;
}) {
  const qc = useQueryClient();
  const [d, setD] = useState<Draft>(() => fromRequest(initial));
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const [confirm, setConfirm] = useState(false);
  const [testing, setTesting] = useState(false);

  const req = useMemo(() => toRequest(d), [d]);
  const parsed = PushBroadcastRequestSchema.safeParse(req);
  const issues = parsed.success
    ? []
    : parsed.error.issues.map((i) => `${i.path.join('.') || 'form'}: ${i.message}`);
  const needsTarget = (d.kind === 'org' || d.kind === 'user') && !d.target;
  const noPlatform = !d.ios && !d.android;
  const audience = useDebounced(req.audience);
  const audienceOk = !needsTarget && !noPlatform;

  const reach = useQuery({
    queryKey: ['push', 'preview', audience],
    queryFn: () => pushAdmin.preview(audience),
    enabled: audienceOk,
    retry: false,
  });

  // Without a time the request would mean "send now".
  const needsTime = d.when === 'later' && !d.scheduledFor;
  const canSend =
    parsed.success &&
    !needsTime &&
    audienceOk &&
    (reach.data?.devices ?? 0) > 0 &&
    !reach.isFetching;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <Card>
        <CardHeader
          title="New broadcast"
          description="Goes to every matching device. Users who switched push off in their settings are skipped."
        />
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="Title"
            htmlFor="p-title"
            hint={`${d.title.length}/100`}
            className="md:col-span-2"
          >
            <Input
              id="p-title"
              maxLength={100}
              value={d.title}
              onChange={(e) => set({ title: e.target.value })}
              placeholder="New: 2-hour express crowns"
            />
          </Field>
          <Field
            label="Message"
            htmlFor="p-body"
            hint={`${d.body.length}/500`}
            className="md:col-span-2"
          >
            <Textarea
              id="p-body"
              maxLength={500}
              className="min-h-20"
              value={d.body}
              onChange={(e) => set({ body: e.target.value })}
            />
          </Field>
          <Field label="Image (optional)" htmlFor="p-img" hint="https URL, 2:1 works best">
            <Input
              id="p-img"
              type="url"
              value={d.imageUrl}
              onChange={(e) => set({ imageUrl: e.target.value })}
              placeholder="https://…"
            />
          </Field>
          <Field label="When tapped, open" htmlFor="p-dest">
            <Select
              id="p-dest"
              value={d.destination}
              onChange={(e) => set({ destination: e.target.value })}
            >
              {DESTINATIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Field>
          {d.destination === 'custom' ? (
            <Field
              label="Custom link"
              htmlFor="p-link"
              hint="/app/cases/<id>, dentacarve://… or an https page"
              className="md:col-span-2"
            >
              <Input
                id="p-link"
                value={d.customLink}
                onChange={(e) => set({ customLink: e.target.value })}
              />
            </Field>
          ) : null}
        </div>

        <h3 className="mt-6 mb-2 font-heading text-body font-semibold">Audience</h3>
        <div role="radiogroup" aria-label="Audience" className="flex flex-wrap gap-1.5">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              role="radio"
              aria-checked={d.kind === k.value}
              onClick={() => set({ kind: k.value, target: null })}
              className={cn(
                'rounded-pill border px-3 py-1.5 text-small font-semibold',
                d.kind === k.value
                  ? 'border-primary bg-primary text-on-primary'
                  : 'border-border bg-surface-raised text-ink-muted hover:text-ink',
              )}
            >
              {k.label}
            </button>
          ))}
        </div>
        {d.kind === 'org' || d.kind === 'user' ? (
          <TargetPicker kind={d.kind} value={d.target} onChange={(target) => set({ target })} />
        ) : null}

        <details className="mt-4 rounded-card border border-border bg-surface-raised p-3">
          <summary className="cursor-pointer text-small font-semibold">
            Refine (platform, app version, language, activity)
          </summary>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="flex items-center gap-4 md:col-span-2">
              <Checkbox
                label="iOS"
                checked={d.ios}
                onChange={(e) => set({ ios: e.target.checked })}
              />
              <Checkbox
                label="Android"
                checked={d.android}
                onChange={(e) => set({ android: e.target.checked })}
              />
              {noPlatform ? (
                <span className="text-caption text-danger">Pick at least one</span>
              ) : null}
            </div>
            <Field label="App version from" htmlFor="p-vmin" hint="e.g. 1.4 (inclusive)">
              <Input
                id="p-vmin"
                value={d.minAppVersion}
                onChange={(e) => set({ minAppVersion: e.target.value })}
              />
            </Field>
            <Field label="App version up to" htmlFor="p-vmax" hint="e.g. 1.6.2 (inclusive)">
              <Input
                id="p-vmax"
                value={d.maxAppVersion}
                onChange={(e) => set({ maxAppVersion: e.target.value })}
              />
            </Field>
            <Field label="Languages" htmlFor="p-loc" hint="Comma-separated, e.g. en, hi">
              <Input
                id="p-loc"
                value={d.locales}
                onChange={(e) => set({ locales: e.target.value })}
              />
            </Field>
            <Field label="Active in the app" htmlFor="p-act">
              <Select
                id="p-act"
                value={d.activeWithinDays}
                onChange={(e) => set({ activeWithinDays: e.target.value })}
              >
                <option value="">Any time</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
              </Select>
            </Field>
          </div>
        </details>

        <div className="mt-4 rounded-card bg-mint-100/60 px-4 py-3 text-small" aria-live="polite">
          {!audienceOk ? (
            <span className="text-ink-muted">
              {needsTarget ? 'Choose who to send to.' : 'Pick a platform.'}
            </span>
          ) : reach.isFetching ? (
            <span className="text-ink-muted">Counting devices…</span>
          ) : reach.isError ? (
            <span className="text-danger">{errorMessage(reach.error)}</span>
          ) : reach.data ? (
            <span>
              Reaches <strong>{reach.data.devices}</strong> device(s) of{' '}
              <strong>{reach.data.users}</strong> user(s) · iOS {reach.data.ios} · Android{' '}
              {reach.data.android}
              {reach.data.optedOut ? ` · ${reach.data.optedOut} opted out` : ''}
            </span>
          ) : null}
        </div>

        <h3 className="mt-6 mb-2 font-heading text-body font-semibold">When</h3>
        <div className="flex flex-wrap items-end gap-3">
          <Segmented
            label="When to send"
            value={d.when}
            onChange={(when) => set({ when })}
            options={[
              { value: 'now', label: 'Send now' },
              { value: 'later', label: 'Schedule' },
            ]}
          />
          {d.when === 'later' ? (
            <Field label="Send at (your time)" htmlFor="p-at">
              <Input
                id="p-at"
                type="datetime-local"
                value={d.scheduledFor}
                onChange={(e) => set({ scheduledFor: e.target.value })}
              />
            </Field>
          ) : null}
        </div>

        {needsTime ? (
          <p className="mt-2 text-caption text-ink-muted">Pick the day and time to send it.</p>
        ) : null}

        {issues.length && (d.title || d.body) ? (
          <ul
            role="alert"
            className="mt-4 rounded-md bg-danger-bg px-3 py-2 text-small text-danger"
          >
            {issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        ) : null}

        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            loading={testing}
            onClick={async () => {
              setTesting(true);
              try {
                await pushAdmin.test({
                  title: d.title.trim() || undefined,
                  body: d.body.trim() || undefined,
                  imageUrl: req.imageUrl,
                  link: req.link,
                });
                toast.success('Test sent to your devices');
                await qc.invalidateQueries({ queryKey: ['push'] });
              } catch (e) {
                toast.error('Test push failed', { description: errorMessage(e) });
              } finally {
                setTesting(false);
              }
            }}
          >
            <Smartphone className="size-4" aria-hidden /> Send test to me
          </Button>
          <Button disabled={!canSend} onClick={() => setConfirm(true)}>
            <Send className="size-4" aria-hidden />
            {d.when === 'later' ? 'Schedule' : `Send to ${reach.data?.devices ?? 0} devices`}
          </Button>
        </div>
      </Card>

      <LockScreenPreview title={d.title} body={d.body} imageUrl={d.imageUrl} />

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        requireReason={false}
        title={d.when === 'later' ? 'Schedule this broadcast?' : 'Send this broadcast now?'}
        description={
          d.when === 'later' && d.scheduledFor
            ? `It goes out ${new Date(d.scheduledFor).toLocaleString()} to whoever matches then (about ${reach.data?.devices ?? 0} devices today). You can cancel it until then.`
            : `${reach.data?.devices ?? 0} devices will get it right away. A push cannot be recalled.`
        }
        confirmLabel={d.when === 'later' ? 'Schedule' : 'Send'}
        onConfirm={async () => {
          const r = await pushAdmin.broadcast(req);
          const c = r.campaign;
          if (c?.status === 'SCHEDULED') toast.success('Broadcast scheduled');
          else
            toast.success('Broadcast sent', {
              description: c ? `${c.succeeded} accepted · ${c.failed} failed` : undefined,
            });
          await qc.invalidateQueries({ queryKey: ['push'] });
          setD(fromRequest());
          onSent();
        }}
      />
    </div>
  );
}

function TargetPicker({
  kind,
  value,
  onChange,
}: {
  kind: 'org' | 'user';
  value: PushTargetOption | null;
  onChange: (v: PushTargetOption | null) => void;
}) {
  const [q, setQ] = useState('');
  const term = useDebounced(q.trim(), 300);
  const results = useQuery({
    queryKey: ['push', 'targets', kind, term],
    queryFn: () => (kind === 'org' ? pushAdmin.orgs(term) : pushAdmin.users(term)),
    enabled: term.length >= 2 && !value,
  });
  if (value)
    return (
      <div className="mt-3 flex items-center gap-2 text-small">
        <Badge tone="dark">{value.label}</Badge>
        <span className="text-ink-muted">{value.devices} device(s)</span>
        <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
          Change
        </Button>
      </div>
    );
  return (
    <div className="mt-3">
      <div className="relative">
        <Search className="absolute top-3 left-3.5 size-4 text-ink-muted" aria-hidden />
        <Input
          aria-label={kind === 'org' ? 'Search organisations' : 'Search users'}
          className="pl-9"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={kind === 'org' ? 'Clinic or lab name' : 'Name, e-mail or phone'}
        />
      </div>
      {results.data?.length ? (
        <ul className="mt-2 divide-y divide-border rounded-card border border-border bg-surface-raised">
          {results.data.map((o) => (
            <li key={o.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-small hover:bg-card"
                onClick={() => onChange(o)}
              >
                <span>
                  <span className="font-semibold">{o.label}</span>
                  {o.hint ? <span className="ml-2 text-ink-muted">{o.hint}</span> : null}
                </span>
                <Badge tone={o.devices ? 'success' : 'neutral'}>{o.devices} device(s)</Badge>
              </button>
            </li>
          ))}
        </ul>
      ) : term.length >= 2 && results.isSuccess ? (
        <p className="mt-2 text-caption text-ink-muted">No matches.</p>
      ) : null}
    </div>
  );
}

function LockScreenPreview({
  title,
  body,
  imageUrl,
}: {
  title: string;
  body: string;
  imageUrl: string;
}) {
  return (
    <Card className="self-start bg-primary text-on-dark">
      <p className="mb-3 text-caption text-on-dark-muted-gradient">Lock-screen preview</p>
      <div className="rounded-[18px] bg-white/90 p-3 text-ink shadow-card">
        <div className="mb-1 flex items-center gap-2 text-caption text-ink-muted">
          <span className="flex size-5 items-center justify-center rounded-md bg-teal-700 text-aqua-300">
            <Bell className="size-3" aria-hidden />
          </span>
          DentaCarve · now
        </div>
        <p className="text-small font-semibold">{title || 'Notification title'}</p>
        <p className="line-clamp-4 text-small">{body || 'Your message appears here.'}</p>
        {/^https:\/\//.test(imageUrl) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt="" className="mt-2 max-h-40 w-full rounded-md object-cover" />
        ) : null}
      </div>
      <p className="mt-3 text-caption text-on-dark-muted-gradient">
        iOS truncates the title around 50 characters and the message after about 4 lines.
      </p>
    </Card>
  );
}
