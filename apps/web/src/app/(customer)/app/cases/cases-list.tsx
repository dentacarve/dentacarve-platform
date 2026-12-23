'use client';
import { ClipboardList, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { CaseStatusBadge, IntakeBadge, SlaText, TierPill } from '@/components/customer/bits';
import { PageHeader } from '@/components/shell/page-header';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { useNow } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { useCases, useCaseTypes } from '@/lib/customer/api';
import { caseMatchesFilter, type CaseFilter } from '@/lib/customer/logic';
import { useCaseLabels } from '@/lib/i18n/case-labels';
import { fmt, useFormat, useT } from '@/lib/i18n/client';

const FILTERS: { key: CaseFilter }[] = [
  { key: 'active' },
  { key: 'review' },
  { key: 'done' },
  { key: 'all' },
];

/** Cases (app tabs Active / To approve / Done) + search, type and tier filters. */
export function CasesList({
  initialQ,
  initialFilter,
}: {
  initialQ: string;
  initialFilter?: string;
}) {
  const router = useRouter();
  const t = useT('portal');
  const tc = t.cases;
  const L = useCaseLabels();
  const f = useFormat();
  const now = useNow();
  const [q, setQ] = useState(initialQ);
  const [debounced, setDebounced] = useState(initialQ);
  const [filter, setFilter] = useState<CaseFilter>(
    FILTERS.some((f) => f.key === initialFilter)
      ? (initialFilter as CaseFilter)
      : initialQ
        ? 'all'
        : 'active',
  );
  const [type, setType] = useState('');
  const [tier, setTier] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  // Server search: case ID (partial) or patient reference (exact match, API rule); two digits = tooth, matched client-side.
  const casesQ = useCases({
    ...(debounced && !/^\d{2}$/.test(debounced) ? { q: debounced } : {}),
    ...(type ? { caseTypeCode: type } : {}),
    ...(tier ? { tierCode: tier } : {}),
  });
  const types = useCaseTypes();
  const items = useMemo(() => casesQ.data?.items ?? [], [casesQ.data]);
  const counts = useMemo(
    () =>
      Object.fromEntries(
        FILTERS.map((f) => [f.key, items.filter((c) => caseMatchesFilter(c.status, f.key)).length]),
      ),
    [items],
  );
  const visible = useMemo(() => {
    const tooth = /^\d{2}$/.test(debounced) ? Number(debounced) : null;
    return items
      .filter((c) => caseMatchesFilter(c.status, filter))
      .filter((c) => (tooth ? c.teeth.includes(tooth) : true))
      .sort(
        (a, b) =>
          Number(b.status === 'PREVIEW_READY') - Number(a.status === 'PREVIEW_READY') ||
          Date.parse(b.updatedAt) - Date.parse(a.updatedAt),
      );
  }, [items, filter, debounced]);

  return (
    <>
      <PageHeader
        title={t.meta.cases}
        actions={
          <Link
            href="/app/new"
            className={cn(buttonVariants(), 'no-underline hover:text-on-accent')}
          >
            <Plus className="size-4" aria-hidden /> {t.common.newOrder}
          </Link>
        }
      />
      <div
        className="relative mb-5 flex flex-wrap gap-2"
        role="tablist"
        aria-label={tc.filterLabel}
      >
        {FILTERS.map((f) => (
          <button
            key={f.key}
            role="tab"
            type="button"
            aria-selected={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              'h-9 rounded-pill px-4 text-small font-semibold',
              filter === f.key
                ? 'bg-pill text-on-accent'
                : 'border border-border bg-surface-raised text-ink hover:bg-mint-200',
            )}
          >
            {tc.filters[f.key]}{' '}
            {f.key !== 'all' ? (
              <span className="tabular-nums opacity-80">{counts[f.key] ?? 0}</span>
            ) : null}
          </button>
        ))}
      </div>
      <Card className="relative">
        <div className="mb-4 flex flex-wrap gap-3">
          <div className="min-w-56 flex-1">
            <label htmlFor="cases-q" className="sr-only">
              {tc.searchLabel}
            </label>
            <Input
              id="cases-q"
              type="search"
              placeholder={tc.searchPlaceholder}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <label className="sr-only" htmlFor="cases-type">
            {tc.caseType}
          </label>
          <Select
            id="cases-type"
            className="w-auto min-w-44"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="">{tc.allTypes}</option>
            {(types.data ?? []).map((ct) => (
              <option key={ct.code} value={ct.code}>
                {L.caseType(ct.code, ct.name)}
              </option>
            ))}
          </Select>
          <label className="sr-only" htmlFor="cases-tier">
            {tc.turnaround}
          </label>
          <Select
            id="cases-tier"
            className="w-auto min-w-36"
            value={tier}
            onChange={(e) => setTier(e.target.value)}
          >
            <option value="">{tc.allTurnarounds}</option>
            <option value="STANDARD">{L.tier('STANDARD')}</option>
            <option value="EXPRESS">{L.tier('EXPRESS')}</option>
            <option value="RUSH">{L.tier('RUSH')}</option>
          </Select>
        </div>
        {casesQ.isPending ? (
          <LoadingBlock rows={6} />
        ) : casesQ.isError ? (
          <ErrorState error={casesQ.error} onRetry={() => casesQ.refetch()} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="size-5" aria-hidden />}
            title={
              debounced
                ? fmt(tc.noMatch, { q: debounced })
                : filter === 'review'
                  ? tc.nothingToApprove
                  : filter === 'done'
                    ? tc.noFinished
                    : tc.noActive
            }
            action={
              <Link
                href="/app/new"
                className={cn(buttonVariants(), 'mt-2 no-underline hover:text-on-accent')}
              >
                {t.common.newOrder}
              </Link>
            }
          >
            {t.common.emptyHint}
          </EmptyState>
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>{t.common.caseId}</Th>
                  <Th>{t.common.type}</Th>
                  <Th>{t.common.teeth}</Th>
                  <Th className="hidden md:table-cell">{t.common.patientRef}</Th>
                  <Th>{t.common.tier}</Th>
                  <Th>{t.common.status}</Th>
                  <Th>{t.common.dueIn}</Th>
                  <Th className="hidden text-end lg:table-cell">{t.common.price}</Th>
                  <Th className="hidden lg:table-cell">{t.common.created}</Th>
                </tr>
              </THead>
              <tbody>
                {visible.map((c) => (
                  <Tr
                    key={c.id}
                    className="cursor-pointer hover:bg-card"
                    onClick={() =>
                      router.push(
                        c.status === 'DRAFT' ? `/app/new?draft=${c.id}` : `/app/cases/${c.id}`,
                      )
                    }
                  >
                    <Td className="font-semibold whitespace-nowrap">
                      <Link
                        href={
                          c.status === 'DRAFT' ? `/app/new?draft=${c.id}` : `/app/cases/${c.id}`
                        }
                        className="text-ink"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {c.reference}
                      </Link>
                    </Td>
                    <Td>
                      {L.caseType(c.caseTypeCode, c.caseTypeName)}{' '}
                      <IntakeBadge channel={c.intakeChannel} compact />
                    </Td>
                    <Td className="whitespace-nowrap tabular-nums">{L.teethShort(c.teeth)}</Td>
                    <Td className="hidden text-ink-muted md:table-cell">
                      {c.patientReference ?? '—'}
                    </Td>
                    <Td>
                      <TierPill code={c.tierCode} name={c.tierName} />
                    </Td>
                    <Td>
                      <CaseStatusBadge status={c.status} label={c.statusLabel} />
                    </Td>
                    <Td>
                      <SlaText dueAt={c.slaDueAt} status={c.status} now={now} />
                    </Td>
                    <Td className="hidden text-end tabular-nums lg:table-cell">
                      {L.price(c.amountMinor, c.currency)}
                    </Td>
                    <Td className="hidden text-ink-muted lg:table-cell">{f.date(c.createdAt)}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Card>
    </>
  );
}
