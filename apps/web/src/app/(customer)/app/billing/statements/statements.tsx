'use client';
/** Customer monthly statement: cases, spend, credits, invoices (same data as the mobile Statements screen). */
import { statementMonthLabel, recentMonths } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Download } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { MonthPicker } from '@/components/reports/month-picker';
import { PageHeader } from '@/components/shell/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, StatCard } from '@/components/ui/card';
import { EmptyState, ErrorState, errorMessage, LoadingBlock } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { api } from '@/lib/api/client';
import { saveBytes } from '@/lib/customer/api';
import { credits, titleCase } from '@/lib/format';
import { useCaseLabels } from '@/lib/i18n/case-labels';
import { fmt, useFormat, useT } from '@/lib/i18n/client';

export function Statements() {
  const t = useT('account').statements;
  const tBilling = useT('account').billing;
  const L = useCaseLabels();
  const f = useFormat();
  const date = f.date;
  const money = f.money;
  const [month, setMonth] = useState(() => recentMonths(1)[0]!);
  const [saving, setSaving] = useState(false);
  const q = useQuery({
    queryKey: ['statement', month],
    queryFn: () => api.statements.monthly(month),
  });
  const st = q.data;

  const pdf = async () => {
    setSaving(true);
    try {
      saveBytes(await api.statements.monthlyPdf(month), `dentacarve-statement-${month}.pdf`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/app/billing" className="inline-flex items-center gap-1 hover:underline">
            <ArrowLeft className="size-3.5 rtl:-scale-x-100" /> {t.backToBilling}
          </Link>
        }
        title={t.title}
      />
      <Card className="relative mb-6">
        <CardHeader
          title={f.locale === 'en' ? statementMonthLabel(month) : f.month(`${month}-01T12:00:00Z`)}
          description={t.body}
          actions={
            <>
              <MonthPicker id="st-month" value={month} onChange={setMonth} />
              <Button className="self-end" loading={saving} onClick={() => void pdf()}>
                <Download className="size-4" /> {t.downloadPdf}
              </Button>
            </>
          }
        />
      </Card>
      {q.isPending ? (
        <LoadingBlock rows={6} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : st ? (
        <>
          <div className="relative mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label={t.casesSent}
              value={st.summary.casesSubmitted}
              hint={fmt(t.delivered, { n: st.summary.casesCompleted })}
            />
            <StatCard
              label={t.paid}
              value={
                st.spend.length
                  ? st.spend.map((s) => money(s.netMinor, s.currency)).join(' · ')
                  : '—'
              }
              hint={st.spend.some((s) => s.refundedMinor) ? t.afterRefunds : undefined}
            />
            <StatCard label={t.creditsUsed} value={credits(st.credits.usedCenti)} />
            <StatCard
              label={t.creditBalance}
              value={credits(st.credits.closingCenti)}
              hint={t.endOfMonth}
            />
          </div>
          <Card className="relative mb-6">
            <CardHeader title={t.cases} />
            {st.cases.length === 0 ? (
              <EmptyState title={t.noCases} />
            ) : (
              <TableWrap className="border-0 bg-transparent">
                <Table>
                  <THead>
                    <tr>
                      <Th>{t.case}</Th>
                      <Th>{t.type}</Th>
                      <Th>{t.turnaround}</Th>
                      <Th>{t.sent}</Th>
                      <Th>{t.status}</Th>
                      <Th className="text-end">{t.credits}</Th>
                      <Th className="text-end">{t.price}</Th>
                    </tr>
                  </THead>
                  <tbody>
                    {st.cases.map((c) => (
                      <Tr key={c.id}>
                        <Td className="font-mono text-[12.5px]">
                          <Link href={`/app/cases/${c.id}`} className="hover:underline">
                            {c.reference}
                          </Link>
                        </Td>
                        <Td>{c.caseType}</Td>
                        <Td>{c.tier}</Td>
                        <Td>{date(c.submittedAt)}</Td>
                        <Td>{L.status(c.status, titleCase(c.status))}</Td>
                        <Td className="text-end tabular-nums">
                          {c.creditsCenti ? credits(c.creditsCenti) : '—'}
                        </Td>
                        <Td className="text-end tabular-nums">
                          {money(c.amountMinor, c.currency)}
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            )}
          </Card>
          <div className="relative grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title={t.credits} />
              <TableWrap className="border-0 bg-transparent">
                <Table>
                  <tbody>
                    {(
                      [
                        [t.opening, st.credits.openingCenti],
                        [t.granted, st.credits.grantedCenti],
                        [t.usedOnCases, -st.credits.usedCenti],
                        [t.refunded, st.credits.refundedCenti],
                        [t.expired, -st.credits.expiredCenti],
                        [t.adjustments, st.credits.adjustedCenti],
                        [t.closing, st.credits.closingCenti],
                      ] as const
                    ).map(([label, v], i) => (
                      <Tr key={label}>
                        <Td className={i === 0 || i === 6 ? 'font-semibold' : undefined}>
                          {label}
                        </Td>
                        <Td className="text-end tabular-nums">{credits(v)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            </Card>
            <Card>
              <CardHeader
                title={t.invoices}
                description={
                  st.outstanding.length
                    ? fmt(t.outstanding, {
                        amounts: st.outstanding
                          .map((o) => money(o.amountMinor, o.currency))
                          .join(' · '),
                      })
                    : t.nothingOutstanding
                }
              />
              {st.invoices.length === 0 ? (
                <EmptyState title={t.noInvoices} />
              ) : (
                <TableWrap className="border-0 bg-transparent">
                  <Table>
                    <tbody>
                      {st.invoices.map((i) => (
                        <Tr key={i.id}>
                          <Td className="font-mono text-[12.5px]">{i.number}</Td>
                          <Td>{date(i.issuedAt)}</Td>
                          <Td>
                            {(tBilling.invoiceStatus as Record<string, string>)[i.status] ??
                              titleCase(i.status)}
                          </Td>
                          <Td className="text-end tabular-nums">
                            {money(i.totalMinor, i.currency)}
                          </Td>
                        </Tr>
                      ))}
                    </tbody>
                  </Table>
                </TableWrap>
              )}
            </Card>
          </div>
        </>
      ) : null}
    </>
  );
}
