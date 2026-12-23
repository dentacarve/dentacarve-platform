'use client';
import { reportPaths } from '@dd/api-client';
import { recentMonths } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { useState } from 'react';
import { MonthPicker } from '@/components/reports/month-picker';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { api } from '@/lib/api/client';
import { credits } from '@/lib/format';
import { fmt, useFormat, useT } from '@/lib/i18n/client';

/** Monthly earnings statement (UTC month) with a branded PDF. */
export function DesignerStatementCard() {
  const [month, setMonth] = useState(() => recentMonths(1)[0]!);
  const t = useT('designer').earnings;
  const sh = useT('common').shell;
  const f = useFormat();
  const money = f.money;
  const q = useQuery({
    queryKey: ['designer-statement', month],
    queryFn: () => api.statements.designer(month),
  });
  return (
    <Card className="relative mt-6">
      <CardHeader
        title={t.statement}
        description={
          q.data
            ? fmt(t.statementSummary, {
                cases: q.data.cases,
                credits: credits(q.data.creditsCenti),
                kind: q.data.isFreelancer ? t.freelance : t.inHouse,
              })
            : t.statementDescription
        }
        actions={
          <>
            <MonthPicker id="ds-month" value={month} onChange={setMonth} />
            <Button
              variant="secondary"
              className="self-end"
              onClick={() =>
                window.open(
                  `/api/bff${reportPaths.designerStatementPdf(month)}`,
                  '_blank',
                  'noopener',
                )
              }
            >
              <FileText className="size-4" /> {sh.pdf}
            </Button>
          </>
        }
      />
      {q.isPending ? (
        <LoadingBlock rows={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : q.data.totals.length === 0 ? (
        <EmptyState title={t.nothingThisMonth} />
      ) : (
        <TableWrap className="border-0 bg-transparent">
          <Table>
            <THead>
              <tr>
                <Th>{t.currency}</Th>
                <Th className="text-end">{t.caseEarnings}</Th>
                <Th className="text-end">{t.adjustments}</Th>
                <Th className="text-end">{t.reversals}</Th>
                <Th className="text-end">{t.net}</Th>
                <Th className="text-end">{t.paidCol}</Th>
              </tr>
            </THead>
            <tbody>
              {q.data.totals.map((t) => (
                <Tr key={t.currency}>
                  <Td>{t.currency}</Td>
                  <Td className="text-end tabular-nums">{money(t.earnedMinor, t.currency)}</Td>
                  <Td className="text-end tabular-nums">{money(t.adjustmentsMinor, t.currency)}</Td>
                  <Td className="text-end tabular-nums">{money(t.reversalsMinor, t.currency)}</Td>
                  <Td className="text-end font-semibold tabular-nums">
                    {money(t.netMinor, t.currency)}
                  </Td>
                  <Td className="text-end tabular-nums">{money(t.paidMinor, t.currency)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </Card>
  );
}
