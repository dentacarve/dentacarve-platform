'use client';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Checkbox, Field, Textarea } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { QC_REASONS, caseWork, qc } from '@/lib/api/adapter';
import { useAction } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { fmt, useFormat, useT, useLocale } from '@/lib/i18n/client';
import { checklistLabel } from '@/lib/i18n/qc-checklist';
import { RxSummary } from '@/components/domain/rx-summary';

export function QcReview({ id }: { id: string }) {
  const locale = useLocale();
  const router = useRouter();
  const d = useT('designer');
  const t = d.qc;
  const f = useFormat();
  const back = { href: '/designer/qc', label: t.title };
  const view = useQuery({ queryKey: ['qc-view', id], queryFn: () => qc.view(id) });
  const kase = useQuery({ queryKey: ['case', id], queryFn: () => caseWork.get(id) });
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [reasons, setReasons] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { run, busy } = useAction();

  if (view.isPending)
    return (
      <>
        <PageHeader back={back} title={d.common.loading} />
        <LoadingBlock rows={6} />
      </>
    );
  if (view.isError || !view.data)
    return (
      <>
        <PageHeader back={back} title={t.title} />
        <ErrorState error={view.error} onRetry={() => view.refetch()} />
      </>
    );

  const v = view.data.data;
  const required = v.checklist.filter((i) => i.required);
  const allPass = required.every((i) => checked[i.code]);
  const failedReasonCodes = v.checklist
    .filter((i) => i.required && !checked[i.code] && i.reasonCode)
    .map((i) => i.reasonCode!);

  async function submit(result: 'PASS' | 'FAIL') {
    setError(null);
    const reasonCodes = [...new Set([...reasons, ...(result === 'FAIL' ? failedReasonCodes : [])])];
    if (result === 'FAIL' && (!reasonCodes.length || notes.trim().length < 5)) {
      setError(t.failNeedsReason);
      return;
    }
    if (result === 'PASS' && !allPass) {
      setError(t.passNeedsAll);
      return;
    }
    const r = await run(
      result,
      () =>
        qc.review(id, {
          designVersionId: v.designVersionId ?? '',
          result,
          checklist: Object.fromEntries(v.checklist.map((i) => [i.code, !!checked[i.code]])),
          reasonCodes: result === 'FAIL' ? reasonCodes : [],
          notes: notes.trim() || undefined,
        }),
      {
        success: result === 'PASS' ? t.passed : t.returned,
        invalidate: [['qc-queue']],
      },
    );
    if (r) router.push('/designer/qc');
  }

  return (
    <>
      <PageHeader
        back={back}
        title={v.reference}
        eyebrow={fmt(t.eyebrow, { type: v.caseTypeCode, n: v.versionNumber ?? '' })}
        actions={<StubBadge show={view.data.source === 'stub'} className="bg-warning-bg" />}
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader title={t.checklist} description={t.checklistDescription} />
            {v.checklist.length === 0 ? (
              <EmptyState title={t.noChecklist} />
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {v.checklist.map((i) => (
                  <li key={i.code} className="flex items-center justify-between gap-3 py-2.5">
                    <Checkbox
                      checked={!!checked[i.code]}
                      onChange={(e) => setChecked((x) => ({ ...x, [i.code]: e.target.checked }))}
                      label={checklistLabel(i.label, locale)}
                    />
                    {i.required ? (
                      <Badge tone="outline">{t.required}</Badge>
                    ) : (
                      <span className="text-caption text-ink-muted">{t.optional}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title={t.rx} />
            {kase.data ? (
              <RxSummary rx={kase.data.data.rx} caseTypeCode={kase.data.data.caseTypeCode} />
            ) : kase.isError ? (
              <ErrorState error={kase.error} />
            ) : (
              <LoadingBlock rows={3} />
            )}
          </Card>
          <Card>
            <CardHeader title={t.previousReviews} />
            {v.reviews.length === 0 ? (
              <p className="text-small text-ink-muted">{t.firstQc}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {v.reviews.map((r) => (
                  <li key={r.id} className="rounded-md bg-surface-raised px-3 py-2 text-small">
                    <Badge tone={r.result === 'PASS' ? 'success' : 'danger'}>
                      {(t.result as Record<string, string>)[r.result] ?? r.result}
                    </Badge>{' '}
                    {fmt(d.common.versionShort, { n: r.versionNumber })} ·{' '}
                    {r.reviewerName ?? t.reviewer} · {f.dateTime(r.createdAt)}
                    {r.notes ? <p className="mt-1">{r.notes}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <Card className="h-max">
          <CardHeader title={t.decision} />
          <fieldset className="mb-4">
            <legend className="mb-2 text-label font-semibold">{t.failReasons}</legend>
            <div className="flex flex-wrap gap-2">
              {QC_REASONS.map((r) => {
                const on = reasons.includes(r.code) || failedReasonCodes.includes(r.code);
                return (
                  <button
                    key={r.code}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setReasons((x) =>
                        x.includes(r.code) ? x.filter((c) => c !== r.code) : [...x, r.code],
                      )
                    }
                    className={cn(
                      'rounded-pill border px-3 py-1 text-chip font-semibold',
                      on
                        ? 'border-danger bg-danger-bg text-danger'
                        : 'border-border bg-surface-raised text-ink',
                    )}
                  >
                    {(t.reasons as Record<string, string>)[r.code] ?? r.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <Field label={t.noteForDesigner} htmlFor="qc-notes" hint={t.noteHint}>
            <Textarea
              id="qc-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={4000}
            />
          </Field>
          {error ? (
            <p role="alert" className="mt-3 text-small text-danger">
              {error}
            </p>
          ) : null}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Button
              variant="danger"
              loading={busy === 'FAIL'}
              disabled={!!busy}
              onClick={() => submit('FAIL')}
            >
              <XCircle className="size-4" aria-hidden /> {t.fail}
            </Button>
            <Button
              loading={busy === 'PASS'}
              disabled={!!busy || !allPass}
              onClick={() => submit('PASS')}
            >
              <CheckCircle2 className="size-4" aria-hidden /> {t.pass}
            </Button>
          </div>
        </Card>
      </div>
    </>
  );
}
