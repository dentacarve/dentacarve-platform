import { useState } from 'react';
import type { AdminRoleDto } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react-native';
import { IconButton } from '../../components/ui';
import { color } from '../../theme';
import { useCan } from '../AdminAuthProvider';
import { titleCase } from '../format';
import { AdminPage, Empty, Loaded, RowCard } from '../kit';
import { adminApi } from '../session';
import { ROLES_KEY } from './roles/keys';
import { RoleEditor } from './roles/RoleEditor';

const NEW_ROLE: AdminRoleDto = {
  code: '',
  name: '',
  description: null,
  scope: 'ORGANIZATION',
  permissions: [],
  isSystem: false,
  active: true,
  limits: null,
  memberCount: 0,
};

/** Roles and what each may do. */
export function RolesScreen() {
  const canEdit = useCan('role.edit');
  const q = useQuery({
    queryKey: ROLES_KEY,
    queryFn: () => adminApi().admin.roles({ includeInactive: 'true' }),
  });
  const [role, setRole] = useState<AdminRoleDto | null>(null);
  if (role)
    return (
      <RoleEditor
        role={role}
        takenCodes={(q.data ?? []).map((r) => r.code)}
        onClose={() => setRole(null)}
      />
    );
  return (
    <AdminPage
      title="Roles & permissions"
      onRefresh={() => q.refetch()}
      right={
        canEdit ? (
          <IconButton
            label="New role"
            icon={<Plus size={22} color={color.primary} />}
            onPress={() => setRole(NEW_ROLE)}
          />
        ) : undefined
      }
    >
      <Loaded query={q}>
        {(rows) =>
          rows.length ? (
            rows.map((r) => (
              <RowCard
                key={r.code}
                title={r.name}
                subtitle={`${titleCase(r.scope)} · ${r.permissions.length} permissions · ${r.memberCount} ${r.memberCount === 1 ? 'member' : 'members'}`}
                chip={
                  !r.active
                    ? { label: 'Inactive', tone: 'warning' }
                    : r.isSystem
                      ? { label: 'System' }
                      : undefined
                }
                onPress={() => setRole(r)}
              />
            ))
          ) : (
            <Empty title="No roles" />
          )
        }
      </Loaded>
    </AdminPage>
  );
}
