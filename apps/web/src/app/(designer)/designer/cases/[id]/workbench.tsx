'use client';
import { palette } from '@dd/design-tokens';
import type { CaseDetail, FileKind } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Download, Folder, HelpCircle, ShieldCheck } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { DraftHistory } from '@/components/case/draft-history';
import { CaseChat } from '@/components/chat/case-chat';
import {
  ApprovalCard,
  AssignmentCard,
  ChangeRequestsCard,
  DoctorInputCard,
  DraftsCard,
  FinalFilesCard,
  RxCard,
  useDesignerBrief,
} from '@/components/designer/brief';
import { type BundleState, BundleUploader } from '@/components/designer/bundle-uploader';
import { RxSummary } from '@/components/domain/rx-summary';
import { SlaChip } from '@/components/domain/sla-chip';
import { ToothChart } from '@/components/domain/tooth-chart';
import { PageHeader } from '@/components/shell/page-header';
import { Badge, TierBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Checkbox, Select, Textarea } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { ErrorState, LoadingBlock, StubBadge, errorMessage } from '@/components/ui/states';
import { Segmented, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ViewerLayer, ViewerPin, ViewPreset } from '@/components/viewer/model-viewer';
import { caseWork, isStubId } from '@/lib/api/adapter';
import { api, browserUrl } from '@/lib/api/client';
import { useAction, useNow } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { bytes } from '@/lib/format';
import { fmt, useFormat, useT, useLocale } from '@/lib/i18n/client';
import { checklistLabel } from '@/lib/i18n/qc-checklist';
import { useTrackOnce } from '@/lib/analytics';
import { AiPrecheckPanel } from './ai-precheck';

const ModelViewer = dynamic(() => import('@/components/viewer/model-viewer'), {
  ssr: false,
  loading: () => <div className="aspect-[4/3] w-full animate-pulse rounded-card bg-forest-900" />,
});

const LAYER_COLOURS = [
  palette.mutedOnGradient,
  palette.mutedOnDark,
  palette.lime500,
  palette.lime200,
];

function useWorkTimer(caseId: string) {
  const key = `df-timer-${caseId}`;
  const [state, setState] = useState<{ seconds: number; since: number | null }>(() => {
    if (typeof window === 'undefined') return { seconds: 0, since: null };
    try {
      return (
        (JSON.parse(localStorage.getItem(key) ?? 'null') as {
          seconds: number;
          since: number | null;
        } | null) ?? { seconds: 0, since: Date.now() }
      );
    } catch {
      return { seconds: 0, since: Date.now() };
    }
  });
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(state));
  }, [key, state]);
  const now = useNow(1000);
  const total =
    state.seconds + (state.since ? Math.max(0, Math.floor((now - state.since) / 1000)) : 0);
  return {
    total,
    running: state.since !== null,
    toggle: () =>
      setState((s) =>
        s.since
          ? { seconds: s.seconds + Math.floor((Date.now() - s.since) / 1000), since: null }
          : { ...s, since: Date.now() },
      ),
  };
}

