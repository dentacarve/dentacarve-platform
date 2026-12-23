'use client';
/**
 * Designer ↔ doctor chat for one case. Polls every 4 s, marks the thread read
 * while visible, warns before sending (same @dd/shared filter the API
 * enforces), attaches images, plays voice notes, and offers the AI helpers
 * (clarify / translate) when the admin switched them on.
 */
import { type ChatMessageDto, type ChatThread, moderateChatMessage } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Flag,
  ImagePlus,
  Languages,
  ListChecks,
  Loader2,
  SendHorizontal,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/field';
import { errorMessage, ErrorState, LoadingBlock } from '@/components/ui/states';
import { api, browserUrl } from '@/lib/api/client';
import { ReportDialog } from './report-dialog';
import { cn } from '@/lib/cn';
import { fmt, useFormat, useT } from '@/lib/i18n/client';

const POLL_MS = 4_000;

function useThread(caseId: string) {
  return useQuery({
    queryKey: ['chat', caseId],
    queryFn: () => api.chat.thread(caseId),
    refetchInterval: POLL_MS,
    refetchIntervalInBackground: false,
  });
}

function Attachment({ fileId, kind }: { fileId: string; kind: 'IMAGE' | 'VOICE' }) {
  const q = useQuery({
    queryKey: ['chat-attachment', fileId],
    queryFn: () => api.chat.attachmentLink(fileId),
    staleTime: 4 * 60_000,
  });
  const t = useT('caseKit').chat;
  if (!q.data) return <div className="h-24 w-32 animate-pulse rounded-md bg-ink/5" />;
  const url = browserUrl(q.data.url);
  if (kind === 'VOICE') return <audio controls src={url} className="h-9 max-w-64" />;
  return (
    <a href={url} target="_blank" rel="noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
      <img src={url} alt={t.attachedImage} className="max-h-48 max-w-64 rounded-md object-cover" />
    </a>
  );
}

