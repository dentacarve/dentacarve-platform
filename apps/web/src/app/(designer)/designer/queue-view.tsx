'use client';
import type { QueueItem } from '@dd/shared';
import { isApiError } from '@dd/api-client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { useCatalog } from '@/components/domain/catalog';
import { SlaChip } from '@/components/domain/sla-chip';
import { PageHeader } from '@/components/shell/page-header';
import { useSession } from '@/components/shell/session-context';
import { Badge, TierBadge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, Meter, StatCard } from '@/components/ui/card';
import { Field, Select } from '@/components/ui/field';
import {
  EmptyState,
  ErrorState,
  errorMessage,
  LoadingBlock,
  StubBadge,
} from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { designer, isStubId } from '@/lib/api/adapter';
import { useAction, useNow } from '@/lib/api/hooks';
import { STUB_ME } from '@/lib/api/stubs';
import { cn } from '@/lib/cn';
import { fmt, plural, useLocale, useT } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/messages';

const TIER_RANK: Record<string, number> = { RUSH: 0, EXPRESS: 1, STANDARD: 2 };
/** Most urgent first; rush wins ties (FR-058). */
function byUrgency(a: QueueItem, b: QueueItem) {
  const ma = a.slaDueAt ? new Date(a.slaDueAt).getTime() : Infinity;
  const mb = b.slaDueAt ? new Date(b.slaDueAt).getTime() : Infinity;
  if (Math.abs(ma - mb) > 60_000) return ma - mb;
  return (TIER_RANK[a.tierCode] ?? 9) - (TIER_RANK[b.tierCode] ?? 9);
}

const statusLabel = (t: Messages['designer']['queue'], c: QueueItem, mine: boolean) => {
  const you = (label: string) => (mine ? fmt(t.youSuffix, { label }) : label);
  if (!c.assignedDesignerId) return { text: t.statusUnclaimed, tone: 'neutral' as const };
  if (c.status === 'REVISION_REQUESTED')
    return { text: you(fmt(t.statusRevision, { n: c.revisionCount })), tone: 'lime' as const };
  if (c.status === 'IN_QC') return { text: t.statusInQc, tone: 'success' as const };
  if (c.status === 'ON_HOLD') return { text: t.statusWaiting, tone: 'neutral' as const };
  if (mine && c.status === 'ASSIGNED')
    return { text: t.statusAssigned, tone: 'limeStrong' as const };
  return { text: you(t.statusInDesign), tone: 'lime' as const };
};

