import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { AdminPaymentDto } from '@dd/shared';
import { ago, money, titleCase } from '../format';
import { AdminListPage, Note, type Option, Pills, RowCard, SearchField } from '../kit';
import { adminApi } from '../session';
import { useDebounced } from './finance/hooks';
import { PAYMENT_TONE, PaymentSheet } from './payments/PaymentSheet';

type View = 'queue' | 'all';
const VIEWS: Option<View>[] = [
  { value: 'queue', label: 'Bank transfers to verify' },
  { value: 'all', label: 'All payments' },
];

/** Bank transfers to verify, every payment, and refunds. */
export function PaymentsScreen() {
  const [view, setView] = useState<View>('queue');
  const [text, setText] = useState('');
  const search = useDebounced(text.trim());
  const [open, setOpen] = useState<AdminPaymentDto | null>(null);
  const q = useInfiniteQuery({
    queryKey: ['admin', 'payments', 'list', view, search],
    queryFn: ({ pageParam }) =>
      adminApi().admin.payments({
        status: view === 'queue' ? 'VERIFYING' : undefined,
        q: search || undefined,
        limit: 30,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const queue = view === 'queue';
  return (
    <>
      <AdminListPage
        title="Payments"
        below={
          <>
            <Pills options={VIEWS} value={view} onChange={setView} />
            <SearchField
              placeholder="Search reference or case number"
              value={text}
              maxLength={80}
              onChangeText={setText}
            />
          </>
        }
        query={q}
        keyOf={(p) => p.id}
        empty={search ? 'Nothing matches' : queue ? 'No transfers waiting' : 'No payments yet'}
        top={
          queue ? (
            <Note>
              Match the UTR and amount on the bank statement before verifying. Files unlock for the
              customer after verification.
            </Note>
          ) : null
        }
        renderItem={(p) => (
          <RowCard
            title={p.organizationName}
            subtitle={p.caseReferences.join(', ') || titleCase(p.purpose)}
            meta={[
              titleCase(p.provider),
              p.providerRef,
              ago(p.createdAt),
              p.refundedMinor ? `refunded ${money(p.refundedMinor, p.currency)}` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            value={money(p.amountMinor, p.currency)}
            chip={{ label: titleCase(p.status), tone: PAYMENT_TONE[p.status] }}
            onPress={() => setOpen(p)}
          />
        )}
      />
      {open ? <PaymentSheet key={open.id} row={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
