'use client';
/**
 * Review loop timeline — Draft 1, Draft 2, Draft 3… for one case. Each entry:
 * the designer's files and notes, the doctor's change request (categories,
 * comment, photos, voice notes, pins), status and times, and the HTML 3D file
 * (viewable / downloadable while the draft awaits approval; the printable STLs
 * stay locked until approval + payment). Used on the customer case page and
 * the designer workbench.
 */
import { type DraftAttachment, type DraftEntry, type DraftStatus } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, FileBox, FileText, ImageIcon, Lock, MapPin, Mic } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { api, browserUrl } from '@/lib/api/client';
import { downloadUrl } from '@/lib/customer/api';
import { formatFileSize } from '@/lib/customer/logic';
import { cn } from '@/lib/cn';
import { fmt, plural, useFormat, useLocale, useT } from '@/lib/i18n/client';
import { DesignHtmlButtons } from './design-html';

export type DraftViewer = 'customer' | 'designer' | 'admin';

export const draftsQueryKey = (caseId: string) => ['drafts', caseId] as const;

const TONE: Record<DraftStatus, BadgeTone> = {
  IN_QC: 'neutral',
  SUBMITTED: 'mint',
  CHANGES_REQUESTED: 'warning',
  APPROVED: 'success',
  REPLACED: 'outline',
};

function attachmentKind(a: DraftAttachment): 'image' | 'voice' | 'file' {
  if (a.kind === 'VOICE_NOTE' || a.contentType?.startsWith('audio/')) return 'voice';
  if (a.kind === 'PHOTO' || a.contentType?.startsWith('image/')) return 'image';
  return 'file';
}