function Bubble({ m, thread, caseId }: { m: ChatMessageDto; thread: ChatThread; caseId: string }) {
  const t = useT('caseKit').chat;
  const f = useFormat();
  const [checklist, setChecklist] = useState<string[] | null>(null);
  const [translation, setTranslation] = useState<string | null>(null);
  const [busy, setBusy] = useState<'clarify' | 'translate' | null>(null);
  const [reporting, setReporting] = useState(false);
  const system = m.authorRole === 'SYSTEM';
  const canClarify = thread.ai.clarify && !m.mine && m.authorRole === 'DOCTOR' && m.body.length > 0;
  const canTranslate = thread.ai.translate && !m.mine && m.body.length > 0;

  async function run(kind: 'clarify' | 'translate') {
    setBusy(kind);
    try {
      if (kind === 'clarify') setChecklist((await api.chat.clarify(caseId, m.id)).checklist);
      else setTranslation((await api.chat.translate(caseId, m.id)).text);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  if (system)
    return (
      <p className="mx-auto max-w-md rounded-pill bg-ink/5 px-3 py-1 text-center text-caption text-ink-muted">
        {m.body}
      </p>
    );
  return (
    <div className={cn('flex flex-col gap-1', m.mine ? 'items-end' : 'items-start')}>
      <div
        className={cn(
          'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-small shadow-sm',
          m.mine
            ? 'rounded-ee-md bg-mint-200 text-ink'
            : 'rounded-es-md border border-border bg-surface-raised text-ink',
          m.blocked && 'border border-danger/40 bg-danger-bg',
        )}
      >
        {!m.mine ? (
          <p className="mb-0.5 text-caption font-semibold text-teal-700">{m.authorLabel}</p>
        ) : null}
        {m.body ? <p className="whitespace-pre-wrap break-words">{m.body}</p> : null}
        {m.attachments.length ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {m.attachments.map((a) => (
              <Attachment key={a.fileId} fileId={a.fileId} kind={a.kind} />
            ))}
          </div>
        ) : null}
        {translation ? (
          <p className="mt-2 border-t border-border pt-2 text-ink-muted italic">{translation}</p>
        ) : null}
        {checklist ? (
          <ul className="mt-2 list-disc space-y-0.5 border-t border-border pt-2 ps-4">
            {checklist.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="flex items-center gap-2 px-1 text-caption text-ink-muted">
        <span>{f.dateTime(m.createdAt)}</span>
        {m.blocked ? (
          <span className="inline-flex items-center gap-1 font-semibold text-danger">
            <ShieldAlert className="size-3.5" aria-hidden /> {t.blocked}
          </span>
        ) : m.moderation === 'WARN' ? (
          <Badge tone="warning">{t.someHidden}</Badge>
        ) : null}
        {canClarify ? (
          <button
            type="button"
            className="inline-flex items-center gap-1 font-semibold text-link hover:underline"
            onClick={() => run('clarify')}
            disabled={busy != null}
          >
            {busy === 'clarify' ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <ListChecks className="size-3.5" />
            )}
            {t.clarify}
          </button>
        ) : null}
        {canTranslate ? (
          <button
            type="button"
            className="inline-flex items-center gap-1 font-semibold text-link hover:underline"
            onClick={() => run('translate')}
            disabled={busy != null}
          >
            {busy === 'translate' ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <Languages className="size-3.5" />
            )}
            {t.translate}
          </button>
        ) : null}
        {m.mine || thread.viewer === 'admin' ? null : m.reported ? (
          <span className="inline-flex items-center gap-1 font-semibold">
            <Flag className="size-3.5" aria-hidden /> {t.reported}
          </span>
        ) : (
          <button
            type="button"
            className="inline-flex items-center gap-1 hover:text-ink hover:underline"
            onClick={() => setReporting(true)}
          >
            <Flag className="size-3.5" aria-hidden /> {t.report}
          </button>
        )}
        {reporting ? (
          <ReportDialog caseId={caseId} messageId={m.id} onClose={() => setReporting(false)} />
        ) : null}
      </div>
    </div>
  );
}

async function uploadImage(caseId: string, file: File, failed: string): Promise<string> {
  const t = await api.chat.attachmentUpload(caseId, {
    kind: 'IMAGE',
    fileName: file.name.slice(-200) || 'image.jpg',
    contentType: file.type || 'image/jpeg',
    sizeBytes: file.size,
  });
  const res = await fetch(browserUrl(t.uploadUrl), {
    method: 'PUT',
    headers: t.headers,
    body: file,
  });
  if (!res.ok) throw new Error(fmt(failed, { status: res.status }));
  return t.fileId;
}

export function CaseChat({
  caseId,
  viewer,
}: {
  caseId: string;
  viewer: 'customer' | 'designer' | 'admin';
}) {
  const qc = useQueryClient();
  const tr = useT('caseKit').chat;
  const q = useThread(caseId);
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const check = useMemo(() => moderateChatMessage(text), [text]);
  const warning =
    check.level === 'OK' ? null : check.level === 'BREACH' ? tr.warnBreach : tr.warnHidden;
  const count = q.data?.messages.length ?? 0;
  const unread = q.data?.unread ?? 0;

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count]);

  useEffect(() => {
    if (unread > 0 && viewer !== 'admin' && document.visibilityState === 'visible')
      void api.chat
        .markRead(caseId)
        .then(() => qc.invalidateQueries({ queryKey: ['chat-unread'] }))
        .catch(() => undefined);
  }, [unread, caseId, viewer, qc]);

  async function send() {
    if (!text.trim() && files.length === 0) return;
    setSending(true);
    try {
      const ids: string[] = [];
      for (const f of files) ids.push(await uploadImage(caseId, f, tr.uploadFailed));
      const r = await api.chat.send(caseId, { body: text.trim(), attachmentFileIds: ids });
      if (r.warning) (r.message.blocked ? toast.error : toast.warning)(r.warning);
      setText('');
      setFiles([]);
      qc.setQueryData<ChatThread>(['chat', caseId], (t) =>
        t ? { ...t, messages: [...t.messages, r.message] } : t,
      );
      void qc.invalidateQueries({ queryKey: ['chat', caseId] });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  if (q.isPending) return <LoadingBlock rows={3} label={tr.loading} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const t = q.data;

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-border bg-primary px-4 py-3 text-on-primary">
        <div>
          <p className="font-heading text-body font-semibold">
            {viewer === 'customer'
              ? tr.designTeam
              : viewer === 'designer'
                ? tr.doctor
                : tr.caseChat}{' '}
            · {t.reference}
          </p>
          <p className="text-caption opacity-80">{tr.about}</p>
        </div>
        {viewer === 'admin' ? <Badge tone="mint">{tr.adminView}</Badge> : null}
      </div>

      <div
        ref={listRef}
        className="flex max-h-[28rem] min-h-48 flex-col gap-3 overflow-y-auto p-4"
        aria-live="polite"
      >
        {t.messages.length === 0 ? (
          <p className="m-auto max-w-xs text-center text-small text-ink-muted">
            {t.counterpartPresent ? tr.emptyPresent : tr.emptyWaiting}
          </p>
        ) : (
          t.messages.map((m) => <Bubble key={m.id} m={m} thread={t} caseId={caseId} />)
        )}
      </div>

      {t.canSend ? (
        <div className="border-t border-border p-3">
          {warning ? (
            <p
              className={cn(
                'mb-2 flex items-start gap-2 rounded-md px-3 py-2 text-caption',
                check.level === 'BREACH'
                  ? 'bg-danger-bg text-danger'
                  : 'bg-warning-bg text-warning',
              )}
              role="alert"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {warning}
            </p>
          ) : null}
          {files.length ? (
            <div className="mb-2 flex flex-wrap gap-2">
              {files.map((f, i) => (
                <span
                  key={`${f.name}-${i}`}
                  className="inline-flex items-center gap-1 rounded-pill bg-ink/5 px-2 py-0.5 text-caption"
                >
                  {f.name}
                  <button
                    type="button"
                    aria-label={fmt(tr.remove, { name: f.name })}
                    onClick={() => setFiles((x) => x.filter((_, j) => j !== i))}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
          <div className="flex items-end gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic"
              multiple
              hidden
              onChange={(e) => {
                const picked = [...(e.target.files ?? [])].filter(
                  (f) => f.size <= 10 * 1024 * 1024,
                );
                if (picked.length < (e.target.files?.length ?? 0)) toast.error(tr.imageTooBig);
                setFiles((x) => [...x, ...picked].slice(0, 4));
                e.target.value = '';
              }}
            />
            <Button
              variant="secondary"
              size="icon"
              aria-label={tr.attachImage}
              onClick={() => fileRef.current?.click()}
              disabled={sending}
            >
              <ImagePlus className="size-4" />
            </Button>
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              placeholder={tr.placeholder}
              maxLength={4000}
              rows={1}
              className="min-h-10 flex-1 resize-none"
              aria-label={tr.message}
            />
            <Button
              variant={check.level === 'BREACH' ? 'danger' : 'primary'}
              onClick={() => void send()}
              loading={sending}
              disabled={!text.trim() && files.length === 0}
              aria-label={tr.send}
            >
              <SendHorizontal className="size-4 rtl:-scale-x-100" />
              {check.level === 'BREACH' ? tr.sendAnyway : tr.send}
            </Button>
          </div>
        </div>
      ) : (
        <p className="border-t border-border p-3 text-center text-caption text-ink-muted">
          {tr.closed}
        </p>
      )}
    </div>
  );
}
