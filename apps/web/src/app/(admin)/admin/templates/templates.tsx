'use client';
import {
  APP_LOCALES,
  APP_LOCALE_NAMES,
  type AppLocale,
  type NotificationTemplateDto,
  placeholdersOf,
} from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { Segmented } from '@/components/ui/tabs';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/states';
import { admin } from '@/lib/api/adapter';
import { notify } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { ago, titleCase } from '@/lib/format';

/** ACCOUNT_DELETION_SCHEDULED → "Account deletion scheduled". */
const plainName = (code: string) => {
  const w = code.replace(/[._]+/g, ' ').trim().toLowerCase();
  return w.charAt(0).toUpperCase() + w.slice(1);
};

const key = (t: NotificationTemplateDto) => `${t.eventCode}:${t.channel}:${t.locale}`;

export function Templates() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['templates'], queryFn: admin.templates });
  const [sel, setSel] = useState<string | null>(null);
  const [locale, setLocale] = useState<AppLocale>('en');
  const all = useMemo(() => q.data ?? [], [q.data]);
  // One row per event × channel × language; show the chosen language only.
  const list = useMemo(() => all.filter((x) => (x.locale || 'en') === locale), [all, locale]);
  const t = list.find((x) => key(x) === sel) ?? list[0];
  const [draft, setDraft] = useState<{
    k: string;
    subject: string;
    body: string;
    active: boolean;
  } | null>(null);
  const d =
    draft && t && draft.k === key(t)
      ? draft
      : t
        ? {
            k: key(t),
            subject: t.override?.subject ?? t.defaultSubject ?? '',
            body: t.override?.body ?? t.defaultBody,
            active: t.override?.active ?? true,
          }
        : null;
  const [confirm, setConfirm] = useState(false);
  // Server placeholders are {name} (notifications/templates.ts substitute()).
  const preview =
    d && t
      ? t.variables
          .reduce((s, v) => (v === 'productName' ? s : s.replaceAll(`{${v}}`, `‹${v}›`)), d.body)
          .replaceAll('{productName}', 'DentaCarve')
      : '';
  const dir = t?.locale === 'ar' ? 'rtl' : 'ltr';
  const placeholderMismatch = (() => {
    if (!d || !t) return null;
    const want = placeholdersOf(`${t.defaultSubject ?? ''} ${t.defaultBody}`);
    const have = placeholdersOf(`${d.subject} ${d.body}`);
    const missing = want.filter((v) => !have.includes(v));
    const unknown = have.filter(
      (v) => !want.includes(v) && !t.variables.includes(v) && v !== 'productName',
    );
    return missing.length || unknown.length ? { missing, unknown } : null;
  })();
  const groups = useMemo(() => [...new Set(list.map((x) => x.eventCode.split('.')[0]!))], [list]);

  return (
    <>
      <PageHeader eyebrow="Admin console · Configuration" title="Notification templates" />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          label="Language"
          value={locale}
          onChange={(l) => {
            setLocale(l);
            setSel(null);
            setDraft(null);
          }}
          options={APP_LOCALES.map((l) => ({ value: l, label: APP_LOCALE_NAMES[l].native }))}
        />
        <p className="text-caption text-on-dark-muted-gradient">
          Each user gets the version in the language they chose in the app; missing ones fall back
          to English.
        </p>
      </div>
      {q.isPending ? (
        <LoadingBlock rows={8} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : list.length === 0 || !t || !d ? (
        <EmptyState title="No templates" />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)]">
          <Card className="h-max max-h-[75vh] overflow-auto p-3 md:p-3">
            <nav aria-label="Templates">
              {groups.map((g) => (
                <div key={g} className="mb-2">
                  <p className="px-2 py-1 text-caption font-semibold tracking-wide text-ink-muted uppercase">
                    {titleCase(g)}
                  </p>
                  <ul>
                    {list
                      .filter((x) => x.eventCode.startsWith(`${g}.`) || x.eventCode === g)
                      .map((x) => (
                        <li key={key(x)}>
                          <button
                            type="button"
                            aria-current={key(x) === key(t)}
                            onClick={() => setSel(key(x))}
                            className={cn(
                              'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-small',
                              key(x) === key(t)
                                ? 'bg-lime-200 font-semibold'
                                : 'hover:bg-surface-raised',
                            )}
                          >
                            <span className="truncate" title={x.description}>
                              {plainName(x.eventCode)}
                            </span>
                            <Badge
                              tone={
                                x.override ? (x.override.active ? 'lime' : 'neutral') : 'outline'
                              }
                            >
                              {x.channel.toLowerCase().replace('_', '-')}
                            </Badge>
                          </button>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </nav>
          </Card>
          <Card>
            <CardHeader
              title={plainName(t.eventCode)}
              description={`${t.description} · ${titleCase(t.channel)} · ${t.locale} · code ${t.eventCode}`}
              actions={
                <label className="flex items-center gap-2 text-small">
                  <Switch
                    checked={d.active}
                    onCheckedChange={(v) => setDraft({ ...d, active: v })}
                    label="Send this notification"
                  />
                  {d.active ? 'On' : 'Off'}
                </label>
              }
            />
            <div className="flex flex-col gap-3">
              {t.channel !== 'PUSH' && t.channel !== 'IN_APP' ? (
                <Field label="Subject" htmlFor="tp-sub">
                  <Input
                    id="tp-sub"
                    dir={dir}
                    lang={t.locale}
                    value={d.subject}
                    onChange={(e) => setDraft({ ...d, subject: e.target.value })}
                  />
                </Field>
              ) : null}
              <Field
                label="Body"
                htmlFor="tp-body"
                hint={`Variables: ${['productName', ...t.variables].map((v) => `{${v}}`).join(' ')}`}
              >
                <Textarea
                  id="tp-body"
                  dir={dir}
                  lang={t.locale}
                  className="min-h-40"
                  value={d.body}
                  onChange={(e) => setDraft({ ...d, body: e.target.value })}
                  maxLength={4000}
                />
              </Field>
              <div className="rounded-card bg-surface-raised p-3">
                <p className="mb-1 text-caption font-semibold text-ink-muted">Preview</p>
                <p className="text-small whitespace-pre-wrap" dir={dir} lang={t.locale}>
                  {preview}
                </p>
              </div>
              {placeholderMismatch ? (
                <p
                  role="alert"
                  className="rounded-card bg-warning-bg p-2 text-caption text-warning"
                >
                  Placeholders differ from the default text.
                  {placeholderMismatch.missing.length
                    ? ` Missing: ${placeholderMismatch.missing.map((v) => `{${v}}`).join(' ')}.`
                    : ''}
                  {placeholderMismatch.unknown.length
                    ? ` Unknown (will show as typed): ${placeholderMismatch.unknown.map((v) => `{${v}}`).join(' ')}.`
                    : ''}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-caption text-ink-muted">
                  {t.override
                    ? `Customised v${t.override.version} · ${ago(t.override.updatedAt)}`
                    : 'Using the default text.'}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    onClick={() =>
                      setDraft({
                        k: key(t),
                        subject: t.defaultSubject ?? '',
                        body: t.defaultBody,
                        active: true,
                      })
                    }
                  >
                    Restore default text
                  </Button>
                  <Button onClick={() => setConfirm(true)} disabled={!d.body.trim()}>
                    Save
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Save ${t ? plainName(t.eventCode) : 'template'}`}
        description={
          d?.active
            ? 'Used for every new notification of this kind.'
            : 'This notification will no longer be sent on this channel.'
        }
        confirmLabel="Save template"
        onConfirm={async (reason) => {
          if (!t || !d) return;
          await admin.putTemplate(
            t.eventCode,
            {
              channel: t.channel as 'EMAIL',
              locale: (t.locale || 'en') as AppLocale,
              subject: d.subject || undefined,
              body: d.body,
              active: d.active,
            },
            reason,
          );
          notify(null, 'Template saved');
          setDraft(null);
          await qc.invalidateQueries({ queryKey: ['templates'] });
        }}
      />
    </>
  );
}
