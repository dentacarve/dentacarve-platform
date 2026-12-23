'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import type { QueueItem } from '@dd/shared';
import { SlaChip } from '@/components/domain/sla-chip';
import { PageHeader } from '@/components/shell/page-header';
import { TierBadge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import {
  EmptyState,
  ErrorState,
  errorMessage,
  LoadingBlock,
  StubBadge,
} from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { qc } from '@/lib/api/adapter';
import { useNow } from '@/lib/api/hooks';
import { fmt, useT } from '@/lib/i18n/client';

export function QcQueue() {
  const d = useT('designer');
  const t = d.qc;
  const c0 = d.common;
  const now = useNow(15_000);
  const router = useRouter();
  const qcClient = useQueryClient();
  const [taking, setTaking] = useState<string | null>(null);
  const mine = useQuery({ queryKey: ['qc-queue'], queryFn: qc.queue, refetchInterval: 30_000 });
  const pool = useQuery({ queryKey: ['qc-pool'], queryFn: qc.pool, refetchInterval: 30_000 });
  const stub = mine.data?.source === 'stub';

  async function take(c: QueueItem) {
    setTaking(c.caseId);
    try {
      await qc.claim(c.caseId);
      toast.success(t.taken);
      await qcClient.invalidateQueries({ queryKey: ['qc-queue'] });
      await qcClient.invalidateQueries({ queryKey: ['qc-pool'] });
      router.push(`/designer/qc/${c.caseId}`);
    } catch (e) {
      toast.error(errorMessage(e));
      await qcClient.invalidateQueries({ queryKey: ['qc-pool'] });
    } finally {
      setTaking(null);
    }
  }

  const table = (rows: QueueItem[], action: (c: QueueItem) => React.ReactNode) => (
    <TableWrap>
      <Table>
        <THead>
          <tr>
            <Th>{c0.caseId}</Th>
            <Th>{c0.type}</Th>
            <Th>{c0.tier}</Th>
            <Th>{c0.designer}</Th>
            <Th>{c0.version}</Th>
            <Th>{c0.dueIn}</Th>
            <Th className="text-end">{c0.action}</Th>
          </tr>
        </THead>
        <tbody>
          {rows.map((c) => (
            <Tr key={c.caseId}>
              <Td className="font-mono text-[13px]">{c.reference}</Td>
              <Td>{c.caseTypeName}</Td>
              <Td>
                <TierBadge code={c.tierCode} name={c.tierName} />
              </Td>
              <Td>{c.assignedDesignerName ?? '—'}</Td>
              <Td>{fmt(c0.versionShort, { n: c.latestVersion })}</Td>
              <Td>
                <SlaChip dueAt={c.slaDueAt} risk={c.slaRisk} now={now} />
              </Td>
              <Td className="text-end">{action(c)}</Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );

  const mineRows = mine.data?.data ?? [];
  const mineIds = new Set(mineRows.map((r) => r.caseId));
  const poolRows = (pool.data?.data ?? []).filter((r) => !mineIds.has(r.caseId));

  return (
    <>
      <PageHeader eyebrow={c0.workspace} title={t.title} />
      <div className="flex flex-col gap-5">
        <Card className="relative">
          <CardHeader title={t.mineTitle} actions={<StubBadge show={stub} />} />
          {mine.isPending ? (
            <LoadingBlock />
          ) : mine.isError ? (
            <ErrorState error={mine.error} onRetry={() => mine.refetch()} />
          ) : mineRows.length === 0 ? (
            <EmptyState title={t.mineEmpty} />
          ) : (
            table(mineRows, (c) => (
              <Link href={`/designer/qc/${c.caseId}`} className={buttonVariants({ size: 'sm' })}>
                {t.review}
              </Link>
            ))
          )}
        </Card>
        {stub ? null : (
          <Card className="relative">
            <CardHeader title={t.waiting} description={t.fourEyes} />
            {pool.isPending ? (
              <LoadingBlock />
            ) : pool.isError ? (
              <ErrorState error={pool.error} onRetry={() => pool.refetch()} />
            ) : poolRows.length === 0 ? (
              <EmptyState title={t.empty} />
            ) : (
              table(poolRows, (c) => (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={taking === c.caseId}
                  disabled={!!taking}
                  onClick={() => void take(c)}
                >
                  {t.take}
                </Button>
              ))
            )}
          </Card>
        )}
      </div>
    </>
  );
}
