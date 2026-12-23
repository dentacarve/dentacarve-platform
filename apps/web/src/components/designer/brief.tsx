'use client';
/**
 * Designer workbench panels fed by GET /v1/designer/cases/:id/brief:
 * assignment + SLA countdown, the doctor's uploads (scans, attachments,
 * comment, voice notes), Rx with labels, doctor approval, change requests,
 * drafts and the final files. De-identified: case ID only (FR-026).
 */
import {
  type BriefFile,
  type DesignPart,
  type DesignerCaseBrief,
  DesignerCaseBriefSchema,
  type DoctorApprovalStatus,
} from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { Download, FileText, Mic, Play, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, Meter } from '@/components/ui/card';
import { errorMessage } from '@/components/ui/states';
import { isStubId } from '@/lib/api/adapter';
import { api, browserUrl } from '@/lib/api/client';
import { useNow } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { bytes } from '@/lib/format';
import { fmt, useFormat, useT } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/messages';

export function useDesignerBrief(caseId: string) {
  return useQuery({
    queryKey: ['designer-brief', caseId],
    queryFn: () =>
      api.http.request<DesignerCaseBrief>(
        'GET',
        `/v1/designer/cases/${encodeURIComponent(caseId)}/brief`,
        { schema: DesignerCaseBriefSchema },
      ),
    enabled: !isStubId(caseId),
    refetchInterval: 60_000,
    retry: false,
  });
}

type Wb = Messages['designer']['workbench'];

export function fileLabel(f: BriefFile, t: Wb): string {
  const part = f.part as DesignPart | null;
  const base =
    part && part !== 'other'
      ? t.parts[part]
      : ((t.kinds as Record<string, string>)[f.kind] ?? f.kind);
  return f.teeth.length ? `${base} · ${f.teeth.join(', ')}` : base;
}

async function openFile(fileId: string): Promise<string | null> {
  try {
    const l = await api.files.downloadLink(fileId);
    return browserUrl(l.url);
  } catch (e) {
    toast.error(errorMessage(e));
    return null;
  }
}

