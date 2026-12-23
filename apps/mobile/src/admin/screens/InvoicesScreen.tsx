import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { InvoiceDto } from '@dd/shared';
import { Button } from '../../components/ui';
import type { Tone } from '../../theme';
import { date, money, titleCase } from '../format';
import {
  AdminListPage,
  KV,
  Note,
  type Option,
  Pills,
  Row,
  RowCard,
  Section,
  shareApiFile,
  Sheet,
} from '../kit';
import { adminApi } from '../session';
import { useSheetAction } from './finance/hooks';

type Status = 'ALL' | 'ISSUED' | 'PAID' | 'VOID';
const STATUSES: Option<Status>[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ISSUED', label: 'Issued' },
  { value: 'PAID', label: 'Paid' },
  { value: 'VOID', label: 'Void' },
];
const TONE: Record<string, Tone> = { PAID: 'success', ISSUED: 'review' };

const kind = (i: InvoiceDto) =>
  `${i.kind === 'CREDIT_NOTE' ? 'Credit note' : 'Invoice'}${i.isExport ? ' · Export' : ''}`;

export function InvoicesScreen() {
  const [status, setStatus] = useState<Status>('ALL');
  const [open, setOpen] = useState<InvoiceDto | null>(null);
  const q = useInfiniteQuery({
    queryKey: ['admin', 'invoices', 'list', status],
    queryFn: ({ pageParam }) =>
      adminApi().admin.invoices({
        status: status === 'ALL' ? undefined : status,
        limit: 30,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  return (
    <>
      <AdminListPage
        title="Invoices"
        subtitle="Invoices and credit notes"
        below={<Pills options={STATUSES} value={status} onChange={setStatus} />}
        query={q}
        keyOf={(i) => i.id}
        empty="No invoices yet"
        emptyBody="Invoices are issued when a payment is captured."
        top={
          <Note>
            Numbered per financial year. Export invoices carry the LUT text instead of IGST.
          </Note>
        }
        renderItem={(i) => (
          <RowCard
            title={i.number}
            subtitle={kind(i)}
            meta={date(i.issuedAt)}
            value={money(i.totalMinor, i.currency)}
            chip={{ label: titleCase(i.status), tone: TONE[i.status] }}
            onPress={() => setOpen(i)}
          />
        )}
      />
      {open ? <InvoiceSheet key={open.id} invoice={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

function InvoiceSheet({ invoice: i, onClose }: { invoice: InvoiceDto; onClose: () => void }) {
  const { run, busy, error } = useSheetAction();
  return (
    <Sheet
      open
      onClose={onClose}
      title={i.number}
      description={kind(i)}
      footer={
        <>
          {error ? <Note tone="danger">{error}</Note> : null}
          <Button
            label="Share PDF"
            disabled={!i.pdfPath}
            loading={busy === 'pdf'}
            onPress={() =>
              void run('pdf', () =>
                shareApiFile(
                  `/v1/admin/invoices/${encodeURIComponent(i.id)}/pdf`,
                  `${i.number}.pdf`,
                  'application/pdf',
                ),
              )
            }
          />
        </>
      }
    >
      <Section>
        <KV label="Status" value={titleCase(i.status)} />
        <KV label="Issued" value={date(i.issuedAt)} />
        {i.paidAt ? <KV label="Paid" value={date(i.paidAt)} /> : null}
        {i.financialYear ? <KV label="Financial year" value={i.financialYear} /> : null}
      </Section>
      {i.lines.length ? (
        <Section title="Lines">
          {i.lines.map((l, k) => (
            <Row
              key={k}
              title={l.description}
              subtitle={`${l.quantity} × ${money(l.unitMinor, i.currency)}`}
              meta={l.sac ? `SAC ${l.sac}` : null}
              value={money(l.amountMinor, i.currency)}
            />
          ))}
        </Section>
      ) : null}
      <Section>
        <KV label="Subtotal" value={money(i.subtotalMinor, i.currency)} />
        {i.taxBreakdown.map((t) => (
          <KV
            key={t.name}
            label={`${t.name} ${t.rateBps / 100}%`}
            value={money(t.amountMinor, i.currency)}
          />
        ))}
        <KV label="Tax" value={money(i.taxMinor, i.currency)} />
        <KV label="Total" value={money(i.totalMinor, i.currency)} />
        {i.exportLutText ? <Note>{i.exportLutText}</Note> : null}
      </Section>
    </Sheet>
  );
}