export function DraftHistory({ caseId, viewer }: { caseId: string; viewer: DraftViewer }) {
  const q = useQuery({
    queryKey: draftsQueryKey(caseId),
    queryFn: () => api.cases.drafts(caseId),
    staleTime: 20_000,
    refetchInterval: 60_000,
  });
  const doctor = viewer === 'customer';
  const t = useT('caseKit').drafts;
  return (
    <Card>
      <CardHeader title={t.title} description={doctor ? t.descDoctor : t.descStaff} />
      {q.isPending ? (
        <LoadingBlock rows={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data.entries.length ? (
        <p className="text-small text-ink-muted">{doctor ? t.noneDoctor : t.noneStaff}</p>
      ) : (
        <ol className="relative flex flex-col gap-5 border-s-2 border-border ps-5">
          {[...q.data.entries].reverse().map((e) => (
            <DraftItem
              key={e.versionId}
              e={e}
              caseId={caseId}
              reference={q.data.reference}
              doctor={doctor}
            />
          ))}
        </ol>
      )}
    </Card>
  );
}

function DraftItem({
  e,
  caseId,
  reference,
  doctor,
}: {
  e: DraftEntry;
  caseId: string;
  reference: string;
  doctor: boolean;
}) {
  const t = useT('caseKit').drafts;
  const f = useFormat();
  const locale = useLocale();
  const dateTime = f.dateTime;
  const label = fmt(t.draftN, { n: e.number });
  const statusLabel = (doctor ? t.statusDoctor : t.statusStaff)[e.status] ?? e.statusLabel;
  const when = e.readyAt ?? e.submittedAt;
  return (
    <li className="relative" data-testid={`draft-${e.number}`}>
      <span
        aria-hidden
        className={cn(
          'absolute top-1.5 -start-[27px] size-3 rounded-pill border-2 border-surface',
          e.status === 'APPROVED'
            ? 'bg-success'
            : e.status === 'CHANGES_REQUESTED'
              ? 'bg-warning-icon'
              : e.isLatest
                ? 'bg-aqua-400'
                : 'bg-border',
        )}
      />
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-heading text-body font-semibold text-primary">{label}</h3>
        <Badge tone={TONE[e.status]}>{statusLabel}</Badge>
        {e.isLatest ? <Badge tone="outline">{t.latest}</Badge> : null}
        <span className="text-caption text-ink-muted">
          {[e.designerName, when ? dateTime(when) : null].filter(Boolean).join(' · ')}
        </span>
      </div>

      {e.designerNotes ? (
        <div className="mt-2 rounded-md bg-card p-3">
          <p className="text-caption font-bold text-success">{t.designerNotes}</p>
          <p className="mt-0.5 text-small whitespace-pre-wrap text-ink">{e.designerNotes}</p>
        </div>
      ) : null}

      {e.canDownloadHtml ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <DesignHtmlButtons
            caseId={caseId}
            versionId={e.versionId}
            title={`${reference} · ${label}`}
          />
          {e.html?.source === 'DESIGNER' ? (
            <span className="text-caption text-ink-muted">{t.exocadFile}</span>
          ) : null}
        </div>
      ) : null}

      {e.files.length ? (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {e.files.map((f) => (
            <li
              key={f.id}
              className="flex items-center gap-2 rounded-card border border-border bg-surface-raised px-3 py-2 text-small"
            >
              <FileBox className="size-4 flex-none text-ink-muted" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-ink">{f.displayName}</span>
              {f.locked ? (
                <span className="inline-flex items-center gap-1 text-caption text-ink-muted">
                  <Lock className="size-3" aria-hidden /> {doctor ? t.afterPayment : t.locked}
                </span>
              ) : (
                <span className="text-caption text-ink-muted">{formatFileSize(f.sizeBytes)}</span>
              )}
            </li>
          ))}
        </ul>
      ) : null}

      {e.changeRequest ? (
        <div className="mt-3 rounded-md bg-warning-bg/60 p-3">
          <p className="text-caption font-bold text-warning">
            {doctor
              ? t.yourChangeRequest
              : e.changeRequest.requestedByName
                ? fmt(t.changeRequestFrom, { name: e.changeRequest.requestedByName })
                : t.changeRequest}{' '}
            · {dateTime(e.changeRequest.requestedAt)}
          </p>
          {e.changeRequest.categories.length ? (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {e.changeRequest.categories.map((c) => (
                <Badge key={c.code} tone="warning">
                  {c.label}
                </Badge>
              ))}
            </div>
          ) : null}
          <p className="mt-1.5 text-small whitespace-pre-wrap text-ink">
            {e.changeRequest.comment}
          </p>
          {e.changeRequest.pins ? (
            <p className="mt-1 inline-flex items-center gap-1 text-caption text-ink-muted">
              <MapPin className="size-3" aria-hidden />{' '}
              {plural(locale, e.changeRequest.pins, t.pins)}
            </p>
          ) : null}
          {e.changeRequest.attachments.length ? (
            <ul className="mt-2 flex flex-col gap-2">
              {e.changeRequest.attachments.map((a) => (
                <Attachment key={a.fileId} a={a} />
              ))}
            </ul>
          ) : null}
          {e.changeRequest.resolvedAt ? (
            <p className="mt-1.5 text-caption text-success">
              {fmt(t.nextSent, { date: dateTime(e.changeRequest.resolvedAt) })}
            </p>
          ) : null}
        </div>
      ) : null}

      {e.approval ? (
        <p className="mt-3 inline-flex items-center gap-1.5 text-small font-semibold text-success">
          <CheckCircle2 className="size-4" aria-hidden />{' '}
          {fmt(t.approved, { date: dateTime(e.approval.approvedAt) })}
          {!doctor && e.approval.approverName
            ? fmt(t.approvedBy, { name: e.approval.approverName })
            : ''}
        </p>
      ) : null}
    </li>
  );
}

function Attachment({ a }: { a: DraftAttachment }) {
  const t = useT('caseKit').drafts;
  const kind = attachmentKind(a);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function load(download: boolean) {
    setBusy(true);
    try {
      const link = await api.files.downloadLink(a.fileId);
      if (download) downloadUrl(link.url, link.fileName ?? a.displayName);
      else setUrl(browserUrl(link.url));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  if (url && kind === 'voice')
    return (
      <li>
        <audio controls src={url} className="h-9 w-full max-w-sm" aria-label={t.voiceNote} />
      </li>
    );
  if (url && kind === 'image')
    return (
      <li>
        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
        <img src={url} alt={a.displayName} className="max-h-64 rounded-md border border-border" />
      </li>
    );
  const Icon = kind === 'image' ? ImageIcon : kind === 'voice' ? Mic : FileText;
  return (
    <li>
      <button
        type="button"
        disabled={busy}
        onClick={() => void load(kind === 'file')}
        className="inline-flex items-center gap-2 rounded-pill border border-border bg-surface-raised px-3 py-1.5 text-small font-semibold text-ink hover:bg-mint-200 disabled:opacity-60"
      >
        <Icon className="size-4" aria-hidden />
        {kind === 'voice'
          ? t.playVoice
          : kind === 'image'
            ? fmt(t.show, { name: a.displayName })
            : a.displayName}
        <span className="font-normal text-ink-muted">{formatFileSize(a.sizeBytes)}</span>
      </button>
    </li>
  );
}
