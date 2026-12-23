'use client';
import type { AdminUserDto } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { admin } from '@/lib/api/adapter';
import { notify } from '@/lib/api/hooks';
import { ago, titleCase } from '@/lib/format';

export function Users() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [staff, setStaff] = useState(false);
  const q = useQuery({
    queryKey: ['admin-users', search, staff],
    queryFn: () => admin.users(search || undefined, staff || undefined),
  });
  const roles = useQuery({ queryKey: ['admin-roles'], queryFn: admin.roles });
  const [status, setStatus] = useState<AdminUserDto | null>(null);
  const [role, setRole] = useState<{ u: AdminUserDto; orgId: string; roleCode: string } | null>(
    null,
  );
  const rows = (q.data?.data ?? []).filter(
    (u) =>
      (!search ||
        `${u.name} ${u.identifiers.map((i) => i.value).join(' ')}`
          .toLowerCase()
          .includes(search.toLowerCase())) &&
      (!staff || u.memberships.some((m) => m.isInternal)),
  );
  return (
    <>
      <PageHeader eyebrow="Admin console · People" title="Users" />
      <Card className="relative">
        <CardHeader
          title="All users"
          description="Phone numbers and emails are masked. Role changes take effect on the user's next request."
          actions={
            <>
              <StubBadge show={q.data?.source === 'stub'} />
              <Checkbox
                label="Staff only"
                checked={staff}
                onChange={(e) => setStaff(e.target.checked)}
              />
              <Field label="Search" htmlFor="u-q" className="w-56">
                <Input
                  id="u-q"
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
          <EmptyState title="No users found" />
        ) : (
          <TableWrap>
            <Table>
              <THead>
                <tr>
                  <Th>User</Th>
                  <Th>Sign-in</Th>
                  <Th>Memberships</Th>
                  <Th>Last sign-in</Th>
                  <Th>Status</Th>
                  <Th className="text-right">Action</Th>
                </tr>
              </THead>
              <tbody>
                {rows.map((u) => (
                  <Tr key={u.id}>
                    <Td className="font-semibold">{u.name ?? '—'}</Td>
                    <Td className="text-small">
                      {u.identifiers.map((i) => (
                        <p key={i.value} className="font-mono text-[12.5px]">
                          {i.value}
                        </p>
                      ))}
                    </Td>
                    <Td>
                      <ul className="flex flex-col gap-1">
                        {u.memberships.map((m) => (
                          <li
                            key={m.organizationId}
                            className="flex flex-wrap items-center gap-1 text-small"
                          >
                            <span>{m.organizationName}</span>
                            <button
                              type="button"
                              className="rounded-pill"
                              onClick={() =>
                                setRole({ u, orgId: m.organizationId, roleCode: m.roleCode })
                              }
                              aria-label={`Change role in ${m.organizationName}`}
                            >
                              <Badge tone={m.isInternal ? 'dark' : 'outline'}>
                                {titleCase(m.roleCode)}
                              </Badge>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </Td>
                    <Td className="text-small">{u.lastLoginAt ? ago(u.lastLoginAt) : 'Never'}</Td>
                    <Td>
                      <Badge tone={u.status === 'ACTIVE' ? 'success' : 'danger'}>
                        {titleCase(u.status)}
                      </Badge>
                    </Td>
                    <Td className="text-right">
                      <Button size="sm" variant="secondary" onClick={() => setStatus(u)}>
                        {u.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                      </Button>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Card>
      <ConfirmDialog
        open={!!status}
        onOpenChange={(v) => !v && setStatus(null)}
        danger={status?.status === 'ACTIVE'}
        title={
          status
            ? `${status.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'} ${status.name ?? 'user'}`
            : ''
        }
        description={
          status?.status === 'ACTIVE'
            ? 'All their sessions are revoked immediately.'
            : 'They can sign in again.'
        }
        confirmLabel={status?.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
        onConfirm={async (reason) => {
          if (!status) return;
          notify(
            await admin.updateUser(status.id, {
              status: status.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE',
              reason,
            }),
            'Saved',
          );
          await qc.invalidateQueries({ queryKey: ['admin-users'] });
        }}
      />
      <ConfirmDialog
        open={!!role}
        onOpenChange={(v) => !v && setRole(null)}
        title={`Change role for ${role?.u.name ?? 'user'}`}
        description={
          role
            ? role.u.memberships.find((m) => m.organizationId === role.orgId)?.organizationName
            : ''
        }
        confirmLabel="Save role"
        onConfirm={async (reason) => {
          if (!role) return;
          notify(
            await admin.putMembership(role.u.id, {
              organizationId: role.orgId,
              roleCode: role.roleCode,
              reason,
            }),
            'Role changed',
          );
          await qc.invalidateQueries({ queryKey: ['admin-users'] });
        }}
      >
        <Field label="Role" htmlFor="u-role">
          <Select
            id="u-role"
            value={role?.roleCode ?? ''}
            onChange={(e) => setRole((r) => (r ? { ...r, roleCode: e.target.value } : r))}
          >
            {(roles.data?.data ?? []).map((r) => (
              <option key={r.code} value={r.code}>
                {r.name} ({titleCase(r.scope)})
              </option>
            ))}
          </Select>
        </Field>
      </ConfirmDialog>
    </>
  );
}
