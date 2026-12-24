'use client';
import type { AdminChatFilter } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { Segmented } from '@/components/ui/tabs';
import { api } from '@/lib/api/client';
import { cn } from '@/lib/cn';
import { ago } from '@/lib/format';

const FILTERS: { value: AdminChatFilter; label: string }[] = [
  { value: 'BREACH', label: 'Breach (red)' },
  { value: 'WARN', label: 'Warnings' },
  { value: 'REPORTED', label: 'Reported' },
  { value: 'UNREVIEWED', label: 'Unreviewed' },
  { value: 'ALL', label: 'All' },
];

export function ChatsView() {
  const [filter, setFilter] = useState<AdminChatFilter>('ALL');
  const [search, setSearch] = useState('');
  const q = useQuery({
    queryKey: ['admin-chats', filter, search],
    queryFn: () => api.adminChats.list({ filter, q: search || undefined }),
    refetchInterval: 30_000,
  });
  return (
    <>
      <PageHeader eyebrow="Admin console · Operations" title="Chats" />
      <Card>
        <CardHeader
          title="Designer ↔ doctor chats"
          description="Every chat is kept. RED = a reported message, contact details or an off-platform offer that nobody has reviewed yet."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Case reference"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-40"
                aria-label="Search by case reference"
              />
              <Segmented value={filter} onChange={setFilter} options={FILTERS} label="Filter" />
            </div>
          }
        />
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : q.data.length === 0 ? (
          <EmptyState title="Nothing here">No chats match this filter.</EmptyState>
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>Case</Th>
                  <Th>Customer</Th>
                  <Th>Designer</Th>
                  <Th className="text-right">Messages</Th>
                  <Th>Flags</Th>
                  <Th>Last message</Th>
                </tr>
              </THead>
              <tbody>
                {q.data.map((t) => (
                  <Tr key={t.caseId} className={cn(t.red && 'bg-danger-bg/60')}>
                    <Td>
                      <Link href={`/admin/chats/${t.caseId}`} className="font-semibold text-link">
                        {t.reference}
                      </Link>
                    </Td>
                    <Td>{t.organizationName ?? '—'}</Td>
                    <Td>
                      {t.designerName ?? <span className="text-ink-muted">Unassigned</span>}
                      {t.designerStrikes ? (
                        <Badge
                          tone={t.designerStrikes >= 3 ? 'danger' : 'warning'}
                          className="ml-2"
                        >
                          {t.designerStrikes} strike{t.designerStrikes === 1 ? '' : 's'}
                        </Badge>
                      ) : null}
                    </Td>
                    <Td className="text-right tabular-nums">{t.messages}</Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {t.red ? (
                          <Badge tone="danger">
                            <ShieldAlert className="size-3" aria-hidden /> RED
                          </Badge>
                        ) : null}
                        {t.breaches ? <Badge tone="danger">{t.breaches} breach</Badge> : null}
                        {t.warnings ? <Badge tone="warning">{t.warnings} warn</Badge> : null}
                        {t.reports ? <Badge tone="danger">{t.reports} reported</Badge> : null}
                        {t.unreviewed ? (
                          <Badge tone="outline">{t.unreviewed} to review</Badge>
                        ) : null}
                        {!t.breaches && !t.warnings && !t.reports ? (
                          <Badge tone="success">Clean</Badge>
                        ) : null}
                      </div>
                    </Td>
                    <Td className="text-ink-muted">{ago(t.lastMessageAt)}</Td>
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
