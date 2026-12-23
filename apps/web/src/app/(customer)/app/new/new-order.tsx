'use client';
import { isApiError } from '@dd/api-client';
import {
  checkSlotFile,
  INTAKE_NOTE_MAX,
  TIER_SEEDS,
  UNSPECIFIED_CASE_TYPE,
  validateRx,
  type CaseTypeDto,
  type InputSlot,
  type QuoteResponse,
  type RxIssue,
  type TierDto,
} from '@dd/shared';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CircleCheck, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { CaseStatusBadge } from '@/components/customer/bits';
import { RxFormFields, rxDefaults, useRxOptions } from '@/components/customer/rx-form';
import { SlotDropzone, useUploads } from '@/components/customer/scan-uploader';
import { ToothPicker } from '@/components/customer/tooth-picker';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field, Input, Textarea } from '@/components/ui/field';
import { EmptyState, ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { useCaseTypes, useTiers } from '@/lib/customer/api';
import {
  coverageLabel,
  formatPrice,
  formatTurnaround,
  shortName,
  teethLabel,
  validateTeeth,
} from '@/lib/customer/logic';
import { fmt, plural, useFormat, useLocale, useT } from '@/lib/i18n/client';
import { ScanQualityPanel } from '@/components/customer/scan-quality-panel';
import { track, trackConversion } from '@/lib/analytics';
import { useIntakeLimits } from './intake-limits';
import { VoiceNoteField } from './voice-note';

/** Upload first (founder, 2026-12): files → one details page → review. */
type Step = 'upload' | 'details' | 'review';
const STEPS: { key: Step }[] = [{ key: 'upload' }, { key: 'details' }, { key: 'review' }];

interface Item {
  key: string;
  caseTypeCode: string | null;
  teeth: number[];
  rx: Record<string, unknown>;
  patientRef: string;
  tierCode: string;
  intakeNote: string;
  caseId: string | null;
  reference: string | null;
  /** Files already on the server (resumed draft), by slot. */
  existing: { slot: string | null; kind: string }[];
}

const newItem = (): Item => ({
  key: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  caseTypeCode: null,
  teeth: [],
  rx: {},
  patientRef: '',
  tierCode: 'STANDARD',
  intakeNote: '',
  caseId: null,
  reference: null,
  existing: [],
});

function tierRange(t: TierDto) {
  return {
    min:
      t.minDurationMinutes ?? TIER_SEEDS.find((x) => x.code === t.code)?.minDurationMinutes ?? null,
    max: t.maxDurationMinutes ?? t.durationMinutes,
  };
}

/**
 * New order, upload first: 1 Upload (scan files, other attachments, comment,
 * voice note — the draft is created on the first file with no case type,
 * POST /v1/cases/intake) → 2 Details on one page (case type, teeth when
 * needed, Rx, turnaround — PATCH sets the real case type) → 3 Review & submit
 * with the price the customer saw (BR-41). More cases can be added at review.
 */
export function NewOrder({ draftId }: { draftId: string | null }) {
  const t = useT('account');
  const draft = useQuery({
    queryKey: ['draft', draftId],
    queryFn: () => api.cases.get(draftId!),
    enabled: !!draftId,
    staleTime: Infinity,
  });
  if (draftId && draft.isPending)
    return (
      <>
        <PageHeader title={t.newOrder.title} back={{ href: '/app/cases', label: t.common.cases }} />
        <Card className="relative">
          <LoadingBlock rows={6} />
        </Card>
      </>
    );
  const c = draft.data?.status === 'DRAFT' ? draft.data : null;
  const initial: Item | null = c
    ? {
        ...newItem(),
        caseTypeCode: c.caseTypeCode === UNSPECIFIED_CASE_TYPE ? null : c.caseTypeCode,
        teeth: c.teeth,
        rx: c.rx,
        patientRef: c.patientReference ?? '',
        tierCode: c.tierCode,
        intakeNote: c.intakeNote ?? '',
        caseId: c.id,
        reference: c.reference,
        existing: c.files
          .filter((f) => f.uploadStatus === 'UPLOADED')
          .map((f) => ({ slot: f.slot, kind: f.kind })),
      }
    : null;
  return <Wizard key={c?.id ?? 'new'} initial={initial} />;
}

const SCAN_KINDS = new Set([
  'SCAN_PREP',
  'SCAN_OPPOSING',
  'SCAN_BITE',
  'SCAN_ARCH',
  'SCANNER_EXPORT_ZIP',
]);

function Wizard({ initial }: { initial: Item | null }) {
  const tAll = useT('account');
  const t = tAll.newOrder;
  const locale = useLocale();
  const f = useFormat();
  const caseLabel = (it: Item, i: number) => it.reference ?? fmt(t.caseN, { n: i + 1 });
  const qc = useQueryClient();
  const types = useCaseTypes();
  const uploads = useUploads();
  // Scan / other-attachment / voice limits from the admin setting files.intake.
  const { limits: intakeLimits, slots: INTAKE_SLOTS } = useIntakeLimits();
  const [items, setItems] = useState<Item[]>(() => [initial ?? newItem()]);
  const [current, setCurrent] = useState(0);
  const [step, setStep] = useState<Step>(() =>
    initial?.existing.some((f) => SCAN_KINDS.has(f.kind)) ? 'details' : 'upload',
  );
  const [rxIssues, setRxIssues] = useState<RxIssue[]>([]);
  const [teethError, setTeethError] = useState<string | null>(null);
  const [slotErrors, setSlotErrors] = useState<Record<string, string | null>>({});
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<
    { id: string; reference: string; status: string; label: string; dueAt: string | null }[] | null
  >(null);
  const drafts = useRef(new Map<string, Promise<string>>());

  const item = items[current]!;
  const typeOf = (code: string | null) => types.data?.find((t) => t.code === code);
  const ct = typeOf(item.caseTypeCode);
  const patch = (p: Partial<Item>, idx = current) =>
    setItems((l) => l.map((x, i) => (i === idx ? { ...x, ...p } : x)));
  const rxOptions = useRxOptions(ct?.rxForm ?? null);

  const quotes = useQueries({
    queries: items.map((it) => {
      const t = typeOf(it.caseTypeCode);
      return {
        queryKey: ['quote', it.caseTypeCode, it.tierCode, it.teeth.join(',')],
        queryFn: () =>
          api.quotes.create({
            caseTypeCode: it.caseTypeCode!,
            tierCode: it.tierCode,
            teeth: it.teeth,
            ...(t?.minUnits == null ? { units: 1 } : {}),
          }),
        enabled:
          !!t &&
          (t.minUnits == null || validateTeeth(t, it.teeth) === null) &&
          (step === 'details' || step === 'review'),
        staleTime: 30_000,
      };
    }),
  });
  const quoteOf = (i: number): QuoteResponse | undefined => quotes[i]?.data;

  const mine = uploads.items.filter((u) => u.caseId === item.caseId && item.caseId);
  const scanDone =
    mine.some((u) => u.slot === 'scan' && u.state === 'done') ||
    item.existing.some((f) => SCAN_KINDS.has(f.kind));
  const uploadReady = scanDone && !uploads.busy && !voiceBusy;
  const stepIndex = STEPS.findIndex((s) => s.key === step);

  /** The case's intake draft (no case type yet) — created once, on the first file. */
  function ensureDraft(idx = current): Promise<string> {
    const it = items[idx]!;
    if (it.caseId) return Promise.resolve(it.caseId);
    let p = drafts.current.get(it.key);
    if (!p) {
      p = api.cases
        .intake(
          it.intakeNote.trim() ? { intakeNote: it.intakeNote.trim() } : {},
          `intake-${it.key}`,
        )
        .then((c) => {
          patch({ caseId: c.id, reference: c.reference }, idx);
          track('order_started', {
            case_id: c.id,
            case_type: UNSPECIFIED_CASE_TYPE,
            tier: it.tierCode,
            entry: 'web_new_order',
          });
          return c.id;
        });
      p.catch(() => drafts.current.delete(it.key));
      drafts.current.set(it.key, p);
    }
    return p;
  }

  async function addFiles(slot: InputSlot, files: File[]) {
    let already = mine.filter((u) => u.slot === slot.code && u.state !== 'error').length;
    const ok: File[] = [];
    const bad: string[] = [];
    for (const f of files) {
      const issue = checkSlotFile(slot, f.name, f.size, already);
      if (issue) bad.push(issue);
      else {
        ok.push(f);
        already += 1;
      }
    }
    setSlotErrors((e) => ({ ...e, [slot.code]: bad.length ? bad.join(' · ') : null }));
    if (!ok.length) return;
    try {
      const id = await ensureDraft();
      uploads.add(id, slot, ok);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  function pickType(t: CaseTypeDto) {
    patch({
      caseTypeCode: t.code,
      rx: { ...rxDefaults(t.rxForm), ...(item.caseTypeCode === t.code ? item.rx : {}) },
      teeth: item.caseTypeCode === t.code ? item.teeth : [],
      tierCode: t.eligibleTierCodes.includes(item.tierCode)
        ? item.tierCode
        : (t.eligibleTierCodes[0] ?? 'STANDARD'),
    });
    setTeethError(null);
    setRxIssues([]);
  }

  function validateCurrent(): boolean {
    if (!ct) {
      setError(t.chooseType);
      return false;
    }
    const tErr = ct.minUnits != null ? validateTeeth(ct, item.teeth) : null;
    setTeethError(tErr);
    const lists = Object.fromEntries(
      Object.entries(rxOptions).map(([k, v]) => [k, v.map((o) => o.value)]),
    );
    const issues = ct.rxForm ? validateRx(ct.rxForm, item.rx, lists) : [];
    setRxIssues(issues);
    return !tErr && issues.length === 0;
  }

  const saveItem = (it: Item) =>
    api.cases.update(it.caseId!, {
      caseTypeCode: it.caseTypeCode!,
      tierCode: it.tierCode,
      teeth: it.teeth.map((fdi) => ({ fdi, role: 'PREP' })),
      rx: it.rx,
      intakeNote: it.intakeNote.trim(),
      ...(it.patientRef.trim() ? { patientReference: it.patientRef.trim() } : {}),
    });

  async function next() {
    setError(null);
    if (step === 'upload') {
      if (!uploadReady) return;
      setStep('details');
      return;
    }
    if (step === 'details') {
      if (!validateCurrent() || !item.caseId) return;
      setBusy(true);
      try {
        await saveItem(item);
        setStep('review');
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setBusy(false);
      }
      return;
    }
    if (step === 'review') return submit();
  }

  function addCase() {
    setItems((l) => [...l, newItem()]);
    setCurrent(items.length);
    setRxIssues([]);
    setTeethError(null);
    setSlotErrors({});
    setStep('upload');
  }

  function editCase(i: number) {
    setCurrent(i);
    setRxIssues([]);
    setTeethError(null);
    setStep('details');
  }

  async function removeCase(i: number) {
    const it = items[i]!;
    if (it.caseId) await api.cases.remove(it.caseId).catch(() => undefined);
    setItems((l) => l.filter((_, k) => k !== i));
    setCurrent(0);
  }

  async function submit() {
    setBusy(true);
    setError(null);
    const out: NonNullable<typeof done> = [];
    try {
      for (let i = 0; i < items.length; i++) {
        const it = items[i]!;
        const q = quoteOf(i);
        if (!it.caseId || !it.caseTypeCode)
          throw new Error(fmt(t.addDetailsFirst, { ref: caseLabel(it, i) }));
        if (!q) throw new Error(t.pricesLoading);
        await saveItem(it);
        try {
          const c = await api.cases.submit(it.caseId, {
            expectedTotalMinor: q.totalMinor,
            acceptedPolicyVersions: [],
          });
          trackConversion(
            'order_submitted',
            {
              case_id: c.id,
              case_type: it.caseTypeCode ?? undefined,
              tier: it.tierCode,
              teeth: it.teeth.length,
              value_minor: q.totalMinor,
              currency: q.currency,
            },
            { dedupeKey: c.id },
          );
          out.push({
            id: c.id,
            reference: c.reference,
            status: c.status,
            label: c.statusLabel,
            dueAt: c.slaDueAt,
          });
        } catch (e) {
          if (isApiError(e) && e.status === 412 && /price/i.test(e.message)) {
            void qc.invalidateQueries({ queryKey: ['quote'] });
            throw new Error(fmt(t.priceChanged, { ref: it.reference ?? t.aCase }));
          }
          if (isApiError(e) && (e.status === 422 || e.status === 412))
            throw new Error(`${caseLabel(it, i)}: ${e.message}`);
          throw e;
        }
      }
      void qc.invalidateQueries({ queryKey: ['cases'] });
      void qc.invalidateQueries({ queryKey: ['notifications'] });
      void qc.invalidateQueries({ queryKey: ['billing'] });
      setDone(out);
    } catch (e) {
      // Already-submitted cases stay submitted; keep only the rest in the wizard.
      if (out.length) setItems((l) => l.filter((x) => !out.some((o) => o.id === x.caseId)));
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <>
        <PageHeader title={t.sentTitle} />
        <Card
          className="relative mx-auto flex max-w-2xl flex-col items-center gap-3 py-10 text-center"
          aria-live="polite"
        >
          <CircleCheck className="size-16 text-success-icon" strokeWidth={1.5} aria-hidden />
          <h2 className="font-heading text-h-2 font-bold text-ink">
            {done.length === 1
              ? fmt(t.oneIsIn, { ref: done[0]!.reference })
              : plural(locale, done.length, t.manyAreIn)}
          </h2>
          <p className="max-w-md text-small text-ink-muted">{t.sentBody}</p>
          <ul className="my-2 w-full max-w-md divide-y divide-border text-start">
            {done.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2.5">
                <Link href={`/app/cases/${d.id}`} className="font-semibold">
                  {d.reference}
                </Link>
                <span className="flex items-center gap-2 text-caption text-ink-muted">
                  {d.dueAt ? fmt(t.due, { date: f.dateTime(d.dueAt) }) : null}
                  <CaseStatusBadge status={d.status} label={d.label} />
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href={done.length === 1 ? `/app/cases/${done[0]!.id}` : '/app/cases'}
              className={cn(buttonVariants({ size: 'lg' }), 'no-underline hover:text-on-accent')}
            >
              {done.length === 1 ? t.trackCase : t.viewCases}
            </Link>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => {
                setDone(null);
                setItems([newItem()]);
                setCurrent(0);
                setStep('upload');
              }}
            >
              {t.sendAnother}
            </Button>
          </div>
        </Card>
      </>
    );

  const total = items.reduce(
    (acc, _it, i) => {
      const q = quoteOf(i);
      if (!q) return { ...acc, pending: true };
      const pay =
        q.coverage && q.coverage.status !== 'NO_PLAN' ? q.coverage.payMinor : q.totalMinor;
      return {
        ...acc,
        minor: acc.minor + pay,
        currency: q.currency,
        credits: acc.credits + (q.coverage?.debitCenti ?? 0),
      };
    },
    { minor: 0, currency: '', credits: 0, pending: false },
  );
  const latestDue = items
    .map((_, i) => quoteOf(i)?.estimatedDueAt)
    .filter(Boolean)
    .sort()
    .at(-1);
  const allCovered = items.every((_, i) => quoteOf(i)?.coverage?.coveredByCredits);
  const filesOf = (it: Item) =>
    uploads.items.filter((u) => u.caseId === it.caseId && it.caseId && u.state === 'done').length +
    it.existing.filter((f) => f.kind !== 'VOICE_NOTE').length;

  return (
    <>
      <PageHeader title={t.title} back={{ href: '/app', label: tAll.common.home }} />
      <ol className="relative mb-6 flex flex-wrap gap-2" aria-label={t.orderSteps}>
        {STEPS.map((s, i) => {
          const state = i < stepIndex ? 'done' : i === stepIndex ? 'current' : 'todo';
          const reachable = i < stepIndex;
          return (
            <li key={s.key}>
              <button
                type="button"
                disabled={!reachable}
                onClick={() => setStep(s.key)}
                aria-current={state === 'current' ? 'step' : undefined}
                className={cn(
                  'inline-flex h-9 items-center gap-2 rounded-pill px-4 text-small font-semibold',
                  state === 'current'
                    ? 'bg-pill text-ink'
                    : state === 'done'
                      ? 'bg-on-dark/15 text-on-dark hover:bg-on-dark/25'
                      : 'bg-on-dark/5 text-on-dark-muted',
                )}
              >
                <span
                  className={cn(
                    'flex size-5 items-center justify-center rounded-pill text-caption',
                    state === 'current' ? 'bg-ink text-on-dark' : 'bg-on-dark/20',
                  )}
                >
                  {state === 'done' ? <Check className="size-3" aria-hidden /> : i + 1}
                </span>
                {t.steps[s.key]}
              </button>
            </li>
          );
        })}
      </ol>

      <div className="relative grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          {items.length > 1 && step !== 'review' ? (
            <p className="text-small font-semibold text-on-dark">
              {fmt(t.caseNOfM, { n: current + 1, total: items.length })}
              {item.reference ? ` · ${item.reference}` : ''}
            </p>
          ) : null}

          {step === 'upload' ? (
            <Card>
              <CardHeader title={t.uploadTitle} description={t.uploadBody} />
              <div className="flex flex-col gap-6">
                {item.existing.length ? (
                  <p className="inline-flex items-center gap-1.5 text-caption font-semibold text-success">
                    <CircleCheck className="size-3.5" aria-hidden />{' '}
                    {plural(locale, item.existing.length, t.alreadyUploaded)}
                  </p>
                ) : null}
                {INTAKE_SLOTS.map((s) => (
                  <div key={s.code} className="flex flex-col gap-1.5">
                    <SlotDropzone
                      slot={s}
                      items={mine.filter((u) => u.slot === s.code)}
                      uploads={uploads}
                      onFiles={(files) => addFiles(s, files)}
                    />
                    <p className="text-caption text-ink-muted">
                      {fmt(tAll.uploader.sizeLimit, {
                        mb: Math.round((s.maxBytes ?? 0) / 1024 / 1024),
                        n: s.maxFiles,
                      })}
                    </p>
                    {slotErrors[s.code] ? (
                      <p role="alert" className="text-caption text-danger">
                        {slotErrors[s.code]}
                      </p>
                    ) : null}
                  </div>
                ))}
                <Field label={t.commentLabel} htmlFor="intake-note" hint={t.commentHint}>
                  <Textarea
                    id="intake-note"
                    rows={3}
                    maxLength={INTAKE_NOTE_MAX}
                    value={item.intakeNote}
                    onChange={(e) => patch({ intakeNote: e.target.value })}
                  />
                </Field>
                <VoiceNoteField
                  limits={intakeLimits}
                  key={item.key}
                  ensureCase={() => ensureDraft()}
                  onUploaded={() => undefined}
                  onBusy={setVoiceBusy}
                />
              </div>
              <ScanQualityPanel
                caseId={item.caseId}
                watch={mine.filter((u) => u.state === 'done').length}
                className="mt-6 border-0 p-0 shadow-none"
              />
            </Card>
          ) : null}

          {step === 'details' ? (
            <>
              <Card>
                <CardHeader title={t.whatDesigning} />
                {types.isPending ? (
                  <LoadingBlock rows={4} />
                ) : types.isError ? (
                  <ErrorState error={types.error} onRetry={() => types.refetch()} />
                ) : !types.data.length ? (
                  <EmptyState title={t.noCaseTypes} />
                ) : (
                  <div
                    className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                    role="radiogroup"
                    aria-label={t.caseType}
                  >
                    {types.data.map((ty) => {
                      const on = item.caseTypeCode === ty.code;
                      return (
                        <button
                          key={ty.code}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => pickType(ty)}
                          data-testid={`type-${ty.code}`}
                          className={cn(
                            'flex flex-col items-start gap-1 rounded-card border p-4 text-start transition-colors',
                            on
                              ? 'border-2 border-focus-border bg-accent-soft'
                              : 'border-border bg-surface-raised hover:bg-lime-200',
                          )}
                        >
                          <span className="font-semibold text-ink">{shortName(ty.name)}</span>
                          <span className="text-caption text-ink-muted">
                            {(t.category as Record<string, string>)[ty.category] ??
                              ty.category.charAt(0) + ty.category.slice(1).toLowerCase()}{' '}
                            ·{' '}
                            {(t.pricedPer as Record<string, string>)[ty.basis] ??
                              t.pricedPer.PER_CASE}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </Card>

              {ct && ct.minUnits != null ? (
                <Card>
                  <CardHeader
                    title={t.selectTeeth}
                    description={`${t.fdi} · ${
                      ct.maxUnits && ct.maxUnits === ct.minUnits
                        ? plural(locale, ct.minUnits, t.teethCount)
                        : ct.maxUnits
                          ? fmt(t.teethRange, { min: ct.minUnits, max: ct.maxUnits })
                          : fmt(t.teethAtLeast, { min: ct.minUnits })
                    }${ct.requiresConsecutiveTeeth ? `, ${t.consecutive}` : ''}`}
                    actions={
                      item.teeth.length ? (
                        <span className="text-small font-semibold text-ink">
                          {teethLabel(item.teeth)}
                        </span>
                      ) : null
                    }
                  />
                  <ToothPicker
                    selected={item.teeth}
                    onToggle={(n) => {
                      setTeethError(null);
                      patch({
                        teeth: item.teeth.includes(n)
                          ? item.teeth.filter((x) => x !== n)
                          : [...item.teeth, n].sort((a, b) => a - b),
                      });
                    }}
                  />
                  {teethError ? (
                    <p role="alert" className="mt-3 text-small text-danger">
                      {teethError}
                    </p>
                  ) : null}
                </Card>
              ) : null}

              {ct ? (
                <Card>
                  <CardHeader
                    title={fmt(t.prescription, { type: shortName(ct.name) })}
                    description={t.prescriptionBody}
                  />
                  <div className="flex flex-col gap-4">
                    <Field label={t.patientRef} htmlFor="patient-ref" hint={t.patientRefHint}>
                      <Input
                        id="patient-ref"
                        maxLength={64}
                        value={item.patientRef}
                        onChange={(e) => patch({ patientRef: e.target.value })}
                        className="max-w-xs"
                      />
                    </Field>
                    {ct.rxForm ? (
                      <RxFormFields
                        form={ct.rxForm}
                        value={item.rx}
                        onChange={(rx) => patch({ rx })}
                        issues={rxIssues}
                        options={rxOptions}
                      />
                    ) : (
                      <p className="text-small text-ink-muted">{t.noRxFields}</p>
                    )}
                  </div>
                </Card>
              ) : null}

              {ct ? (
                <TierChoice
                  item={item}
                  ct={ct}
                  quote={quoteOf(current)}
                  quoteError={quotes[current]?.error}
                  onPick={(tierCode) => patch({ tierCode })}
                  label={caseLabel(item, current)}
                />
              ) : null}
            </>
          ) : null}

          {step === 'review' ? (
            <Card>
              <CardHeader title={t.reviewTitle} description={t.reviewBody} />
              <ul className="flex flex-col gap-3">
                {items.map((it, i) => {
                  const ty = typeOf(it.caseTypeCode);
                  const q = quoteOf(i);
                  const cov = q
                    ? coverageLabel(q.coverage, (m) => formatPrice(m, q.currency), q.totalMinor)
                    : null;
                  const rxBits = (ty?.rxForm?.fields ?? [])
                    .filter(
                      (f) =>
                        it.rx[f.key] !== undefined && it.rx[f.key] !== '' && f.type !== 'textarea',
                    )
                    .slice(0, 4)
                    .map(
                      (f) => `${f.label}: ${String(it.rx[f.key]).replace(/_/g, ' ').toLowerCase()}`,
                    );
                  return (
                    <li
                      key={it.key}
                      className="flex flex-wrap items-start gap-4 rounded-card border border-border bg-surface-raised p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-ink">
                          {caseLabel(it, i)} · {ty ? shortName(ty.name) : t.detailsNeeded}{' '}
                          {it.teeth.length ? `· ${teethLabel(it.teeth)}` : ''}
                        </p>
                        <p className="text-small text-ink-muted">
                          {(t.tier as Record<string, string>)[it.tierCode] ??
                            it.tierCode.charAt(0) + it.tierCode.slice(1).toLowerCase()}{' '}
                          · {plural(locale, filesOf(it), t.files)}
                          {it.patientRef ? ` · ${fmt(t.ref, { ref: it.patientRef })}` : ''}
                        </p>
                        {it.intakeNote.trim() ? (
                          <p className="mt-1 text-caption text-ink-muted">
                            “{it.intakeNote.trim()}”
                          </p>
                        ) : null}
                        {rxBits.length ? (
                          <p className="mt-1 text-caption text-ink-muted capitalize">
                            {rxBits.join(' · ')}
                          </p>
                        ) : null}
                      </div>
                      <div className="text-end">
                        <p
                          className={cn(
                            'font-heading font-bold',
                            cov?.covered ? 'text-success' : 'text-ink',
                          )}
                        >
                          {cov ? cov.primary : '…'}
                        </p>
                        {cov?.secondary ? (
                          <p className="text-caption text-ink-muted">{cov.secondary}</p>
                        ) : null}
                      </div>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="iconSm"
                          aria-label={fmt(t.edit, { name: caseLabel(it, i) })}
                          onClick={() => editCase(i)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        {items.length > 1 ? (
                          <Button
                            variant="ghost"
                            size="iconSm"
                            aria-label={fmt(t.removeCase, { name: caseLabel(it, i) })}
                            onClick={() => void removeCase(i)}
                          >
                            <Trash2 className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {items.map((it) => (
                <ScanQualityPanel key={`sq-${it.key}`} caseId={it.caseId} className="mt-3" />
              ))}
              {items.length < 20 ? (
                <Button variant="ghost" className="mt-3" onClick={addCase} data-testid="add-case">
                  <Plus className="size-4" aria-hidden /> {t.addCase}
                </Button>
              ) : null}
            </Card>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-md bg-danger-bg px-4 py-3 text-small text-danger">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="secondary"
              disabled={stepIndex === 0 || busy}
              onClick={() => setStep(STEPS[Math.max(0, stepIndex - 1)]!.key)}
            >
              {tAll.common.back}
            </Button>
            <Button
              size="lg"
              onClick={next}
              loading={busy}
              disabled={
                (step === 'upload' && !uploadReady) ||
                (step === 'details' && !item.caseTypeCode) ||
                (step === 'review' && total.pending)
              }
              data-testid="wizard-next"
            >
              {step === 'review'
                ? items.length > 1
                  ? plural(locale, items.length, t.submitN)
                  : t.submitOrder
                : tAll.common.continue}
            </Button>
          </div>
          {step === 'upload' && !uploadReady ? (
            <p className="-mt-3 text-end text-caption text-on-dark-muted-gradient">
              {uploads.busy || voiceBusy ? t.waitingUploads : t.addScan}
            </p>
          ) : null}
        </div>

        <aside className="xl:sticky xl:top-6 xl:self-start" aria-label={t.summary}>
          <Card>
            <CardHeader title={t.summary} />
            <ul className="flex flex-col gap-2.5 text-small">
              {items.map((it, i) => {
                const ty = typeOf(it.caseTypeCode);
                const q = quoteOf(i);
                const cov = q
                  ? coverageLabel(q.coverage, (m) => formatPrice(m, q.currency), q.totalMinor)
                  : null;
                return (
                  <li key={it.key} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 text-ink">
                      {ty ? shortName(ty.name) : t.caseTypeNext}
                      {it.teeth.length ? (
                        <span className="text-ink-muted"> · {teethLabel(it.teeth)}</span>
                      ) : null}
                    </span>
                    <span
                      className={cn(
                        'flex-none font-semibold tabular-nums',
                        cov?.covered ? 'text-success' : 'text-ink',
                      )}
                    >
                      {cov ? (cov.covered ? t.credits : cov.primary) : '—'}
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-4 flex items-baseline justify-between border-t border-border pt-4">
              <span className="text-small text-ink-muted">{t.estimatedTotal}</span>
              <span
                className="font-heading text-h-2 font-bold text-ink tabular-nums"
                data-testid="order-total"
              >
                {total.pending || !total.currency
                  ? '—'
                  : allCovered
                    ? t.covered
                    : formatPrice(total.minor, total.currency)}
              </span>
            </div>
            {total.credits > 0 ? (
              <p className="mt-3 flex items-start gap-2 rounded-md bg-lime-200 px-3 py-2 text-caption text-forest-800">
                <Sparkles className="mt-0.5 size-3.5 flex-none" aria-hidden />
                {fmt(t.usesCredits, {
                  label: allCovered ? t.coveredByCredits : t.partlyCovered,
                  credits: f.number(total.credits / 100),
                })}
              </p>
            ) : (
              <p className="mt-3 rounded-md bg-lime-200 px-3 py-2 text-caption text-forest-800">
                {t.payAfterApproval}
              </p>
            )}
            {latestDue ? (
              <p className="mt-3 text-caption text-ink-muted">
                {fmt(t.dueIfNow, { date: f.dateTime(latestDue) })}
              </p>
            ) : null}
          </Card>
        </aside>
      </div>
    </>
  );
}

function TierChoice({
  item,
  ct,
  quote,
  quoteError,
  onPick,
  label,
}: {
  item: Item;
  ct: CaseTypeDto | undefined;
  quote: QuoteResponse | undefined;
  quoteError: unknown;
  onPick: (code: string) => void;
  label: string;
}) {
  const t = useT('account').newOrder;
  const f = useFormat();
  const tiers = useTiers(item.caseTypeCode ?? undefined);
  const eligible = useMemo(
    () => (tiers.data ?? []).filter((t) => !ct || ct.eligibleTierCodes.includes(t.code)),
    [tiers.data, ct],
  );
  return (
    <Card>
      <CardHeader title={fmt(t.turnaround, { label })} description={t.turnaroundBody} />
      {tiers.isPending ? (
        <LoadingBlock rows={2} />
      ) : tiers.isError ? (
        <ErrorState error={tiers.error} onRetry={() => tiers.refetch()} />
      ) : (
        <div
          className="grid gap-3 md:grid-cols-3"
          role="radiogroup"
          aria-label={fmt(t.turnaroundFor, { label })}
        >
          {eligible.map((tier) => {
            const on = item.tierCode === tier.code;
            const alt = quote?.tiers.find((x) => x.tierCode === tier.code);
            const available = tier.available && (alt?.available ?? true);
            const r = tierRange(tier);
            const isCurrent = on && quote;
            const cov = isCurrent
              ? coverageLabel(
                  quote.coverage,
                  (m) => formatPrice(m, quote.currency),
                  quote.totalMinor,
                )
              : null;
            return (
              <button
                key={tier.code}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={!available}
                onClick={() => onPick(tier.code)}
                data-testid={`tier-${tier.code}`}
                className={cn(
                  'flex flex-col items-start gap-1 rounded-card border p-4 text-start',
                  on
                    ? 'border-2 border-focus-border bg-accent-soft'
                    : 'border-border bg-surface-raised hover:bg-lime-200',
                  !available && 'cursor-not-allowed opacity-50',
                )}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="font-semibold text-ink">
                    {(t.tier as Record<string, string>)[tier.code] ?? shortName(tier.name)}
                  </span>
                  {tier.code === 'RUSH' ? <Badge tone="limeStrong">{t.fastest}</Badge> : null}
                </span>
                <span className="font-heading text-h-3 font-bold text-ink">
                  {formatTurnaround(r.max, r.min)}
                </span>
                <span
                  className={cn(
                    'text-small tabular-nums',
                    cov?.covered ? 'font-semibold text-success' : 'text-ink-muted',
                  )}
                >
                  {cov
                    ? cov.primary
                    : alt && quote
                      ? formatPrice(alt.totalMinor, quote.currency)
                      : '…'}
                </span>
                {!available ? (
                  <span className="text-caption text-warning">
                    {tier.nextAvailableAt
                      ? fmt(t.opens, { date: f.dateTime(tier.nextAvailableAt) })
                      : t.unavailable}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
      {quoteError ? (
        <p className="mt-3 text-small text-danger">
          {fmt(t.couldNotPrice, { error: errorMessage(quoteError) })}
        </p>
      ) : null}
    </Card>
  );
}
