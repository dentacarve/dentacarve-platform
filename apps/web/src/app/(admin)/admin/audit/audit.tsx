'use client';
import type { AuditLogDto } from '@dd/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { Fragment, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { admin } from '@/lib/api/adapter';
import { cn } from '@/lib/cn';
import { dateTime } from '@/lib/format';

export function Audit() {
  const [f, setF] = useState({ entityType: '', action: '', actorUserId: '', from: '', to: '' });
  const [open, setOpen] = useState<string | null>(null);
  const q = useInfiniteQuery({
    queryKey: ['audit', f],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      admin.auditLogs({
        cursor: pageParam,
        limit: 50,
        entityType: f.entityType || undefined,
        action: f.action || undefined,
        actorUserId: f.actorUserId || undefined,
        from: f.from ? new Date(`${f.from}T00:00:00`) : undefined,
        to: f.to ? new Date(`${f.to}T23:59:59`) : undefined,
      }),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const rows: AuditLogDto[] = q.data?.pages.flatMap((p) => p.items) ?? [];
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    setF((x) => ({ ...x, [k]: e.target.value }));

  return (
    <>
      <PageHeader eyebrow="Admin console · Governance" title="Audit log" />
      <Card className="relative">
        <CardHeader
          title="Every change, who made it and why"
          description="Append-only. Before/after values are stored for config changes."
        />
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Entity" htmlFor="a-ent">
            <Input
              id="a-ent"
              value={f.entityType}
              onChange={set('entityType')}
              placeholder="Setting, Case…"
            />
          </Field>
          <Field label="Action" htmlFor="a-act">
            <Input
              id="a-act"
              value={f.action}
              onChange={set('action')}
              placeholder="setting.update"
            />
          </Field>
          <Field label="Actor user id" htmlFor="a-actor">
            <Input id="a-actor" value={f.actorUserId} onChange={set('actorUserId')} />
          </Field>
          <Field label="From" htmlFor="a-from">
            <Input id="a-from" type="date" value={f.from} onChange={set('from')} />
          </Field>
          <Field label="To" htmlFor="a-to">
            <Input id="a-to" type="date" value={f.to} onChange={set('to')} />
          </Field>
        </div>
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState title="No audit entries match" />
        ) : (
          <>
            <TableWrap>
              <Table>
                <THead>
                  <tr>
                    <Th>When</Th>
                    <Th>Action</Th>
                    <Th>Entity</Th>
                    <Th>Actor</Th>
                    <Th>Reason</Th>
                    <Th>
                      <span className="sr-only">Details</span>
                    </Th>
                  </tr>
                </THead>
                <tbody>
                  {rows.map((r) => (
                    <Fragment key={r.id}>
                      <Tr>
                        <Td className="text-small whitespace-nowrap">{dateTime(r.createdAt)}</Td>
                        <Td className="font-mono text-[12.5px]">{r.action}</Td>
                        <Td className="text-small">
                          {r.entityType}
                          {r.entityId ? (
                            <span className="block max-w-48 truncate font-mono text-caption text-ink-muted">
                              {r.entityId}
                            </span>
                          ) : null}
                        </Td>
                        <Td className="text-small">
                          <Badge tone="outline">{r.actorType.toLowerCase()}</Badge>
                          {r.actorUserId ? (
                            <span className="block max-w-40 truncate font-mono text-caption text-ink-muted">
                              {r.actorUserId}
                            </span>
                          ) : null}
                        </Td>
                        <Td className="max-w-72 text-small">
                          {r.reason ?? <span className="text-ink-muted">—</span>}
                        </Td>
                        <Td>
                          {r.before != null || r.after != null ? (
                            <Button
                              size="iconSm"
                              variant="ghost"
                              aria-expanded={open === r.id}
                              aria-label="Show before and after"
                              onClick={() => setOpen(open === r.id ? null : r.id)}
                            >
                              <ChevronDown
                                className={cn(
                                  'size-4 transition-transform',
                                  open === r.id && 'rotate-180',
                                )}
                              />
                            </Button>
                          ) : null}
                        </Td>
                      </Tr>
                      {open === r.id ? (
                        <tr>
                          <td colSpan={6} className="bg-surface-raised px-4 py-3">
                            <div className="grid gap-3 md:grid-cols-2">
                              {(['before', 'after'] as const).map((k) => (
                                <div key={k}>
                                  <p className="mb-1 text-caption font-semibold text-ink-muted uppercase">
                                    {k}
                                  </p>
                                  <pre className="max-h-64 overflow-auto rounded-md bg-card p-2 font-mono text-[12px]">
                                    {JSON.stringify(r[k], null, 2)}
                                  </pre>
                                </div>
                              ))}
                            </div>
                            <p className="mt-2 text-caption text-ink-muted">
                              request {r.requestId ?? '—'} · ip {r.ip ?? '—'}
                            </p>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
            {q.hasNextPage ? (
              <div className="mt-4 flex justify-center">
                <Button
                  variant="secondary"
                  loading={q.isFetchingNextPage}
                  onClick={() => q.fetchNextPage()}
                >
                  Load more
                </Button>
              </div>
            ) : null}
          </>
        )}
      </Card>
    </>
  );
}
