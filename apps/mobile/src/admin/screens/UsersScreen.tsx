import { useState } from 'react';
import type { AdminUserDto } from '@dd/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { Button, Text } from '../../components/ui';
import { color } from '../../theme';
import { useAdminAuth, useCan } from '../AdminAuthProvider';
import { ago, titleCase } from '../format';
import {
  Actions,
  AdminListPage,
  ConfirmSheet,
  KV,
  Note,
  Row,
  RowCard,
  SearchField,
  SelectField,
  SwitchRow,
  useAction,
} from '../kit';
import { adminApi } from '../session';
import { useDebounced } from './formparts/queries';
import { ROLES_KEY } from './roles/keys';

const KEY = ['admin', 'users'];
type Membership = AdminUserDto['memberships'][number];

/** Everyone with an account: status and roles. */
export function UsersScreen() {
  const canManage = useCan('user.manage');
  const myId = useAdminAuth().state.me?.id;
  const { run } = useAction();
  const [search, setSearch] = useState('');
  const [staffOnly, setStaffOnly] = useState(false);
  const q = useDebounced(search.trim());
  const query = useInfiniteQuery({
    queryKey: [...KEY, 'list', q, staffOnly],
    queryFn: ({ pageParam }) =>
      adminApi().admin.users({
        q: q || undefined,
        staffOnly: staffOnly || undefined,
        limit: 30,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const roles = useQuery({
    queryKey: ROLES_KEY,
    queryFn: () => adminApi().admin.roles({ includeInactive: 'true' }),
    enabled: canManage,
  });
  const [status, setStatus] = useState<AdminUserDto | null>(null);
  const [role, setRole] = useState<{ u: AdminUserDto; m: Membership; code: string } | null>(null);
  const suspend = status?.status === 'ACTIVE';

  return (
    <>
      <AdminListPage
        title="Users"
        query={query}
        keyOf={(u) => u.id}
        empty="No users found"
        top={
          <>
            <Note>
              Phone numbers and emails are masked. Role changes take effect on the user’s next
              request.
            </Note>
            <SearchField
              value={search}
              onChangeText={setSearch}
              placeholder="Search by name, phone or email"
            />
            <SwitchRow label="Staff only" value={staffOnly} onChange={setStaffOnly} />
          </>
        }
        renderItem={(u) => (
          <RowCard
            title={u.name ?? 'No name'}
            subtitle={u.identifiers.map((i) => i.value).join('\n')}
            chip={{
              label: titleCase(u.status),
              tone: u.status === 'ACTIVE' ? 'success' : 'danger',
            }}
          >
            <KV label="Last sign-in" value={u.lastLoginAt ? ago(u.lastLoginAt) : 'Never'} />
            {u.memberships.length ? (
              <Text variant="caption" weight="600" color={color.inkMuted}>
                {canManage ? 'Memberships (tap to change the role)' : 'Memberships'}
              </Text>
            ) : null}
            {u.memberships.map((m) => (
              <Row
                key={m.organizationId}
                title={m.organizationName}
                subtitle={m.status === 'ACTIVE' ? null : titleCase(m.status)}
                chip={{ label: titleCase(m.roleCode), tone: m.isInternal ? 'review' : 'neutral' }}
                // The server refuses a change to your own staff role.
                onPress={
                  canManage && !(m.isInternal && u.id === myId)
                    ? () => setRole({ u, m, code: m.roleCode })
                    : undefined
                }
              />
            ))}
            {canManage && u.id !== myId ? (
              <Actions>
                <Button
                  label={u.status === 'ACTIVE' ? 'Suspend' : 'Reactivate'}
                  size="md"
                  variant="ghost"
                  onPress={() => setStatus(u)}
                />
              </Actions>
            ) : null}
          </RowCard>
        )}
      />
      <ConfirmSheet
        open={!!status}
        onClose={() => setStatus(null)}
        danger={suspend}
        title={`${suspend ? 'Suspend' : 'Reactivate'} ${status?.name ?? 'user'}`}
        description={
          suspend ? 'All their sessions are revoked immediately.' : 'They can sign in again.'
        }
        confirmLabel={suspend ? 'Suspend' : 'Reactivate'}
        onConfirm={async (reason) => {
          if (status)
            await run(
              'status',
              () =>
                adminApi().admin.updateUser(status.id, {
                  status: suspend ? 'SUSPENDED' : 'ACTIVE',
                  reason,
                }),
              { success: 'Saved', invalidate: [KEY], rethrow: true },
            );
        }}
      />
      <ConfirmSheet
        open={!!role}
        onClose={() => setRole(null)}
        title={`Change role for ${role?.u.name ?? 'user'}`}
        description={role?.m.organizationName}
        confirmLabel="Save role"
        disabled={!role || (role.code === role.m.roleCode && role.m.status === 'ACTIVE')}
        onConfirm={async (reason) => {
          if (role)
            await run(
              'role',
              () =>
                adminApi().admin.putMembership(role.u.id, {
                  organizationId: role.m.organizationId,
                  roleCode: role.code,
                  reason,
                }),
              { success: 'Role changed', invalidate: [KEY, ROLES_KEY], rethrow: true },
            );
        }}
      >
        <SelectField
          label="Role"
          value={role?.code ?? ''}
          onChange={(code) => setRole((r) => (r ? { ...r, code } : r))}
          options={(roles.data ?? [])
            .filter((r) => r.active && (r.scope === 'PLATFORM') === !!role?.m.isInternal)
            .map((r) => ({ value: r.code, label: r.name, hint: r.description ?? undefined }))}
        />
        {roles.isError ? (
          <Note tone="danger">Could not load the roles. Close this and try again.</Note>
        ) : null}
        {role && role.m.status !== 'ACTIVE' ? (
          <Note tone="warning">
            {`This membership is ${role.m.status.toLowerCase()}. Saving a role makes it active again.`}
          </Note>
        ) : null}
      </ConfirmSheet>
    </>
  );
}
