'use client';
import { DEFAULT_WORKFLOW, type SlaRisk } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useCatalog } from '@/components/domain/catalog';
import { RISK_LABEL, SlaChip } from '@/components/domain/sla-chip';
import { PageHeader } from '@/components/shell/page-header';
import { StatusBadge, TierBadge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field, Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { admin } from '@/lib/api/adapter';
import { useNow } from '@/lib/api/hooks';
import { credits } from '@/lib/format';

const KEY = 'df-admin-case-filters';
const label = (code: string) =>
  DEFAULT_WORKFLOW.statuses.find((s) => s.code === code)?.label ?? code;

export function CasesView() {
  const now = useNow(15_000);
  const { caseTypes, tiers } = useCatalog();
  // Filters persist per browser (the earlier app admin pattern).
  const [f, setF] = useState({ status: '', caseTypeCode: '', tierCode: '', risk: '', q: '' });
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    // Restore persisted filters after hydration (reading during render would mismatch the server HTML).
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setF((x) => ({ ...x, ...saved }));
    } catch {
      /* ignore corrupt storage */
    }
    setRestored(true);
  }, []);
  useEffect(() => {
    if (restored) localStorage.setItem(KEY, JSON.stringify(f));
  }, [f, restored]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((x) => ({ ...x, [k]: e.target.value }));

  const [search, setSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setSearch(f.q.trim()), 300);
    return () => clearTimeout(t);
  }, [f.q]);

  const query = {
    q: search || undefined,
    status: f.status || undefined,
    caseTypeCode: f.caseTypeCode || undefined,
    tierCode: f.tierCode || undefined,
    risk: (f.risk || undefined) as SlaRisk | undefined,
  };
  const q = useQuery({
    queryKey: ['admin-cases', query],
    queryFn: () => admin.cases(query),
    refetchInterval: 30_000,
  });
  const rows = q.data?.data ?? [];

  return (
    <>
      <PageHeader eyebrow="Admin console · Operations" title="Cases" />
      <Card className="relative">
        <CardHeader
          title="All cases"
          description="Cases in progress at every organisation. Search a case number or pick a status to find finished ones."
          actions={<StubBadge show={q.data?.source === 'stub'} />}
        />
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Search" htmlFor="c-q">
            <Input id="c-q" placeholder="DC-24790" value={f.q} onChange={set('q')} />
          </Field>
          <Field label="Status" htmlFor="c-status">
            <Select id="c-status" value={f.status} onChange={set('status')}>
              <option value="">Any status</option>
              {DEFAULT_WORKFLOW.statuses.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Case type" htmlFor="c-type">
            <Select id="c-type" value={f.caseTypeCode} onChange={set('caseTypeCode')}>
              <option value="">All types</option>
              {caseTypes.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tier" htmlFor="c-tier">
            <Select id="c-tier" value={f.tierCode} onChange={set('tierCode')}>
              <option value="">All tiers</option>
              {tiers.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="SLA" htmlFor="c-risk">
            <Select id="c-risk" value={f.risk} onChange={set('risk')}>
              <option value="">Any</option>
              {(Object.keys(RISK_LABEL) as SlaRisk[]).map((r) => (
                <option key={r} value={r}>
                  {RISK_LABEL[r]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState title="No cases match">Clear a filter to see more.</EmptyState>
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>Case</Th>
                  <Th>Type</Th>
                  <Th>Tier</Th>
                  <Th>Status</Th>
                  <Th>Designer</Th>
                  <Th className="text-right">Credits</Th>
                  <Th>SLA</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </THead>
              <tbody>
                {rows.map((c) => (
                  <Tr key={c.caseId}>
                    <Td className="font-mono text-[13px]">{c.reference}</Td>
                    <Td>
                      {c.caseTypeName} <span className="text-ink-muted">× {c.units}</span>
                    </Td>
                    <Td>
                      <TierBadge code={c.tierCode} name={c.tierName} />
                    </Td>
                    <Td>
                      <StatusBadge label={label(c.status)} />
                    </Td>
                    <Td>
                      {c.assignedDesignerName ?? <span className="text-ink-muted">Unassigned</span>}
                    </Td>
                    <Td className="text-right tabular-nums">{credits(c.creditsCenti)}</Td>
                    <Td>
                      <SlaChip dueAt={c.slaDueAt} risk={c.slaRisk} now={now} showDue={false} />
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`/admin/cases/${c.caseId}`}
                        className={buttonVariants({ size: 'sm', variant: 'secondary' })}
                      >
                        Open
                      </Link>
                    </Td>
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