export function QueueView() {
  const session = useSession();
  const router = useRouter();
  const d = useT('designer');
  const t = d.queue;
  const c0 = d.common;
  const locale = useLocale();
  const casesN = (n: number) => plural(locale, n, c0.cases);
  const now = useNow(15_000);
  const { caseTypes, tiers } = useCatalog();
  const [tier, setTier] = useState('');
  const [type, setType] = useState('');
  const [scope, setScope] = useState<'both' | 'mine' | 'unassigned'>('both');
  const { run, busy } = useAction();
  const qc = useQueryClient();
  const [nexting, setNexting] = useState(false);
  const getNext = async () => {
    setNexting(true);
    try {
      const r = await designer.nextCase();
      if (!r) {
        toast.info(t.noCaseTitle, { description: t.noCaseBody });
        return;
      }
      toast.success(t.nextAssigned);
      await qc.invalidateQueries({ queryKey: ['designer-queue'] });
      router.push(`/designer/cases/${r.caseId}`);
    } catch (e) {
      if (isApiError(e) && e.status === 412)
        toast.error(t.cannotTakeTitle, { description: e.message || t.cannotTakeBody });
      else if (isApiError(e) && e.status === 403)
        toast.error(t.selfAssignOffTitle, { description: t.selfAssignOffBody });
      else toast.error(errorMessage(e));
    } finally {
      setNexting(false);
    }
  };

  const filters = { tierCode: tier || undefined, caseTypeCode: type || undefined };
  // Queue updates within 30 s of a status change (FR-058).
  const mine = useQuery({
    queryKey: ['designer-queue', 'mine', filters],
    queryFn: () => designer.queue({ ...filters, scope: 'mine' }),
    refetchInterval: 30_000,
  });
  const open = useQuery({
    queryKey: ['designer-queue', 'unassigned', filters],
    queryFn: () => designer.queue({ ...filters, scope: 'unassigned' }),
    refetchInterval: 30_000,
  });
  const profile = useQuery({
    queryKey: ['designer-profile'],
    queryFn: () => designer.profile(session.userId, session.name),
  });

  const meId = mine.data?.source === 'stub' ? STUB_ME : session.userId;
  const isMine = (c: QueueItem) => c.assignedDesignerId === meId;
  const rows = useMemo(() => {
    const m = scope === 'unassigned' ? [] : (mine.data?.data ?? []);
    const u = scope === 'mine' ? [] : (open.data?.data ?? []);
    const seen = new Set<string>();
    return [...m, ...u].filter((r) => !seen.has(r.caseId) && seen.add(r.caseId)).sort(byUrgency);
  }, [mine.data, open.data, scope]);

  const myRows = mine.data?.data ?? [];
  const revisions = myRows.filter((c) => c.status === 'REVISION_REQUESTED');
  const qcReturned = myRows.filter((c) => c.status === 'IN_DESIGN' && c.latestVersion > 0);
  const atRisk = myRows.filter((c) => c.slaRisk === 'AT_RISK' || c.slaRisk === 'BREACHED').length;
  const p = profile.data?.data;
  const stub = mine.data?.source === 'stub' || open.data?.source === 'stub';

  const claim = (c: QueueItem) =>
    run(`claim-${c.caseId}`, () => designer.claim(c.caseId), {
      success: fmt(t.claimed, { reference: c.reference }),
      invalidate: [['designer-queue']],
    }).then((r) => {
      if (r && !isStubId(c.caseId)) router.push(`/designer/cases/${c.caseId}`);
    });

  const shift =
    p?.shiftStartMinute != null && p.shiftEndMinute != null
      ? `${hm(p.shiftStartMinute)}–${hm(p.shiftEndMinute)}`
      : null;

  return (
    <>
      <PageHeader
        eyebrow={fmt(t.eyebrow, {
          name: session.name,
          kind: p?.isFreelancer ? t.freelancer : t.inHouse,
        })}
        title={t.title}
        actions={
          <>
            {p ? (
              <span
                className={cn(
                  'inline-flex items-center gap-2 rounded-pill px-3 py-1.5 text-caption font-semibold',
                  p.onShift ? 'bg-lime-200 text-forest-800' : 'bg-surface-raised text-ink',
                )}
              >
                <span
                  className={cn(
                    'size-2 rounded-full',
                    p.onShift ? 'bg-forest-700' : 'bg-ink-muted',
                  )}
                  aria-hidden
                />
                {p.onShift ? t.onShift : t.offShift}
                {shift ? ` ${shift}` : ''}
              </span>
            ) : null}
            <Button variant="onDark" loading={nexting} onClick={getNext}>
              <Sparkles className="size-4" aria-hidden /> {t.getNext}
            </Button>
          </>
        }
      />

      <div className="relative mb-6 grid gap-4 md:grid-cols-3">
        <StatCard
          label={t.capacity}
          value={p ? fmt(t.capacityValue, { active: p.activeCases, max: p.maxActiveCases }) : '—'}
          hint={
            p
              ? fmt(t.capacityHint, {
                  free: Math.max(0, p.maxActiveCases - p.activeCases),
                  skills: p.skills.map((s) => s.toLowerCase().replace(/_/g, ' ')).join(', '),
                })
              : undefined
          }
        >
          {p ? (
            <Meter value={p.activeCases} max={p.maxActiveCases} label={t.capacityMeter} />
          ) : null}
        </StatCard>
        <StatCard
          label={t.inQueue}
          value={casesN(myRows.length)}
          hint={fmt(t.inQueueHint, {
            units: myRows.reduce((s, c) => s + c.units, 0),
            open: open.data?.data.length ?? 0,
          })}
        />
        <StatCard
          label={t.atRisk}
          value={casesN(atRisk)}
          tone={atRisk ? 'danger' : 'default'}
          hint={t.atRiskHint}
        />
      </div>

      <Card className="relative mb-6">
        <CardHeader
          title={t.queueTitle}
          description={t.queueDescription}
          actions={
            <>
              <StubBadge show={stub} />
              <span className="text-caption text-ink-muted">{casesN(rows.length)}</span>
            </>
          }
        />
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <Field label={c0.tier} htmlFor="f-tier">
            <Select id="f-tier" value={tier} onChange={(e) => setTier(e.target.value)}>
              <option value="">{t.allTiers}</option>
              {tiers.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t.caseType} htmlFor="f-type">
            <Select id="f-type" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">{t.allCaseTypes}</option>
              {caseTypes.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={c0.status} htmlFor="f-scope">
            <Select
              id="f-scope"
              value={scope}
              onChange={(e) => setScope(e.target.value as typeof scope)}
            >
              <option value="both">{t.scopeBoth}</option>
              <option value="mine">{t.scopeMine}</option>
              <option value="unassigned">{t.scopeUnassigned}</option>
            </Select>
          </Field>
        </div>
        {mine.isPending || open.isPending ? (
          <LoadingBlock />
        ) : mine.isError ? (
          <ErrorState error={mine.error} onRetry={() => mine.refetch()} />
        ) : open.isError ? (
          <ErrorState error={open.error} onRetry={() => open.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState title={t.emptyTitle}>{t.emptyBody}</EmptyState>
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>{c0.caseId}</Th>
                  <Th>{c0.type}</Th>
                  <Th className="text-end">{c0.units}</Th>
                  <Th>{c0.tier}</Th>
                  <Th>{c0.dueIn}</Th>
                  <Th>{c0.status}</Th>
                  <Th className="text-end">{c0.action}</Th>
                </tr>
              </THead>
              <tbody>
                {rows.map((c) => {
                  const m = isMine(c);
                  const st = statusLabel(t, c, m);
                  return (
                    <Tr key={c.caseId}>
                      <Td className="font-mono text-[13px]">{c.reference}</Td>
                      <Td>{c.caseTypeName}</Td>
                      <Td className="text-end tabular-nums">{c.units}</Td>
                      <Td>
                        <TierBadge code={c.tierCode} name={c.tierName} />
                      </Td>
                      <Td>
                        <SlaChip dueAt={c.slaDueAt} risk={c.slaRisk} now={now} />
                      </Td>
                      <Td>
                        <Badge tone={st.tone}>{st.text}</Badge>
                      </Td>
                      <Td className="text-end">
                        {m ? (
                          <Link
                            href={`/designer/cases/${c.caseId}`}
                            className={buttonVariants({ size: 'sm' })}
                          >
                            {c0.open}
                          </Link>
                        ) : c.canClaim ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busy === `claim-${c.caseId}`}
                            onClick={() => claim(c)}
                          >
                            {t.claim}
                          </Button>
                        ) : (
                          <span className="text-caption text-ink-muted">
                            {c.assignedDesignerName ??
                              (c.assignedDesignerId ? t.taken : t.notYours)}
                          </span>
                        )}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={t.revisionsTitle} description={t.revisionsDescription} />
          {revisions.length === 0 ? (
            <EmptyState title={t.revisionsEmpty} />
          ) : (
            <ul className="divide-y divide-border rounded-card border border-border bg-surface-raised">
              {revisions.map((c) => (
                <li
                  key={c.caseId}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <p className="font-mono text-[13px] font-semibold">{c.reference}</p>
                    <p className="text-caption text-ink-muted">
                      {fmt(t.revShort, { type: c.caseTypeName, n: c.revisionCount })}
                    </p>
                  </div>
                  <SlaChip dueAt={c.slaDueAt} risk={c.slaRisk} now={now} />
                  <Link
                    href={`/designer/cases/${c.caseId}`}
                    className={buttonVariants({ size: 'sm' })}
                  >
                    {c0.open}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title={t.qcReturnedTitle} description={t.qcReturnedDescription} />
          {qcReturned.length === 0 ? (
            <EmptyState title={t.qcReturnedEmpty} />
          ) : (
            <ul className="divide-y divide-border rounded-card border border-border bg-surface-raised">
              {qcReturned.map((c) => (
                <li
                  key={c.caseId}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <p className="font-mono text-[13px] font-semibold">{c.reference}</p>
                    <p className="text-caption text-ink-muted">
                      {fmt(t.returnedShort, { type: c.caseTypeName, n: c.latestVersion })}
                    </p>
                  </div>
                  <Badge tone="danger">{t.qcFail}</Badge>
                  <Link
                    href={`/designer/cases/${c.caseId}`}
                    className={buttonVariants({ size: 'sm' })}
                  >
                    {t.fix}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

function hm(m: number) {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