export function FileRows({ files, empty }: { files: BriefFile[]; empty?: string }) {
  const d = useT('designer');
  if (!files.length) return <p className="text-small text-ink-muted">{empty ?? d.common.none}</p>;
  return (
    <ul className="flex flex-col divide-y divide-border">
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-3 py-2">
          <span className="flex size-8 flex-none items-center justify-center rounded-md bg-lime-200">
            <FileText className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-small font-semibold">{fileLabel(f, d.workbench)}</p>
            <p className="truncate text-caption text-ink-muted">
              {f.displayName} · {bytes(f.sizeBytes)}
            </p>
          </div>
          {f.kind === 'VOICE_NOTE' ? (
            <VoiceNote file={f} compact />
          ) : (
            <Button
              variant="secondary"
              size="iconSm"
              aria-label={fmt(d.common.download, { name: fileLabel(f, d.workbench) })}
              onClick={async () => {
                const url = await openFile(f.id);
                if (url) window.location.assign(url);
              }}
            >
              <Download className="size-4" />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Voice note: fetches a short-lived link on demand, then plays it inline. */
export function VoiceNote({ file, compact = false }: { file: BriefFile; compact?: boolean }) {
  const t = useT('designer').brief;
  const [src, setSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const secs = file.durationSeconds;
  if (src)
    return (
      <audio
        controls
        autoPlay
        src={src}
        className={cn('h-9', compact ? 'w-48' : 'w-full')}
        aria-label={t.voiceNoteLabel}
      />
    );
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={loading}
      onClick={async () => {
        setLoading(true);
        setSrc(await openFile(file.id));
        setLoading(false);
      }}
    >
      <Play className="size-3.5 rtl:-scale-x-100" aria-hidden /> {t.play}
      {secs != null
        ? ` · ${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}`
        : ''}
    </Button>
  );
}

/** h:mm:ss left (or overdue) on the SLA clock, ticking every second. */
export function SlaCountdown({ sla }: { sla: DesignerCaseBrief['sla'] }) {
  const now = useNow(1000);
  const t = useT('designer').brief;
  const f = useFormat();
  if (!sla.dueAt) return <span className="text-small text-ink-muted">{t.noSla}</span>;
  const ms = new Date(sla.dueAt).getTime() - now;
  const over = ms < 0;
  const s = Math.floor(Math.abs(ms) / 1000);
  const txt = `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  const leftPct = Math.max(0, Math.min(100, (ms / (sla.tierMinutes * 60_000)) * 100));
  return (
    <div>
      <p className="text-caption text-ink-muted">
        {sla.paused ? t.clockPaused : over ? t.overdueBy : t.dueIn} · {sla.tierName}
      </p>
      <p
        className={cn(
          'font-heading text-h-3 font-bold tabular-nums',
          over ? 'text-danger' : leftPct < 25 ? 'text-warning' : 'text-ink',
        )}
        aria-live="off"
      >
        {txt}
      </p>
      <p className="text-caption text-ink-muted">{fmt(t.dueAt, { date: f.dateTime(sla.dueAt) })}</p>
    </div>
  );
}

export function AssignmentCard({ brief }: { brief: DesignerCaseBrief }) {
  const a = brief.assignment;
  const t = useT('designer').brief;
  const f = useFormat();
  const how =
    a.how === 'CLAIM' || a.how === 'NEXT_CASE'
      ? t.howClaim
      : a.how === 'SKILL_CAPACITY' || a.how === 'ROUND_ROBIN'
        ? t.howAuto
        : a.how
          ? t.howOps
          : null;
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          {a.assignedToMe ? (
            <Badge tone="limeStrong">
              <UserCheck className="me-1 inline size-3.5" aria-hidden />
              {t.assignedToYou}
            </Badge>
          ) : (
            <Badge tone="outline">{t.notAssignedToYou}</Badge>
          )}
          <p className="mt-2 text-small text-ink-muted">
            {how}
            {a.assignedAt ? ` · ${f.dateTime(a.assignedAt)}` : ''}
          </p>
        </div>
        <SlaCountdown sla={brief.sla} />
      </div>
      <div className="mt-4">
        <p className="mb-1 text-caption text-ink-muted">
          {fmt(t.yourLoad, { active: a.myActiveCases, max: a.myMaxActiveCases })}
        </p>
        <Meter value={a.myActiveCases} max={a.myMaxActiveCases} label={t.loadMeter} />
      </div>
    </Card>
  );
}

export function DoctorInputCard({ brief }: { brief: DesignerCaseBrief }) {
  const d = brief.doctorUploads;
  const t = useT('designer').brief;
  const f = useFormat();
  return (
    <Card>
      <CardHeader
        title={t.fromDoctor}
        description={fmt(t.fromDoctorDescription, { reference: brief.reference })}
      />
      <div className="flex flex-col gap-4">
        <section>
          <h3 className="mb-1 text-caption font-semibold tracking-wide text-ink-muted uppercase">
            {t.doctorComment}
          </h3>
          {brief.intakeNote ? (
            <p className="rounded-md bg-lime-200 px-3 py-2 text-small whitespace-pre-wrap">
              {brief.intakeNote}
            </p>
          ) : (
            <p className="text-small text-ink-muted">{t.noComment}</p>
          )}
        </section>
        <section>
          <h3 className="mb-1 flex items-center gap-1.5 text-caption font-semibold tracking-wide text-ink-muted uppercase">
            <Mic className="size-3.5" aria-hidden /> {fmt(t.voiceNotes, { n: d.voiceNotes.length })}
          </h3>
          {d.voiceNotes.length === 0 ? (
            <p className="text-small text-ink-muted">{t.noVoiceNotes}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {d.voiceNotes.map((v) => (
                <li key={v.id} className="flex flex-col gap-1">
                  <span className="text-caption text-ink-muted">{f.dateTime(v.createdAt)}</span>
                  <VoiceNote file={v} />
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h3 className="mb-1 text-caption font-semibold tracking-wide text-ink-muted uppercase">
            {fmt(t.scans, { n: d.scans.length })}
          </h3>
          <FileRows files={d.scans} empty={t.noScans} />
        </section>
        <section>
          <h3 className="mb-1 text-caption font-semibold tracking-wide text-ink-muted uppercase">
            {fmt(t.otherAttachments, { n: d.attachments.length })}
          </h3>
          <FileRows files={d.attachments} empty={t.noAttachments} />
        </section>
      </div>
    </Card>
  );
}

export function RxCard({ brief }: { brief: DesignerCaseBrief }) {
  const t = useT('designer').brief;
  return (
    <Card>
      <CardHeader title={t.rx} description={brief.caseTypeName} />
      {brief.rxAnswers.length === 0 ? (
        <p className="text-small text-ink-muted">{t.noRx}</p>
      ) : (
        <dl className="divide-y divide-border">
          {brief.rxAnswers.map((a) => (
            <div key={a.key} className="flex justify-between gap-4 py-2 text-small">
              <dt className="text-ink-muted">{a.label}</dt>
              <dd className="text-end font-semibold whitespace-pre-wrap text-ink">{a.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}

const APPROVAL_TONE: Record<DoctorApprovalStatus, BadgeTone> = {
  NOT_SENT: 'neutral',
  AWAITING_DOCTOR: 'warning',
  CHANGES_REQUESTED: 'danger',
  APPROVED: 'success',
};

export function ApprovalCard({ brief }: { brief: DesignerCaseBrief }) {
  const a = brief.approval;
  const t = useT('designer').brief;
  const f = useFormat();
  return (
    <Card>
      <CardHeader title={t.doctorApproval} />
      <Badge tone={APPROVAL_TONE[a.status]}>{t.approval[a.status]}</Badge>
      {a.status === 'APPROVED' ? (
        <p className="mt-2 text-small text-ink-muted">
          {fmt(t.approvedLine, {
            n: a.versionNumber ?? '',
            date: f.dateTime(a.approvedAt),
            payment: a.paid
              ? fmt(t.paidReleased, { date: f.dateTime(a.releasedAt) })
              : t.awaitingPayment,
          })}
        </p>
      ) : null}
    </Card>
  );
}

export function ChangeRequestsCard({ brief }: { brief: DesignerCaseBrief }) {
  const list = [...brief.changeRequests].reverse();
  const t = useT('designer').brief;
  const f = useFormat();
  return (
    <Card>
      <CardHeader
        title={t.changeRequests}
        description={list.length ? fmt(t.fromDoctorCount, { n: list.length }) : undefined}
      />
      {list.length === 0 ? (
        <p className="text-small text-ink-muted">{t.noChanges}</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {list.map((r) => (
            <li key={r.id} className="rounded-card border border-border p-3">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <span className="text-small font-semibold">
                  {fmt(t.onDraft, { n: r.versionNumber })}
                </span>
                <Badge tone={r.resolvedAt ? 'success' : 'warning'}>
                  {r.resolvedAt ? t.answered : t.openStatus}
                </Badge>
              </div>
              {r.categories.length ? (
                <p className="mb-1 flex flex-wrap gap-1">
                  {r.categories.map((c) => (
                    <Badge key={c} tone="outline">
                      {c.toLowerCase().replace(/_/g, ' ')}
                    </Badge>
                  ))}
                </p>
              ) : null}
              <p className="text-small whitespace-pre-wrap">{r.comment}</p>
              {r.comments.map((c) => (
                <p
                  key={c.id}
                  className={cn(
                    'mt-2 rounded-md px-3 py-1.5 text-small',
                    c.fromDoctor ? 'bg-lime-200' : 'bg-surface-raised',
                  )}
                >
                  {c.body}
                </p>
              ))}
              {r.voiceNotes.map((v) => (
                <div key={v.id} className="mt-2">
                  <VoiceNote file={v} />
                </div>
              ))}
              {r.attachments.length ? (
                <div className="mt-2">
                  <FileRows files={r.attachments} />
                </div>
              ) : null}
              <p className="mt-1 text-caption text-ink-muted">
                {f.dateTime(r.createdAt)}
                {r.dueAt ? ` · ${fmt(t.revisionDue, { date: f.dateTime(r.dueAt) })}` : ''}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function DraftsCard({ brief }: { brief: DesignerCaseBrief }) {
  const drafts = [...brief.drafts].reverse();
  const t = useT('designer').brief;
  const f = useFormat();
  return (
    <Card>
      <CardHeader title={t.myUploads} />
      {drafts.length === 0 ? (
        <p className="text-small text-ink-muted">{t.noDrafts}</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {drafts.map((d) => (
            <li key={d.id}>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="text-small font-semibold">{fmt(t.draftN, { n: d.number })}</span>
                <Badge tone={d.status === 'APPROVED' ? 'success' : 'outline'}>
                  {(t.draftStatus as Record<string, string>)[d.status] ?? d.status}
                </Badge>
                {d.aiUsed ? <Badge tone="lime">{t.aiDraftUsed}</Badge> : null}
                <span className="text-caption text-ink-muted">{f.dateTime(d.submittedAt)}</span>
              </div>
              {d.notes ? <p className="mb-1 text-small text-ink-muted">{d.notes}</p> : null}
              <FileRows files={d.files} empty={t.noFiles} />
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function FinalFilesCard({ brief }: { brief: DesignerCaseBrief }) {
  const f = brief.final;
  const t = useT('designer').brief;
  return (
    <Card>
      <CardHeader
        title={t.finalFiles}
        description={
          f.versionNumber
            ? fmt(brief.approval.paid ? t.finalReleased : t.finalLocked, { n: f.versionNumber })
            : t.finalUnset
        }
      />
      {f.versionNumber ? (
        <div className="flex flex-col gap-3">
          <div>
            <h3 className="mb-1 text-caption font-semibold tracking-wide text-ink-muted uppercase">
              {t.finalHtml}
            </h3>
            <FileRows files={f.html ? [f.html] : []} empty={t.noHtml} />
          </div>
          <div>
            <h3 className="mb-1 text-caption font-semibold tracking-wide text-ink-muted uppercase">
              {t.finalStl}
            </h3>
            <FileRows files={f.stl} empty={t.noStl} />
          </div>
        </div>
      ) : (
        <p className="text-small text-ink-muted">{t.nothingApproved}</p>
      )}
    </Card>
  );
}