const hms = (s: number) =>
  [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');

export function Workbench({ id }: { id: string }) {
  const locale = useLocale();
  const qc = useQueryClient();
  const dz = useT('designer');
  const t = dz.workbench;
  const f0 = useFormat();
  const kindLabel = (k: FileKind) => (t.kinds as Record<string, string>)[k];
  const now = useNow(15_000);
  const timer = useWorkTimer(id);
  const { run, busy } = useAction();
  const caseQ = useQuery({
    queryKey: ['case', id],
    queryFn: () => caseWork.get(id),
    refetchInterval: 60_000,
  });
  const c = caseQ.data?.data;
  const stub = caseQ.data?.source === 'stub';
  const latest = c?.designVersions.at(-1);
  // Opening an assigned case starts the design (ASSIGNED -> IN_DESIGN):
  // the server only takes design uploads once the case is in design.
  const startingRef = useRef(false);
  useEffect(() => {
    if (!c || stub || c.status !== 'ASSIGNED' || startingRef.current) return;
    startingRef.current = true;
    caseWork
      .transition(c.id, { to: 'IN_DESIGN' })
      .then(() => qc.invalidateQueries({ queryKey: ['case', id] }))
      .catch(() => {
        startingRef.current = false;
      });
  }, [c, stub, id, qc]);
  useTrackOnce('designer_case_opened', c && !stub ? c.id : null, () => ({
    case_id: c?.id,
    status: c?.status,
  }));
  const versionQ = useQuery({
    queryKey: ['design-version', id, latest?.id],
    queryFn: () => caseWork.designVersion(id, latest!.id),
    enabled: !!latest && !isStubId(id),
  });
  const checklistQ = useQuery({
    queryKey: ['checklist', id],
    queryFn: () => caseWork.checklist(id),
  });

  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [preset, setPreset] = useState<ViewPreset>('occlusal');
  const [scanUrls, setScanUrls] = useState<Record<string, string>>({});
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [aiUsed, setAiUsed] = useState(false);
  const briefQ = useDesignerBrief(id);
  const brief = briefQ.data;
  const [bundle, setBundle] = useState<BundleState>({
    fileIds: [],
    ready: false,
    uploading: false,
    missing: [],
  });
  const [bundleKey, setBundleKey] = useState(0);
  const onBundle = useCallback((b: BundleState) => setBundle(b), []);
  const [versionNote, setVersionNote] = useState('');
  const [clarify, setClarify] = useState(false);

  const viewable = useMemo(
    () =>
      (c?.files ?? []).filter((f) => f.kind.startsWith('SCAN_') && /\.stl$/i.test(f.displayName)),
    [c],
  );

  const toggleScan = async (fileId: string, on: boolean) => {
    setVisible((v) => ({ ...v, [fileId]: on }));
    if (on && !scanUrls[fileId] && !isStubId(fileId)) {
      try {
        const link = await caseWork.downloadLink(fileId);
        setScanUrls((u) => ({ ...u, [fileId]: browserUrl(link.url) }));
      } catch (e) {
        toast.error(errorMessage(e));
        setVisible((v) => ({ ...v, [fileId]: false }));
      }
    }
  };

  const layers: ViewerLayer[] = [
    ...viewable
      .filter((f) => scanUrls[f.id])
      .map((f, i) => ({
        id: f.id,
        label: f.displayName,
        url: scanUrls[f.id]!,
        format: 'stl' as const,
        color: LAYER_COLOURS[i % LAYER_COLOURS.length]!,
        opacity: f.kind === 'SCAN_OPPOSING' ? 0.55 : 1,
        visible: !!visible[f.id],
      })),
    ...(versionQ.data?.preview
      ? [
          {
            id: 'design',
            label: fmt(t.designVersion, { n: versionQ.data.number }),
            url: browserUrl(versionQ.data.preview.url),
            format: versionQ.data.preview.format,
            color: palette.lime400,
            visible: visible.design ?? true,
          },
        ]
      : []),
  ];
  const pins: ViewerPin[] = (versionQ.data?.comments ?? [])
    .filter((cm) => cm.anchor)
    .map((cm, i) => ({ id: cm.id, n: i + 1, position: cm.anchor!.position, text: cm.body }));

  const checklist = checklistQ.data?.data ?? [];
  const requiredDone = checklist.filter((i) => i.required).every((i) => checked[i.code]);
  const doneCount = checklist.filter((i) => checked[i.code]).length;
  const newFiles = bundle.fileIds;
  const requiredUploaded = bundle.ready;
  const anyUploading = bundle.uploading;
  const hasVersionAlready =
    !!latest &&
    latest.status !== 'CHANGES_REQUESTED' &&
    latest.status !== 'QC_FAILED' &&
    latest.status !== 'SUPERSEDED' &&
    newFiles.length === 0;
  const designing = stub || c?.status === 'IN_DESIGN' || c?.status === 'REVISION_REQUESTED';
  const canSend =
    designing && requiredDone && !anyUploading && (requiredUploaded || hasVersionAlready || stub);
  const blockers = [
    !requiredDone && t.blockerChecklist,
    !requiredUploaded &&
      !hasVersionAlready &&
      !stub &&
      (bundle.missing.length ? t.blockerCrown : t.blockerFiles),
    anyUploading && t.blockerUploading,
  ].filter(Boolean);

  async function sendToQc() {
    await run<{ sent: boolean } | null>(
      'qc',
      async () => {
        const items = checklist
          .map((i) => `${i.code}:${checked[i.code] ? 'ok' : 'skip'}`)
          .join(' ');
        const selfCheck = `Self-check ${items} · AI draft ${aiUsed ? 'used' : 'not used'} · ${Math.round(timer.total / 60)} min worked`;
        if (newFiles.length && !isStubId(id)) {
          // Creating the draft already moves the case to QC; keep the self-check
          // as an internal note for the reviewer instead of a second transition.
          const v = await api.cases.createDesignVersion(id, {
            outputFileIds: newFiles,
            notes: versionNote || undefined,
            aiUsed,
          });
          await caseWork.addNote(id, {
            body: selfCheck,
            visibility: 'INTERNAL',
            designVersionId: v.id,
          });
          return { sent: true };
        }
        const r = await caseWork.submitToQc(id, selfCheck);
        return r.source === 'stub' ? { data: null, source: 'stub' as const } : { sent: true };
      },
      {
        success: t.sentToQc,
        invalidate: [['case', id], ['designer-queue'], ['designer-brief', id]],
      },
    );
    setBundleKey((k) => k + 1);
  }

  if (caseQ.isPending)
    return (
      <>
        <PageHeader back={{ href: '/designer', label: dz.meta.queue }} title={t.loadingCase} />
        <LoadingBlock rows={8} />
      </>
    );
  if (caseQ.isError || !c)
    return (
      <>
        <PageHeader back={{ href: '/designer', label: dz.meta.queue }} title={t.caseTitle} />
        <ErrorState error={caseQ.error} onRetry={() => caseQ.refetch()} title={t.openError} />
      </>
    );

  const customerNotes = c.designerNotes.filter((n) => n.visibility === 'CUSTOMER');
  const internalNotes = c.designerNotes.filter((n) => n.visibility === 'INTERNAL');
  const revision = c.status === 'REVISION_REQUESTED' ? c.designVersions.length || 1 : null;

  return (
    <>
      <PageHeader
        back={{ href: '/designer', label: dz.meta.queue }}
        title={c.reference}
        actions={<StubBadge show={stub} className="bg-warning-bg" />}
      />
      <div className="relative mb-5 flex items-center gap-2 rounded-pill bg-lime-200 px-5 py-2.5 text-small font-semibold text-forest-800">
        <ShieldCheck className="size-4" aria-hidden /> {t.identityHidden}
      </div>

      {c.status === 'ON_HOLD' && !stub ? (
        <div
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-card border-s-4 border-lime-400 bg-lime-200/60 px-5 py-4"
        >
          <div className="flex max-w-3xl flex-col gap-1">
            <p className="flex items-center gap-2 font-semibold text-forest-800">
              <HelpCircle className="size-4" aria-hidden /> {t.waitingTitle}
            </p>
            <p className="text-small text-ink">{t.waitingBody}</p>
          </div>
          <Button
            variant="dark"
            loading={busy === 'resume'}
            onClick={() =>
              run('resume', () => caseWork.transition(id, { to: 'IN_DESIGN' }), {
                success: t.backInDesign,
                invalidate: [['case', id], ['designer-queue'], ['designer-brief', id]],
              })
            }
          >
            {t.backToDesign}
          </Button>
        </div>
      ) : null}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 text-small font-semibold">
          <TierBadge code={c.tierCode} name={c.tierName} />
          <span>
            {c.caseTypeName}
            {c.teeth.length ? ` · ${c.teeth.join(', ')}` : ''}
          </span>
          {revision ? <Badge tone="lime">{fmt(t.revision, { n: revision })}</Badge> : null}
          <Badge tone="outline">{c.statusLabel}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-card bg-warning-bg px-4 py-2">
            <SlaChip dueAt={c.slaDueAt} risk={slaRiskOf(c, now)} now={now} />
          </div>
          <div className="text-end">
            <p className="text-caption text-ink-muted">{t.workTimer}</p>
            <p className="font-heading text-h-3 font-bold tabular-nums" aria-live="off">
              {hms(timer.total)}
            </p>
          </div>
          <Button variant="secondary" onClick={timer.toggle}>
            {timer.running ? t.pause : t.resume}
          </Button>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(260px,300px)_minmax(0,1fr)_minmax(280px,330px)]">
        {/* Left column */}
        <div className="flex min-w-0 flex-col gap-5">
          {brief ? <AssignmentCard brief={brief} /> : null}
          {brief ? <DoctorInputCard brief={brief} /> : null}
          <Card className={brief ? 'hidden' : undefined}>
            <CardHeader
              title={t.caseFiles}
              description={fmt(t.caseFilesDescription, { reference: c.reference })}
            />
            {c.files.filter((f) => !f.kind.startsWith('OUTPUT_') && !f.kind.startsWith('PREVIEW'))
              .length === 0 ? (
              <p className="text-small text-ink-muted">{t.noInputFiles}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {c.files
                  .filter((f) => !f.kind.startsWith('OUTPUT_') && !f.kind.startsWith('PREVIEW'))
                  .map((f) => (
                    <li key={f.id} className="flex items-center gap-3 py-2.5">
                      <span className="flex size-9 flex-none items-center justify-center rounded-md bg-lime-200">
                        <Folder className="size-4" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-small font-semibold">{f.displayName}</p>
                        <p className="text-caption text-ink-muted">
                          {kindLabel(f.kind) ?? f.kind} · {bytes(f.sizeBytes)}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="iconSm"
                        aria-label={fmt(dz.common.download, { name: f.displayName })}
                        onClick={async () => {
                          if (isStubId(f.id)) return toast.info(t.previewNoDownload);
                          try {
                            const l = await caseWork.downloadLink(f.id);
                            window.location.assign(browserUrl(l.url));
                          } catch (e) {
                            toast.error(errorMessage(e));
                          }
                        }}
                      >
                        <Download className="size-4" />
                      </Button>
                    </li>
                  ))}
              </ul>
            )}
          </Card>
          {/* Phase 4: integrations-ai */}
          <AiPrecheckPanel caseId={c.id} caseTypeCode={c.caseTypeCode} />
          {brief ? (
            <RxCard brief={brief} />
          ) : (
            <Card>
              <CardHeader title={t.rxSummary} />
              <RxSummary rx={c.rx} caseTypeCode={c.caseTypeCode} />
            </Card>
          )}
          <Card>
            <CardHeader
              title={t.toothChart}
              description={
                c.teeth.length
                  ? fmt(t.toothChartSelected, { teeth: c.teeth.join(', ') })
                  : t.toothChartArch
              }
            />
            <ToothChart selected={c.teeth} />
          </Card>
        </div>

        {/* Middle column */}
        <div className="flex min-w-0 flex-col gap-5">
          <Card>
            <CardHeader
              title={t.viewer}
              actions={
                <Segmented<ViewPreset>
                  label={t.cameraView}
                  value={preset}
                  onChange={setPreset}
                  options={[
                    { value: 'occlusal', label: t.occlusal },
                    { value: 'buccal', label: t.buccal },
                    { value: 'lingual', label: t.lingual },
                  ]}
                />
              }
            />
            <ModelViewer
              layers={layers}
              pins={pins}
              preset={preset}
              teeth={c.teeth}
              caption={fmt(t.viewerCaption, { view: t[preset] })}
            />
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3">
              {viewable.map((f) => (
                <label key={f.id} className="flex items-center gap-2 text-small">
                  <Switch
                    checked={!!visible[f.id]}
                    onCheckedChange={(v) => toggleScan(f.id, v)}
                    label={fmt(t.show, { name: f.displayName })}
                  />
                  {kindLabel(f.kind) ?? f.displayName}
                </label>
              ))}
              {versionQ.data?.preview ? (
                <label className="flex items-center gap-2 text-small">
                  <Switch
                    checked={visible.design ?? true}
                    onCheckedChange={(v) => setVisible((x) => ({ ...x, design: v }))}
                    label={t.showDesign}
                  />
                  {fmt(t.designVersion, { n: versionQ.data.number })}
                </label>
              ) : null}
              <label className="flex items-center gap-2 text-small">
                <Switch checked={aiUsed} onCheckedChange={setAiUsed} label={t.aiUsed} />
                {t.aiUsed}
              </label>
            </div>
            {pins.length ? (
              <ol className="mt-4 flex flex-col gap-2">
                {pins.map((p) => (
                  <li key={p.id} className="flex gap-2 text-small">
                    <span className="flex size-6 flex-none items-center justify-center rounded-pill bg-primary text-caption font-bold text-on-primary">
                      {p.n}
                    </span>
                    {p.text}
                  </li>
                ))}
              </ol>
            ) : null}
          </Card>
          <NotesCard caseId={id} internal={internalNotes} customer={customerNotes} />
        </div>

        {/* Right column */}
        <div className="flex min-w-0 flex-col gap-5">
          {brief ? (
            <>
              <ApprovalCard brief={brief} />
              <ChangeRequestsCard brief={brief} />
            </>
          ) : (
            <Card>
              <CardHeader
                title={t.revisionNotes}
                description={revision ? fmt(t.revisionViaOps, { n: revision }) : t.customerThread}
              />
              {customerNotes.filter((n) => n.fromCustomer).length === 0 && pins.length === 0 ? (
                <p className="text-small text-ink-muted">{t.noCustomerComments}</p>
              ) : (
                <ol className="flex flex-col gap-3">
                  {customerNotes
                    .filter((n) => n.fromCustomer)
                    .map((n, i) => (
                      <li key={n.id} className="flex gap-2.5 text-small">
                        <span className="flex size-6 flex-none items-center justify-center rounded-pill bg-primary text-caption font-bold text-on-primary">
                          {i + 1}
                        </span>
                        <span>
                          {n.body}
                          <span className="block text-caption text-ink-muted">
                            {f0.dateTime(n.createdAt)}
                          </span>
                        </span>
                      </li>
                    ))}
                </ol>
              )}
            </Card>
          )}
          <Card>
            <CardHeader
              title={t.selfCheck}
              description={fmt(t.selfCheckProgress, { done: doneCount, total: checklist.length })}
              actions={<StubBadge show={checklistQ.data?.source === 'stub' && !stub} />}
            />
            {checklistQ.isPending ? (
              <LoadingBlock rows={4} />
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {checklist.map((i) => (
                  <li key={i.code} className="py-2">
                    <Checkbox
                      checked={!!checked[i.code]}
                      onChange={(e) => setChecked((x) => ({ ...x, [i.code]: e.target.checked }))}
                      label={
                        <span>
                          {checklistLabel(i.label, locale)}
                          {!i.required ? (
                            <span className="ms-1 text-caption text-ink-muted">{t.optional}</span>
                          ) : null}
                        </span>
                      }
                    />
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title={t.uploadDraft} description={t.uploadDraftDescription} />
            <div className="flex flex-col gap-3">
              <BundleUploader key={bundleKey} caseId={id} caseTeeth={c.teeth} onChange={onBundle} />
              <Textarea
                value={versionNote}
                onChange={(e) => setVersionNote(e.target.value)}
                placeholder={t.draftNotePlaceholder}
                className="min-h-16"
                maxLength={4000}
              />
            </div>
          </Card>

          <Button
            size="lg"
            disabled={!canSend}
            loading={busy === 'qc'}
            onClick={sendToQc}
            className="w-full"
          >
            <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden /> {t.sendToQc}
          </Button>
          <p className="-mt-3 text-caption text-ink-muted">
            {canSend ? t.ready : fmt(t.toUnlock, { blockers: blockers.join(', ') })}
          </p>
          {c.status === 'IN_DESIGN' || stub ? (
            <Button variant="secondary" onClick={() => setClarify(true)}>
              <HelpCircle className="size-4" aria-hidden /> {t.askClarification}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        {brief ? <DraftsCard brief={brief} /> : null}
        {brief ? <FinalFilesCard brief={brief} /> : null}
        <Card>
          <CardHeader title={t.draftHistory} description={t.draftHistoryDescription} />
          <DraftHistory caseId={c.id} viewer="designer" />
        </Card>
        <Card>
          <CardHeader title={t.chat} description={t.chatDescription} />
          <CaseChat caseId={c.id} viewer="designer" />
        </Card>
      </div>

      <ConfirmDialog
        open={clarify}
        onOpenChange={setClarify}
        title={t.askClarification}
        description={t.clarifyDescription}
        reasonLabel={t.clarifyReason}
        confirmLabel={t.clarifyConfirm}
        onConfirm={async (reason) => {
          const r = await caseWork.askClarification(id, reason);
          toast[r.source === 'stub' ? 'info' : 'success'](
            r.source === 'stub' ? t.previewNotSent : t.sentToOps,
          );
          await qc.invalidateQueries({ queryKey: ['case', id] });
          await qc.invalidateQueries({ queryKey: ['designer-queue'] });
        }}
      />
    </>
  );
}

function slaRiskOf(c: CaseDetail, now: number) {
  if (!c.slaDueAt) return 'NONE' as const;
  const left = new Date(c.slaDueAt).getTime() - now;
  if (left <= 0) return 'BREACHED' as const;
  return left < 2 * 3600_000 ? ('AT_RISK' as const) : ('ON_TRACK' as const);
}

function NotesCard({
  caseId,
  internal,
  customer,
}: {
  caseId: string;
  internal: CaseDetail['designerNotes'];
  customer: CaseDetail['designerNotes'];
}) {
  const qc = useQueryClient();
  const t = useT('designer').workbench;
  const f = useFormat();
  const [body, setBody] = useState('');
  const [vis, setVis] = useState<'INTERNAL' | 'CUSTOMER'>('INTERNAL');
  const { run, busy } = useAction();
  const list = (notes: CaseDetail['designerNotes']) =>
    notes.length === 0 ? (
      <p className="py-3 text-small text-ink-muted">{t.noNotes}</p>
    ) : (
      <ul className="flex flex-col gap-2 py-3">
        {notes.map((n) => (
          <li
            key={n.id}
            className={cn(
              'rounded-md px-3 py-2 text-small',
              n.fromCustomer ? 'bg-lime-200' : 'bg-surface-raised',
            )}
          >
            <p>{n.body}</p>
            <p className="mt-1 text-caption text-ink-muted">
              {n.authorName ?? t.staff} · {f.dateTime(n.createdAt)}
            </p>
          </li>
        ))}
      </ul>
    );
  return (
    <Card>
      <CardHeader title={t.notes} description={t.notesDescription} />
      <Tabs defaultValue="internal">
        <TabsList label={t.noteType}>
          <TabsTrigger value="internal">{fmt(t.internalTab, { n: internal.length })}</TabsTrigger>
          <TabsTrigger value="customer">{fmt(t.customerTab, { n: customer.length })}</TabsTrigger>
        </TabsList>
        <TabsContent value="internal">{list(internal)}</TabsContent>
        <TabsContent value="customer">{list(customer)}</TabsContent>
      </Tabs>
      <form
        className="flex flex-col gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!body.trim()) return;
          const r = await run(
            'note',
            () => caseWork.addNote(caseId, { body: body.trim(), visibility: vis }),
            {
              success: vis === 'INTERNAL' ? t.internalAdded : t.customerSent,
            },
          );
          if (r) {
            setBody('');
            await qc.invalidateQueries({ queryKey: ['case', caseId] });
          }
        }}
      >
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={t.writeNote}
          aria-label={t.note}
          maxLength={4000}
          className="min-h-16"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Select
            value={vis}
            onChange={(e) => setVis(e.target.value as typeof vis)}
            aria-label={t.noteVisibility}
            className="w-auto"
          >
            <option value="INTERNAL">{t.visInternal}</option>
            <option value="CUSTOMER">{t.visCustomer}</option>
          </Select>
          <Button type="submit" size="sm" loading={busy === 'note'} disabled={!body.trim()}>
            {t.addNote}
          </Button>
        </div>
      </form>
    </Card>
  );
}
