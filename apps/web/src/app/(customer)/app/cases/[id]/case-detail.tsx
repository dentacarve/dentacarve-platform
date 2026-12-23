'use client';
import { isApiError } from '@dd/api-client';
import type { CaseDetail, InputSlot } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import {
  Download,
  Eye,
  FileBox,
  Hourglass,
  Lock,
  MessageSquareText,
  Send,
  Sparkles,
  Timer,
  Upload,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { CaseStatusBadge, IntakeBadge, Row, Timeline } from '@/components/customer/bits';
import { SlotDropzone, useUploads } from '@/components/customer/scan-uploader';
import { RxSummary } from '@/components/domain/rx-summary';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/field';
import { ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { api } from '@/lib/api/client';
import { useNow } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { downloadUrl, useCase, useCaseTypes, useInvalidateCase } from '@/lib/customer/api';
import { filesUnlocked, formatFileSize, OUTPUT_KINDS } from '@/lib/customer/logic';
import { useCaseLabels } from '@/lib/i18n/case-labels';
import { fmt, useFormat, useLocale, useT } from '@/lib/i18n/client';
import { SITE } from '@/lib/site';
import { ScanQualityPanel } from '@/components/customer/scan-quality-panel';
import { DraftHistory } from '@/components/case/draft-history';
import { CaseChat } from '@/components/chat/case-chat';
import { caseActivityLabel, REVIEW_ATTACHMENT_SLOT } from '@dd/shared';

export function CaseDetailView({ id }: { id: string }) {
  const now = useNow(15_000);
  const t = useT('portal');
  const back = { href: '/app/cases', label: t.meta.cases };
  const caseQ = useCase(id, { poll: 30_000 });
  const c = caseQ.data;
  if (caseQ.isPending)
    return (
      <>
        <PageHeader title={t.meta.case} back={back} />
        <Card className="relative">
          <LoadingBlock rows={8} />
        </Card>
      </>
    );
  if (caseQ.isError || !c)
    return (
      <>
        <PageHeader title={t.meta.case} back={back} />
        <Card className="relative">
          <ErrorState
            error={caseQ.error}
            onRetry={() => caseQ.refetch()}
            title={
              isApiError(caseQ.error) && caseQ.error.status === 404
                ? t.detail.notFound
                : t.detail.loadFailed
            }
          />
        </Card>
      </>
    );
  return <Loaded c={c} now={now} />;
}

function Loaded({ c, now }: { c: CaseDetail; now: number }) {
  const t = useT('portal');
  const d = t.detail;
  const L = useCaseLabels();
  const f = useFormat();
  const locale = useLocale();
  const latest = c.designVersions.at(-1);
  const sla = L.sla(c.slaDueAt, c.status, now);
  const released = filesUnlocked(c.status);
  const inputs = c.files.filter(
    (f) =>
      !OUTPUT_KINDS.has(f.kind) &&
      f.kind !== 'PREVIEW_GLB' &&
      f.kind !== 'DESIGN_HTML' &&
      !f.designVersionId &&
      f.slot !== REVIEW_ATTACHMENT_SLOT,
  );
  const outputs = c.files.filter((f) => OUTPUT_KINDS.has(f.kind));
  const can = (a: string) => c.allowedActions.includes(a);

  return (
    <>
      <PageHeader
        back={{ href: '/app/cases', label: t.meta.cases }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {c.reference} · {L.caseType(c.caseTypeCode, c.caseTypeName)}{' '}
            {c.teeth.length ? L.teethShort(c.teeth) : ''}
            {c.tierCode === 'RUSH' ? <Badge tone="rush">{L.tier('RUSH')}</Badge> : null}
            <CaseStatusBadge status={c.status} label={c.statusLabel} />
            <IntakeBadge channel={c.intakeChannel} />
          </span>
        }
      />
      <div className="relative grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="flex min-w-0 flex-col gap-6">
          <NextStep c={c} />
          {released ? (
            <FinalFiles c={c} />
          ) : outputs.length ? (
            <LockedFiles names={outputs.map((o) => o.displayName)} />
          ) : null}
          {c.status === 'ON_HOLD' && can('upload') ? <OnHoldUpload c={c} /> : null}
          {c.status === 'DRAFT' || c.status === 'ON_HOLD' ? (
            <ScanQualityPanel caseId={c.id} />
          ) : null}
          {c.designVersions.length ? <DraftHistory caseId={c.id} viewer="customer" /> : null}
          {c.status !== 'DRAFT' && c.status !== 'CANCELLED' ? (
            <section id="chat" aria-label={d.chatLabel}>
              <CaseChat caseId={c.id} viewer="customer" />
            </section>
          ) : null}
          <Notes c={c} />
          <Card>
            <CardHeader title={d.prescription} />
            <RxSummary rx={c.rx} caseTypeCode={c.caseTypeCode} />
          </Card>
          {inputs.length ? (
            <Card>
              <CardHeader title={d.yourScans} description={d.yourScansDesc} />
              <ul className="divide-y divide-border">
                {inputs.map((file) => (
                  <li key={file.id} className="flex items-center gap-3 py-2.5 text-small">
                    <FileBox className="size-4 flex-none text-ink-muted" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{file.displayName}</span>
                    <span className="text-ink-muted">{formatFileSize(file.sizeBytes)}</span>
                    <Badge
                      tone={
                        file.uploadStatus === 'COMPLETED' || file.uploadStatus === 'VERIFIED'
                          ? 'success'
                          : 'neutral'
                      }
                    >
                      {(d.upload as Record<string, string>)[file.uploadStatus] ??
                        file.uploadStatus.toLowerCase()}
                    </Badge>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title={d.summary} />
            <Row label={d.turnaround} value={L.tier(c.tierCode, c.tierName)} />
            <Row
              label={d.due}
              value={
                <span className="inline-flex items-center gap-1.5">
                  <Timer className="size-3.5 text-ink-muted" aria-hidden />
                  {c.slaDueAt ? f.dateTime(c.slaDueAt) : '—'}
                </span>
              }
            />
            {sla.label ? (
              <Row
                label={d.sla}
                value={
                  <span
                    className={cn(
                      sla.tone === 'danger'
                        ? 'text-danger'
                        : sla.tone === 'warning'
                          ? 'text-warning'
                          : '',
                    )}
                  >
                    {sla.label}
                  </span>
                }
              />
            ) : null}
            <Row label={d.teeth} value={L.teeth(c.teeth)} />
            <Row
              label={d.price}
              value={
                c.coveredByCredits
                  ? d.coveredByCredits
                  : c.teeth.length > 1
                    ? fmt(d.units, { price: L.price(c.amountMinor, c.currency), n: c.teeth.length })
                    : L.price(c.amountMinor, c.currency)
              }
            />
            <Row
              label={d.files}
              value={
                released ? (
                  d.released
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <Lock className="size-3.5 text-ink-muted" aria-hidden /> {d.unlockAfterPayment}
                  </span>
                )
              }
            />
            {c.patientReference ? <Row label={d.patientRef} value={c.patientReference} /> : null}
            {latest ? <Row label={d.design} value={`v${latest.number}`} /> : null}
          </Card>
          <Card>
            <CardHeader title={d.status} />
            <Timeline events={c.timeline} />
          </Card>
          {c.activity.length ? (
            <Card>
              <CardHeader title={d.activity} />
              <ul className="flex flex-col gap-2 text-small">
                {c.activity
                  .slice(-8)
                  .reverse()
                  .map((a, i) => (
                    <li key={i}>
                      <span className="text-ink">
                        {caseActivityLabel(a.action, locale) ?? a.summary}
                      </span>
                      <span className="block text-caption text-ink-muted">
                        {a.actorName ? `${a.actorName} · ` : ''}
                        {f.dateTime(a.at)}
                      </span>
                    </li>
                  ))}
              </ul>
            </Card>
          ) : null}
          {can('cancel') ? <CancelCase c={c} /> : null}
        </div>
      </div>
    </>
  );
}

function NextStep({ c }: { c: CaseDetail }) {
  const d = useT('portal').detail;
  const L = useCaseLabels();
  const latest = c.designVersions.at(-1);
  const released = filesUnlocked(c.status);
  if (c.status === 'PREVIEW_READY' && latest)
    return (
      <section className="flex flex-wrap items-center gap-4 rounded-card-lg bg-dark-card p-6 text-on-dark shadow-card">
        <span className="flex size-11 items-center justify-center rounded-pill bg-teal-600 text-on-accent">
          <Eye className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-h-3 font-semibold">
            {fmt(latest.number > 1 ? d.revisedDraftReady : d.draftReady, { n: latest.number })}
          </h2>
          <p className="text-small text-on-dark-muted-gradient">{d.draftReadyBody}</p>
        </div>
        <Link
          href={`/app/cases/${c.id}/review`}
          className={cn(buttonVariants({ size: 'lg' }), 'no-underline hover:text-on-accent')}
        >
          <Eye className="size-4" aria-hidden /> {d.viewDesign}
        </Link>
      </section>
    );
  if (c.status === 'AWAITING_PAYMENT')
    return (
      <section className="flex flex-wrap items-center gap-4 rounded-card-lg bg-dark-card p-6 text-on-dark shadow-card">
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-h-3 font-semibold">{d.payTitle}</h2>
          <p className="text-small text-on-dark-muted-gradient">{d.payBody}</p>
        </div>
        <Link
          href={`/app/cases/${c.id}/pay`}
          className={cn(buttonVariants({ size: 'lg' }), 'no-underline hover:text-on-accent')}
        >
          {fmt(d.payAmount, { amount: L.price(c.amountMinor, c.currency) })}
        </Link>
      </section>
    );
  if (c.status === 'PAYMENT_VERIFICATION')
    return (
      <Card className="flex flex-wrap items-center gap-4">
        <Hourglass className="size-6 text-warning-icon" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-h-3 font-semibold text-primary">{d.verifyingTitle}</h2>
          <p className="text-small text-ink-muted">{d.verifyingBody}</p>
        </div>
        {c.openPayment ? (
          <Link
            href={`/app/payments/${c.openPayment.id}?case=${c.id}`}
            className={cn(buttonVariants({ variant: 'secondary' }), 'no-underline')}
          >
            {d.viewPaymentStatus}
          </Link>
        ) : null}
      </Card>
    );
  if (c.status === 'PAID')
    return (
      <Card className="flex items-center gap-3" role="status">
        <Sparkles className="size-5 text-success" aria-hidden />{' '}
        <span className="text-small">{d.paidUnlocking}</span>
      </Card>
    );
  if (c.status === 'DRAFT')
    return (
      <Card className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-h-3 font-semibold text-primary">{d.draftTitle}</h2>
          <p className="text-small text-ink-muted">{d.draftBody}</p>
        </div>
        <Link
          href={`/app/new?draft=${c.id}`}
          className={cn(buttonVariants(), 'no-underline hover:text-on-accent')}
        >
          {d.continueOrder}
        </Link>
      </Card>
    );
  if (c.coveredByCredits && released)
    return (
      <Card className="flex items-center gap-3">
        <Sparkles className="size-5 text-success" aria-hidden />{' '}
        <span className="text-small">{d.paidWithCredits}</span>
      </Card>
    );
  return null;
}

function FinalFiles({ c }: { c: CaseDetail }) {
  const d = useT('portal').detail;
  const bundle = useQuery({
    queryKey: ['bundle', c.id],
    queryFn: () => api.cases.bundle(c.id),
    staleTime: 60_000,
  });
  return (
    <Card id="files">
      <CardHeader
        title={d.finalFiles}
        description={d.finalFilesDesc}
        actions={
          bundle.data?.files.length ? (
            <Button
              onClick={async () => {
                // Fresh links, then one download per file (browsers allow a short burst).
                const b = await api.cases.bundle(c.id).catch((e) => {
                  toast.error(errorMessage(e));
                  return null;
                });
                b?.files.forEach((f, i) =>
                  setTimeout(() => downloadUrl(f.url, f.displayName), i * 400),
                );
              }}
            >
              <Download className="size-4" aria-hidden /> {d.downloadAll}
            </Button>
          ) : null
        }
      />
      {bundle.isPending ? (
        <LoadingBlock rows={3} />
      ) : bundle.isError ? (
        <ErrorState error={bundle.error} onRetry={() => bundle.refetch()} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {bundle.data.files.map((f) => (
            <li key={f.fileId}>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const link = await api.files.downloadLink(f.fileId);
                    downloadUrl(link.url, link.fileName ?? f.displayName);
                  } catch (e) {
                    toast.error(errorMessage(e));
                  }
                }}
                className="flex w-full items-center gap-3 rounded-card border border-border bg-surface-raised p-3.5 text-start hover:bg-mint-200"
                aria-label={fmt(d.downloadFile, {
                  name: f.displayName,
                  size: formatFileSize(f.sizeBytes),
                })}
              >
                <FileBox className="size-5 flex-none text-success" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-small font-semibold text-ink">
                    {f.displayName}
                  </span>
                  <span className="text-caption text-ink-muted">{formatFileSize(f.sizeBytes)}</span>
                </span>
                <Download className="size-4 text-teal-700" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function LockedFiles({ names }: { names: string[] }) {
  const d = useT('portal').detail;
  return (
    <Card>
      <CardHeader
        title={d.bundle}
        actions={
          <span className="inline-flex items-center gap-1.5 text-small text-ink-muted">
            <Lock className="size-3.5" aria-hidden /> {d.bundleLocked}
          </span>
        }
      />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {names.map((n) => (
          <li
            key={n}
            className="flex items-start justify-between gap-2 rounded-card border border-border bg-card p-3.5 text-small text-ink"
          >
            <span className="min-w-0 break-words">{n}</span>
            <span className="text-ink-muted">{d.locked}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function OnHoldUpload({ c }: { c: CaseDetail }) {
  const d = useT('portal').detail;
  const types = useCaseTypes();
  const uploads = useUploads();
  const invalidate = useInvalidateCase();
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState('');
  const ct = types.data?.find((t) => t.code === c.caseTypeCode);
  const slots: InputSlot[] = (ct?.inputs ?? []).filter((s) => !s.kinds.includes('PHOTO'));
  const fallback: InputSlot[] = [
    {
      code: 'attachment',
      label: d.extraFiles,
      kinds: ['SCAN_ARCH'],
      required: false,
      extensions: ['stl', 'ply', 'obj', 'zip', 'dcm'],
      maxFiles: 4,
    },
  ];
  const hold = [...c.timeline].reverse().find((t) => t.toStatus === 'ON_HOLD');
  const anyDone = uploads.items.some((u) => u.state === 'done');
  return (
    <Card className="border-danger/30">
      <CardHeader title={d.infoNeeded} description={hold?.note ?? d.infoNeededDesc} />
      <Field label={d.yourAnswer} htmlFor="hold-answer" className="mb-5">
        <Textarea
          id="hold-answer"
          rows={3}
          value={answer}
          placeholder={d.answerPlaceholder}
          onChange={(e) => setAnswer(e.target.value)}
        />
      </Field>
      <div className="flex flex-col gap-5">
        {(slots.length ? slots : fallback).map((s) => (
          <SlotDropzone
            key={s.code}
            slot={{ ...s, maxFiles: Math.max(1, s.maxFiles) }}
            items={uploads.items.filter((u) => u.slot === s.code)}
            uploads={uploads}
            onFiles={(files) => uploads.add(c.id, s, files)}
          />
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button
          loading={busy}
          disabled={uploads.busy}
          onClick={async () => {
            setBusy(true);
            try {
              // The answer goes in the case chat, where the designer reads it.
              if (answer.trim())
                await api.chat.send(c.id, { body: answer.trim(), attachmentFileIds: [] });
              const r = await api.cases.resubmit(c.id);
              setAnswer('');
              toast.success(r.status === 'IN_DESIGN' ? d.backToDesigner : d.resubmitted);
              invalidate(c.id);
            } catch (e) {
              toast.error(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Upload className="size-4" aria-hidden />{' '}
          {answer.trim() ? d.sendAnswer : anyDone ? d.sendForChecking : d.resubmitWithout}
        </Button>
        {uploads.busy ? <span className="text-small text-ink-muted">{d.waitUploads}</span> : null}
      </div>
    </Card>
  );
}

function Notes({ c }: { c: CaseDetail }) {
  const d = useT('portal').detail;
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const invalidate = useInvalidateCase();
  const notes = c.designerNotes ?? [];
  const rxNote = typeof c.rx.notes === 'string' ? c.rx.notes : '';
  const canWrite = c.status !== 'DRAFT' && c.status !== 'CANCELLED';
  return (
    <Card>
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <MessageSquareText className="size-5 text-success" aria-hidden /> {d.notes}
          </span>
        }
        description={d.notesDesc}
      />
      <ul className="flex flex-col gap-3">
        {rxNote ? <Note author={d.yourRxNote} body={rxNote} /> : null}
        {notes.map((n) => (
          <Note
            key={n.id}
            author={n.author ?? n.authorName ?? fmt(d.team, { brand: SITE.name })}
            body={n.body}
            at={n.at ?? n.createdAt}
            mine={n.fromCustomer}
          />
        ))}
        {!rxNote && !notes.length ? (
          <li className="text-small text-ink-muted">{d.noNotes}</li>
        ) : null}
      </ul>
      {canWrite ? (
        <form
          className="mt-4 flex flex-col gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!body.trim()) return;
            setBusy(true);
            try {
              await api.cases.addNote(c.id, { body: body.trim(), visibility: 'CUSTOMER' });
              setBody('');
              invalidate(c.id);
              toast.success(d.noteSent);
            } catch (err) {
              toast.error(errorMessage(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label={d.messageTeam} htmlFor="note-body">
            <Textarea
              id="note-body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={4000}
              placeholder={d.notePlaceholder}
            />
          </Field>
          <Button
            type="submit"
            variant="dark"
            className="self-end"
            loading={busy}
            disabled={!body.trim()}
          >
            <Send className="size-4 rtl:-scale-x-100" aria-hidden /> {d.send}
          </Button>
        </form>
      ) : null}
    </Card>
  );
}

function Note({
  author,
  body,
  at,
  mine,
}: {
  author: string;
  body: string;
  at?: string;
  mine?: boolean;
}) {
  const f = useFormat();
  return (
    <li className={cn('rounded-md p-3', mine ? 'bg-mint-200/60' : 'bg-card')}>
      <p className="text-caption font-bold text-success">
        {author}
        {at ? <span className="font-normal text-ink-muted"> · {f.dateTime(at)}</span> : null}
      </p>
      <p className="mt-0.5 text-small whitespace-pre-wrap text-ink">{body}</p>
    </li>
  );
}

function CancelCase({ c }: { c: CaseDetail }) {
  const d = useT('portal').detail;
  const [open, setOpen] = useState(false);
  const invalidate = useInvalidateCase();
  return (
    <>
      <Button variant="ghost" className="self-start text-danger" onClick={() => setOpen(true)}>
        {d.cancelCase}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={fmt(d.cancelTitle, { ref: c.reference })}
        description={d.cancelDesc}
        confirmLabel={d.cancelConfirm}
        danger
        reasonLabel={d.cancelReason}
        requireReason={false}
        onConfirm={async (reason) => {
          await api.cases.cancel(c.id, reason || undefined);
          invalidate(c.id);
          toast.success(fmt(d.cancelled, { ref: c.reference }));
        }}
      />
    </>
  );
}
