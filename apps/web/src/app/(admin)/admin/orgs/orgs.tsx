'use client';
import type { AdminOrgDto } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { admin } from '@/lib/api/adapter';
import { notify } from '@/lib/api/hooks';
import { credits, date, titleCase } from '@/lib/format';

export function Orgs() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const q = useQuery({
    queryKey: ['admin-orgs', search],
    queryFn: () => admin.orgs(search || undefined),
  });
  const [target, setTarget] = useState<AdminOrgDto | null>(null);
  const rows = (q.data?.data ?? []).filter(
    (o) => !search || o.displayName.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <PageHeader eyebrow="Admin console · People" title="Customers" />
      <Card className="relative">
        <CardHeader
          title="Organisations"
          description="Clinics and labs. Suspending blocks new orders and sign-ins for the whole organisation."
          actions={
            <>
              <StubBadge show={q.data?.source === 'stub'} />
              <Field label="Search" htmlFor="o-q" className="w-56">
                <Input
                  id="o-q"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Name"
                />
              </Field>
            </>
          }
        />
        {q.isPending ? (
          <LoadingBlock />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState title="No customers found" />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>Customer</Th>
                  <Th>Type</Th>
                  <Th>Country</Th>
                  <Th>Currency</Th>
                  <Th>Plan</Th>
                  <Th className="text-right">Credits</Th>
                  <Th className="text-right">Members</Th>
                  <Th className="text-right">Cases</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </THead>
              <tbody>
                {rows.map((o) => (
                  <Tr key={o.id}>
                    <Td>
                      <p className="font-semibold">{o.displayName}</p>
                      <p className="text-caption text-ink-muted">since {date(o.createdAt)}</p>
                    </Td>
                    <Td>{titleCase(o.typeCode)}</Td>
                    <Td>{o.countryCode}</Td>
                    <Td>{o.billingCurrency}</Td>
                    <Td>{o.planCode ?? '—'}</Td>
                    <Td className="text-right tabular-nums">
                      {o.creditsBalanceCenti == null ? '—' : credits(o.creditsBalanceCenti)}
                    </Td>
                    <Td className="text-right tabular-nums">{o.memberCount}</Td>
                    <Td className="text-right tabular-nums">{o.caseCount}</Td>
                    <Td>
                      <Badge tone={o.status === 'ACTIVE' ? 'success' : 'danger'}>
                        {titleCase(o.status)}
                      </Badge>
                    </Td>
                    <Td className="text-right">
                      {o.isInternal ? (
                        <span className="text-caption text-ink-muted">Internal</span>
                      ) : (
                        <Button
                          size="sm"
                          variant={o.status === 'ACTIVE' ? 'secondary' : 'primary'}
                          onClick={() => setTarget(o)}
                        >
                          {o.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                        </Button>
                      )}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Card>
      <ConfirmDialog
        open={!!target}
        onOpenChange={(v) => !v && setTarget(null)}
        danger={target?.status === 'ACTIVE'}
        title={
          target
            ? `${target.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'} ${target.displayName}`
            : ''
        }
        description={
          target?.status === 'ACTIVE'
            ? 'Members are signed out and cannot order. Running cases continue.'
            : 'Members can sign in and order again.'
        }
        confirmLabel={target?.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
        onConfirm={async (reason) => {
          if (!target) return;
          notify(
            await admin.updateOrg(target.id, {
              status: target.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
              reason,
            }),
            'Saved',
          );
          await qc.invalidateQueries({ queryKey: ['admin-orgs'] });
        }}
      />
    </>
  );
}
