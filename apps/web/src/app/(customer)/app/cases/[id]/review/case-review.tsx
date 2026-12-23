'use client';
import { REFERENCE_LIST_SEEDS, type CaseDetail } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, MapPin, RotateCcw, Trash2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CaseStatusBadge } from '@/components/customer/bits';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { DesignHtmlButtons } from '@/components/case/design-html';
import { draftsQueryKey } from '@/components/case/draft-history';
import { uploadCaseFile } from '@/lib/upload';
import { VoiceNoteField } from '../../../new/voice-note';
import { ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import type {
  PickEvent,
  RenderMode,
  ViewerLayer,
  ViewerPin,
} from '@/components/viewer/model-viewer';
import { api, browserUrl } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { qk, useCase, useInvalidateCase } from '@/lib/customer/api';
import { filesUnlocked, OUTPUT_KINDS } from '@/lib/customer/logic';
import { useCaseLabels } from '@/lib/i18n/case-labels';
import { fmt, plural, useFormat, useT } from '@/lib/i18n/client';
import { palette } from '@dd/design-tokens';
import { trackConversion, useTrackOnce } from '@/lib/analytics';

function ViewerLoading() {
  const t = useT('portal').review;
  return (
    <div
      className="aspect-[4/3] w-full animate-pulse rounded-card bg-forest-900"
      role="status"
      aria-label={t.loadingViewer}
    />
  );
}

const ModelViewer = dynamic(() => import('@/components/viewer/model-viewer'), {
  ssr: false,
  loading: () => <ViewerLoading />,
});

const MODES: { key: RenderMode }[] = [{ key: 'solid' }, { key: 'margin' }, { key: 'wire' }];
const CATEGORIES = REFERENCE_LIST_SEEDS.QC_FAIL_REASON ?? [];

interface DraftPin {
  id: string;
  anchor: PickEvent;
  comment: string;
}

const label = (v: unknown) =>
  typeof v === 'string' ? v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ') : '—';

export function CaseReview({ id }: { id: string }) {
  const t = useT('portal');
  const caseQ = useCase(id);
  if (caseQ.isPending)
    return (
      <>
        <PageHeader title={t.meta.review} back={{ href: `/app/cases/${id}`, label: t.meta.case }} />
        <Card className="relative">
          <LoadingBlock rows={8} />
        </Card>
      </>
    );
  if (caseQ.isError || !caseQ.data)
    return (
      <>
        <PageHeader title={t.meta.review} back={{ href: `/app/cases/${id}`, label: t.meta.case }} />
        <Card className="relative">
          <ErrorState error={caseQ.error} onRetry={() => caseQ.refetch()} />
        </Card>
      </>
    );
  return <Review c={caseQ.data} />;
}

function Review({ c }: { c: CaseDetail }) {
  const router = useRouter();
  const tp = useT('portal');
  const t = tp.review;
  const L = useCaseLabels();
  const f = useFormat();
  const qc = useQueryClient();
  const invalidate = useInvalidateCase();
  const [versionId, setVersionId] = useState<string | undefined>(c.designVersions.at(-1)?.id);
  const version = c.designVersions.find((v) => v.id === versionId) ?? c.designVersions.at(-1);
  const dv = useQuery({
    queryKey: qk.designVersion(c.id, version?.id),
    queryFn: () => api.cases.designVersion(c.id, version!.id),
    enabled: !!version,
    staleTime: 60_000,
  });
  useTrackOnce('design_preview_viewed', version ? `${c.id}:${version.id}` : null, () => ({
    case_id: c.id,
    version: version?.number,
  }));
  const [mode, setMode] = useState<RenderMode>('solid');
  const [pinMode, setPinMode] = useState(false);
  const [pins, setPins] = useState<DraftPin[]>([]);
  const [resetKey, setResetKey] = useState(0);
  const [changesOpen, setChangesOpen] = useState(false);
  const [approving, setApproving] = useState(false);

  const preview = dv.data?.preview;
  const layers: ViewerLayer[] = useMemo(
    () =>
      preview
        ? [
            {
              id: 'preview',
              label: fmt(t.designV, { n: dv.data!.number }),
              url: browserUrl(preview.url),
              format: preview.format,
              color: palette.card,
              visible: true,
            },
          ]
        : [],
    [preview, dv.data, t.designV],
  );
  const existing = (dv.data?.comments ?? []).filter((cm) => cm.anchor);
  const viewerPins: ViewerPin[] = [
    ...existing.map((cm, i) => ({
      id: cm.id,
      n: i + 1,
      position: cm.anchor!.position,
      text: cm.body,
    })),
    ...pins.map((p, i) => ({
      id: p.id,
      n: existing.length + i + 1,
      position: p.anchor.position,
      text: p.comment,
    })),
  ];
  const comments = [
    ...(dv.data?.notes
      ? [
          {
            id: 'version-note',
            author: t.designTeam,
            body: dv.data.notes,
            pinned: null as number | null,
            fromCustomer: false,
          },
        ]
      : []),
    ...(dv.data?.comments ?? []).map((cm) => ({
      id: cm.id,
      author: cm.authorName ?? (cm.fromCustomer ? t.you : t.designTeam),
      body: cm.body,
      pinned: cm.anchor ? existing.findIndex((x) => x.id === cm.id) + 1 : null,
      fromCustomer: cm.fromCustomer,
    })),
  ];
  const canDecide =
    c.status === 'PREVIEW_READY' &&
    !!version &&
    (dv.data ? dv.data.canApprove || dv.data.canRequestChanges : true) &&
    version.id === c.designVersions.at(-1)?.id;
  const submittedAt = c.timeline.find((t) => t.toStatus === 'SUBMITTED')?.at;
  const readyAt = [...c.timeline].reverse().find((t) => t.toStatus === 'PREVIEW_READY')?.at;
  const slaMet =
    submittedAt && readyAt
      ? Math.round((Date.parse(readyAt) - Date.parse(submittedAt)) / 60_000)
      : null;
  const met =
    slaMet != null && (!c.slaDueAt || (readyAt && Date.parse(readyAt) <= Date.parse(c.slaDueAt)));
  const outputs = dv.data?.outputs.length
    ? dv.data.outputs
    : c.files.filter((f) => OUTPUT_KINDS.has(f.kind));
  const units = Math.max(1, c.teeth.length);
  const typeName = L.caseType(c.caseTypeCode, c.caseTypeName);

  async function approve() {
    if (!version) return;
    setApproving(true);
    try {
      const approved = await api.cases.approve(c.id, { designVersionId: version.id });
      trackConversion(
        'design_approved',
        { case_id: c.id, version: version.number, revisions: c.designVersions.length - 1 },
        { dedupeKey: `${c.id}:${version.id}` },
      );
      qc.setQueryData(qk.case(c.id), approved);
      invalidate(c.id);
      if (approved.coveredByCredits) toast.success(t.approvedCredits);
      // The pay page shows the right state: credits / pay / already paid.
      router.push(`/app/cases/${c.id}/pay`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setApproving(false);
    }
  }

  function onPick(e: PickEvent) {
    if (!pinMode || !canDecide) return;
    setPins((p) => [...p, { id: `pin-${Date.now()}`, anchor: e, comment: '' }]);
    setPinMode(false);
  }

  return (
    <>
      <PageHeader
        back={{ href: `/app/cases/${c.id}`, label: tp.meta.case }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {c.reference} · {typeName} {L.teethShort(c.teeth)}
            {c.tierCode === 'RUSH' ? <Badge tone="limeStrong">{L.tier('RUSH')}</Badge> : null}
            <CaseStatusBadge status={c.status} label={c.statusLabel} />
          </span>
        }
      />
      <div className="relative grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          <section
            className="overflow-hidden rounded-card-lg bg-forest-950 shadow-card"
            aria-label={t.previewLabel}
          >
            <div className="flex flex-wrap items-center gap-2 border-b border-on-dark/10 bg-forest-900 px-4 py-3">
              <Button
                variant="primary"
                size="icon"
                aria-label={t.resetView}
                onClick={() => setResetKey((k) => k + 1)}
              >
                <RotateCcw className="size-4" />
              </Button>
              <div
                role="radiogroup"
                aria-label={t.displayMode}
                className="flex gap-1 rounded-pill bg-forest-800 p-1"
              >
                {MODES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    role="radio"
                    aria-checked={mode === m.key}
                    onClick={() => setMode(m.key)}
                    className={cn(
                      'h-8 rounded-pill px-3.5 text-small font-semibold',
                      mode === m.key ? 'bg-lime-400 text-ink' : 'text-on-dark hover:bg-on-dark/10',
                    )}
                  >
                    {t.modes[m.key]}
                  </button>
                ))}
              </div>
              {canDecide && preview ? (
                <Button
                  variant={pinMode ? 'primary' : 'onDark'}
                  size="sm"
                  aria-pressed={pinMode}
                  onClick={() => setPinMode((v) => !v)}
                  data-testid="pin-mode"
                >
                  <MapPin className="size-4" aria-hidden /> {pinMode ? t.clickModel : t.addPin}
                </Button>
              ) : null}
              <span className="ms-auto inline-flex items-center gap-1.5 rounded-pill bg-warning-bg px-3 py-1 text-caption font-semibold text-warning">
                <Lock className="size-3.5" aria-hidden /> {t.protected}
              </span>
            </div>
            <ModelViewer
              layers={layers}
              pins={viewerPins}
              teeth={c.teeth}
              mode={mode}
              resetKey={resetKey}
              onPick={canDecide ? onPick : undefined}
              watermark={fmt(t.watermark, { ref: c.reference })}
              className="relative aspect-[4/3] w-full overflow-hidden bg-forest-950 xl:aspect-[16/10]"
              caption={pinMode ? t.captionPin : t.captionDefault}
            />
            {dv.isError ? (
              <p className="bg-warning-bg px-4 py-2 text-caption text-warning" role="alert">
                {fmt(t.previewUnavailable, { error: errorMessage(dv.error) })}
              </p>
            ) : dv.data && !preview ? (
              <p className="bg-card px-4 py-2 text-caption text-ink-muted">{t.noPreview}</p>
            ) : null}
          </section>

          {version ? (
            <Card className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="font-heading text-body font-semibold text-ink">
                  {fmt(t.htmlTitle, { n: version.number })}
                </h2>
                <p className="text-small text-ink-muted">
                  {dv.data?.designHtml ? t.htmlExocad : t.htmlGenerated} {t.stlLocked}
                </p>
              </div>
              <DesignHtmlButtons
                caseId={c.id}
                versionId={version.id}
                title={fmt(t.draftTitle, { ref: c.reference, n: version.number })}
                size="md"
              />
            </Card>
          ) : null}

          <Card>
            <CardHeader
              title={t.bundle}
              actions={
                filesUnlocked(c.status) ? (
                  <Link href={`/app/cases/${c.id}#files`} className="text-small font-semibold">
                    {t.goToFiles}
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-small text-ink-muted">
                    <Lock className="size-3.5" aria-hidden /> {t.bundleLocked}
                  </span>
                )
              }
            />
            {outputs.length ? (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {outputs.map((o) => (
                  <li
                    key={o.id}
                    className="flex items-start justify-between gap-2 rounded-card border border-border bg-card p-3.5 text-small"
                  >
                    <span className="min-w-0 break-words text-ink">{o.displayName}</span>
                    <span className="text-ink-muted">{o.locked ? t.locked : t.ready}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-small text-ink-muted">{t.outputsHere}</p>
            )}
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="text-small text-ink-muted">
                {fmt(t.tierSla, { tier: L.tier(c.tierCode, c.tierName) })}
                {c.tierName.includes('(') ? ` · ${c.tierName.replace(/^.*\((.*)\)$/, '$1')}` : ''}
              </span>
              {slaMet != null ? (
                <Badge tone={met ? 'success' : 'warning'}>
                  {fmt(met ? t.metIn : t.readyIn, { time: L.duration(slaMet) })}
                </Badge>
              ) : null}
            </div>
            {c.designVersions.length > 1 ? (
              <div
                role="radiogroup"
                aria-label={t.designVersion}
                className="mb-4 flex gap-1 rounded-pill bg-card p-1"
              >
                {c.designVersions.map((v, i) => (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={v.id === version?.id}
                    onClick={() => {
                      setVersionId(v.id);
                      setPins([]);
                    }}
                    className={cn(
                      'h-9 flex-1 rounded-pill text-small font-semibold',
                      v.id === version?.id
                        ? 'bg-surface-raised text-ink shadow-card-soft'
                        : 'text-ink-muted',
                    )}
                  >
                    v{v.number} · {f.time(v.submittedAt)}
                    {i === c.designVersions.length - 1 ? t.latest : ''}
                  </button>
                ))}
              </div>
            ) : null}
            <dl className="grid grid-cols-2 gap-3 text-small">
              <div>
                <dt className="text-caption text-ink-muted">{t.material}</dt>
                <dd className="font-semibold text-ink">{label(c.rx.material)}</dd>
              </div>
              <div>
                <dt className="text-caption text-ink-muted">{t.shade}</dt>
                <dd className="font-semibold text-ink">
                  {typeof c.rx.shade === 'string' ? c.rx.shade : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-ink-muted">{t.margin}</dt>
                <dd className="font-semibold text-ink">{label(c.rx.marginType)}</dd>
              </div>
              <div>
                <dt className="text-caption text-ink-muted">{t.teeth}</dt>
                <dd className="font-semibold text-ink">{L.teeth(c.teeth)}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <CardHeader title={fmt(t.commentsOn, { n: version?.number ?? 1 })} />
            {dv.isPending && version ? <LoadingBlock rows={2} /> : null}
            <ol className="flex flex-col gap-3">
              {comments.map((cm) => (
                <li key={cm.id} className="flex gap-3">
                  <span
                    className={cn(
                      'flex size-6 flex-none items-center justify-center rounded-pill text-caption font-bold',
                      cm.pinned ? 'bg-lime-400 text-ink' : 'bg-card text-ink-muted',
                    )}
                  >
                    {cm.pinned ?? '•'}
                  </span>
                  <div className="min-w-0 text-small">
                    <p className="font-semibold text-ink">{cm.author}</p>
                    <p className="text-ink">{cm.body}</p>
                  </div>
                </li>
              ))}
              {pins.map((p, i) => (
                <li key={p.id} className="flex gap-3">
                  <span className="flex size-6 flex-none items-center justify-center rounded-pill bg-lime-400 text-caption font-bold text-ink">
                    {existing.length + i + 1}
                  </span>
                  <div className="flex min-w-0 flex-1 gap-1.5">
                    <label htmlFor={p.id} className="sr-only">
                      {fmt(t.commentForPin, { n: existing.length + i + 1 })}
                    </label>
                    <Input
                      id={p.id}
                      autoFocus
                      value={p.comment}
                      placeholder={t.pinPlaceholder}
                      onChange={(e) =>
                        setPins((list) =>
                          list.map((x) => (x.id === p.id ? { ...x, comment: e.target.value } : x)),
                        )
                      }
                    />
                    <Button
                      variant="ghost"
                      size="iconSm"
                      aria-label={fmt(t.removePin, { n: existing.length + i + 1 })}
                      onClick={() => setPins((list) => list.filter((x) => x.id !== p.id))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </li>
              ))}
              {!comments.length && !pins.length && !dv.isPending ? (
                <li className="text-small text-ink-muted">{t.noComments}</li>
              ) : null}
            </ol>
            {canDecide ? <p className="mt-3 text-caption text-ink-muted">{t.pinHint}</p> : null}
          </Card>

          <Card>
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <span className="font-heading text-body font-semibold text-ink">
                {plural(L.locale, units, t.units).replace(
                  '{type}',
                  c.tierCode === 'RUSH' ? fmt(t.rushPrefix, { type: typeName }) : typeName,
                )}
              </span>
              <span className="font-heading text-h-2 font-bold text-ink tabular-nums">
                {c.coveredByCredits ? t.credits : L.price(c.amountMinor, c.currency)}
              </span>
            </div>
            {canDecide ? (
              <div className="flex flex-col gap-2.5">
                <Button size="lg" onClick={approve} loading={approving} data-testid="approve">
                  {c.amountMinor && c.currency && !c.coveredByCredits
                    ? fmt(t.approvePay, { amount: L.priceShort(c.amountMinor, c.currency) })
                    : t.approve}
                </Button>
                <Button
                  size="lg"
                  variant="secondary"
                  onClick={() => setChangesOpen(true)}
                  data-testid="request-changes"
                >
                  {pins.length ? plural(L.locale, pins.length, t.withPins) : t.requestChanges}
                </Button>
                <p className="text-caption text-ink-muted">
                  {fmt(t.approveNote, { n: version?.number ?? 1 })}
                </p>
              </div>
            ) : c.status === 'AWAITING_PAYMENT' ? (
              <Link
                href={`/app/cases/${c.id}/pay`}
                className={cn(
                  buttonVariants({ size: 'lg' }),
                  'w-full no-underline hover:text-on-accent',
                )}
              >
                {fmt(t.pay, { amount: L.price(c.amountMinor, c.currency) })}
              </Link>
            ) : (
              <p className="text-small text-ink-muted">
                {c.status === 'REVISION_REQUESTED' ? t.revisionRequested : t.notWaiting}
              </p>
            )}
          </Card>
        </div>
      </div>
      {version ? (
        <RequestChangesDialog
          open={changesOpen}
          onOpenChange={setChangesOpen}
          caseId={c.id}
          versionId={version.id}
          pins={pins}
          onSent={() => {
            setPins([]);
            invalidate(c.id);
            router.push(`/app/cases/${c.id}`);
          }}
        />
      ) : null}
    </>
  );
}

function RequestChangesDialog({
  open,
  onOpenChange,
  caseId,
  versionId,
  pins,
  onSent,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  caseId: string;
  versionId: string;
  pins: DraftPin[];
  onSent: () => void;
}) {
  const t = useT('portal').review;
  const L = useCaseLabels();
  const [cats, setCats] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<File[]>([]);
  const [voiceId, setVoiceId] = useState<string | null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const qc = useQueryClient();
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => !busy && onOpenChange(v)}
      title={t.requestChanges}
      description={t.dialogDesc}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={busy}>
            {t.cancel}
          </Button>
          <Button
            variant="dark"
            loading={busy}
            disabled={!comment.trim() || voiceBusy}
            data-testid="send-changes"
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                // Photos go up first (kind PHOTO); the voice note is already uploaded.
                const ids: string[] = [];
                for (const [i, file] of photos.entries()) {
                  const f = await uploadCaseFile({
                    caseId,
                    file,
                    kind: 'PHOTO',
                    onProgress: (pct) => setProgress(Math.round((i * 100 + pct) / photos.length)),
                  });
                  ids.push(f.id);
                }
                if (voiceId) ids.push(voiceId);
                await api.cases.requestChanges(caseId, {
                  designVersionId: versionId,
                  categories: cats,
                  comment: comment.trim(),
                  pins: pins.map((p) => ({
                    anchor: {
                      meshId: p.anchor.layerId,
                      position: p.anchor.position,
                      normal: p.anchor.normal,
                      cameraPosition: p.anchor.cameraPosition,
                    },
                    comment: p.comment.trim().slice(0, 2000),
                  })),
                  attachmentFileIds: ids,
                });
                void qc.invalidateQueries({ queryKey: draftsQueryKey(caseId) });
                toast.success(t.sent);
                onOpenChange(false);
                onSent();
              } catch (e) {
                setError(errorMessage(e));
              } finally {
                setBusy(false);
                setProgress(null);
              }
            }}
          >
            {t.sendToDesigner}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <fieldset>
          <legend className="mb-2 text-small font-medium text-ink">{t.whatNeedsWork}</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => {
              const on = cats.includes(c.code);
              return (
                <button
                  key={c.code}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => setCats(on ? cats.filter((x) => x !== c.code) : [...cats, c.code])}
                  className={cn(
                    'h-9 rounded-pill border px-3.5 text-small font-semibold',
                    on
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-border bg-surface-raised text-ink hover:bg-lime-200',
                  )}
                >
                  {(t.categories as Record<string, string>)[c.code] ?? c.label}
                </button>
              );
            })}
          </div>
        </fieldset>
        {pins.length ? (
          <p className="text-small text-ink-muted">
            {plural(L.locale, pins.length, t.pinsAttached)}
            {pins.some((p) => !p.comment.trim()) ? ` ${t.pinsNoText}` : ''}
          </p>
        ) : null}
        <Field label={t.comment} htmlFor="changes-comment">
          <Textarea
            id="changes-comment"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            maxLength={4000}
            className="min-h-32"
            placeholder={t.commentPlaceholder}
          />
        </Field>
        <Field label={t.photos} htmlFor="changes-photos">
          <input
            id="changes-photos"
            type="file"
            accept="image/jpeg,image/png"
            multiple
            disabled={busy}
            onChange={(e) => {
              const picked = [...(e.target.files ?? [])].filter((f) => f.size <= 25 * 1024 ** 2);
              setPhotos((p) => [...p, ...picked].slice(0, 6));
              e.target.value = '';
            }}
            className="text-small text-ink file:me-3 file:rounded-pill file:border file:border-border file:bg-surface-raised file:px-3.5 file:py-1.5 file:font-semibold"
          />
        </Field>
        {photos.length ? (
          <ul className="flex flex-col gap-1.5">
            {photos.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex items-center gap-2 text-small">
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <Button
                  variant="ghost"
                  size="iconSm"
                  aria-label={fmt(t.remove, { name: f.name })}
                  onClick={() => setPhotos((l) => l.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        <div>
          <p className="mb-2 text-small font-medium text-ink">{t.voiceNote}</p>
          <VoiceNoteField
            ensureCase={() => Promise.resolve(caseId)}
            onUploaded={setVoiceId}
            onBusy={setVoiceBusy}
          />
        </div>
        {progress !== null ? (
          <p className="text-caption text-ink-muted" role="status">
            {fmt(t.uploadingPhotos, { pct: progress })}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
