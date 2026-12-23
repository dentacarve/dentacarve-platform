'use client';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, StatCard } from '@/components/ui/card';
import { Field, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { designer } from '@/lib/api/adapter';
import { useSession } from '@/components/shell/session-context';
import { credits, titleCase } from '@/lib/format';
import { useFormat, useT } from '@/lib/i18n/client';
import { DesignerStatementCard } from './statement';

const TONE = { PENDING: 'warning', APPROVED: 'mint', PAID: 'success', VOID: 'neutral' } as const;

export function Earnings() {
  const [status, setStatus] = useState('');
  const dz = useT('designer');
  const t = dz.earnings;
  const f = useFormat();
  const label = (map: Record<string, string>, code: string) => map[code] ?? titleCase(code);
  const q = useQuery({
    queryKey: ['earnings', status],
    queryFn: () => designer.earnings({ status: status || undefined }),
  });
  const session = useSession();
  const profile = useQuery({
    queryKey: ['designer-profile'],
    queryFn: () => designer.profile(session.userId, session.name),
  });
  // Empty totals show zero in the designer's payout currency (INR by default).
  const zeroCurrency = profile.data?.data?.payoutCurrency ?? 'INR';
  const d = q.data?.data;
  const total = (s: string) => d?.totals.filter((t) => t.status === s) ?? [];
  const sum = (rows: { currency: string; amountMinor: number }[]) =>
    rows.length
      ? rows.map((r) => f.money(r.amountMinor, r.currency)).join(' · ')
      : f.money(0, zeroCurrency);
  return (
    <>
      <PageHeader eyebrow={dz.common.workspace} title={t.title} />
      <div className="relative mb-6 grid gap-4 md:grid-cols-3">
        <StatCard label={t.pending} value={sum(total('PENDING'))} hint={t.pendingHint} />
        <StatCard label={t.approved} value={sum(total('APPROVED'))} hint={t.approvedHint} />
        <StatCard label={t.paid} value={sum(total('PAID'))} hint={t.paidHint} />
      </div>
      <Card className="relative">
        <CardHeader
          title={t.ledger}
          actions={
            <>
              <StubBadge show={q.data?.source === 'stub'} />
              <Field label={dz.common.status} htmlFor="e-status" className="w-44">
                <Select id="e-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">{t.all}</option>
                  <option value="PENDING">{t.statusLabels.PENDING}</option>
                  <option value="APPROVED">{t.statusLabels.APPROVED}</option>
                  <option value="PAID">{t.statusLabels.PAID}</option>
                </Select>
              </Field>
            </>
          }
        />
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !d || d.items.length === 0 ? (
          <EmptyState title={t.emptyTitle}>{t.emptyBody}</EmptyState>
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>{t.date}</Th>
                  <Th>{t.case}</Th>
                  <Th>{dz.common.type}</Th>
                  <Th className="text-end">{t.credits}</Th>
                  <Th className="text-end">{t.amount}</Th>
                  <Th>{dz.common.status}</Th>
                </tr>
              </THead>
              <tbody>
                {d.items.map((e) => (
                  <Tr key={e.id}>
                    <Td>{f.date(e.createdAt)}</Td>
                    <Td className="font-mono text-[13px]">{e.caseReference ?? '—'}</Td>
                    <Td>{label(t.types, e.type)}</Td>
                    <Td className="text-end tabular-nums">{credits(e.creditsCenti)}</Td>
                    <Td className="text-end tabular-nums">{f.money(e.amountMinor, e.currency)}</Td>
                    <Td>
                      <Badge tone={TONE[e.status as keyof typeof TONE] ?? 'neutral'}>
                        {label(t.statusLabels, e.status)}
                      </Badge>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Card>
      <DesignerStatementCard />
    </>
  );
}
