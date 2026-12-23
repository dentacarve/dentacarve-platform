'use client';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { admin, isStubId } from '@/lib/api/adapter';
import { date, money, titleCase } from '@/lib/format';

export function Invoices() {
  const [status, setStatus] = useState('');
  const q = useQuery({
    queryKey: ['admin-invoices', status],
    queryFn: () => admin.invoices(status || undefined),
  });
  const rows = (q.data?.data ?? []).filter((i) => !status || i.status === status);
  return (
    <>
      <PageHeader eyebrow="Admin console · Finance" title="Invoices" />
      <Card className="relative">
        <CardHeader
          title="Invoices & credit notes"
          description="Numbered per financial year. Export invoices carry the LUT text instead of IGST."
          actions={
            <>
              <StubBadge show={q.data?.source === 'stub'} />
              <Field label="Status" htmlFor="i-status" className="w-40">
                <Select id="i-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">All</option>
                  <option value="ISSUED">Issued</option>
                  <option value="PAID">Paid</option>
                  <option value="VOID">Void</option>
                </Select>
              </Field>
            </>
          }
        />
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState title="No invoices yet">
            Invoices are issued when a payment is captured.
          </EmptyState>
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>Number</Th>
                  <Th>Kind</Th>
                  <Th>Issued</Th>
                  <Th className="text-right">Subtotal</Th>
                  <Th className="text-right">Tax</Th>
                  <Th className="text-right">Total</Th>
                  <Th>Status</Th>
                  <Th className="text-right">PDF</Th>
                </tr>
              </THead>
              <tbody>
                {rows.map((i) => (
                  <Tr key={i.id}>
                    <Td className="font-mono text-[12.5px]">{i.number}</Td>
                    <Td>
                      {i.kind === 'CREDIT_NOTE' ? (
                        <Badge tone="warning">Credit note</Badge>
                      ) : (
                        'Invoice'
                      )}
                      {i.isExport ? (
                        <Badge tone="outline" className="ml-1">
                          Export
                        </Badge>
                      ) : null}
                    </Td>
                    <Td>{date(i.issuedAt)}</Td>
                    <Td className="text-right tabular-nums">
                      {money(i.subtotalMinor, i.currency)}
                    </Td>
                    <Td className="text-right tabular-nums">{money(i.taxMinor, i.currency)}</Td>
                    <Td className="text-right font-semibold tabular-nums">
                      {money(i.totalMinor, i.currency)}
                    </Td>
                    <Td>
                      <Badge
                        tone={
                          i.status === 'PAID' ? 'success' : i.status === 'VOID' ? 'neutral' : 'mint'
                        }
                      >
                        {titleCase(i.status)}
                      </Badge>
                    </Td>
                    <Td className="text-right">
                      <Button
                        size="iconSm"
                        variant="secondary"
                        aria-label={`Download ${i.number} PDF`}
                        disabled={!i.pdfPath}
                        onClick={() => {
                          if (isStubId(i.id))
                            return toast.info('Preview data — no PDF to download');
                          // Authenticated download through the BFF (cookie → bearer); PDF streams with content-disposition.
                          window.open(admin.invoicePdfUrl(i.id), '_blank', 'noopener');
                        }}
                      >
                        <Download className="size-4" />
                      </Button>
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
