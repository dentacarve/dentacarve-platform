import { useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { usePreventRemove } from '@react-navigation/native';
import type { AdminRoleDto, PermissionDto, RoleDto } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { Button, TextField } from '../../../components/ui';
import { useCan } from '../../AdminAuthProvider';
import { titleCase } from '../../format';
import {
  AdminPage,
  ConfirmSheet,
  Empty,
  KV,
  Loaded,
  Note,
  SearchField,
  Section,
  SelectField,
  SwitchRow,
  useAction,
} from '../../kit';
import { adminApi } from '../../session';
import { ROLES_KEY } from './keys';

const codeFrom = (name: string) =>
  name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

/** One role, full page. Back returns to the list (and asks first when there are changes). */
export function RoleEditor({
  role,
  takenCodes,
  onClose,
}: {
  role: AdminRoleDto;
  takenCodes: string[];
  onClose: () => void;
}) {
  const isNew = !role.code;
  // The server never lets this role be changed: it always has everything.
  const fixed = role.code === 'SUPER_ADMIN';
  const canEdit = useCan('role.edit') && !fixed;
  const { run } = useAction();
  const perms = useQuery({
    queryKey: ['admin', 'permissions'],
    queryFn: () => adminApi().admin.permissions(),
  });
  const [d, setD] = useState(role);
  const [search, setSearch] = useState('');
  const [confirm, setConfirm] = useState(false);

  const added = d.permissions.filter((c) => !role.permissions.includes(c));
  const removed = role.permissions.filter((c) => !d.permissions.includes(c));
  const dirty =
    added.length > 0 || removed.length > 0 || (isNew && (!!d.name.trim() || !!d.description));
  const code = isNew ? codeFrom(d.name) : role.code;
  // Saving writes to the code, so a second role with the same name would replace the first.
  const codeError = !isNew
    ? null
    : takenCodes.includes(code)
      ? 'A role with this name already exists.'
      : /^[A-Z][A-Z0-9_]{1,40}$/.test(code)
        ? null
        : 'Use a name with at least 2 letters, starting with a letter.';

  usePreventRemove(true, () => {
    if (!dirty) return onClose();
    Alert.alert('Discard changes?', 'This role has changes that are not saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: onClose },
    ]);
  });

  const modules = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const m = new Map<string, PermissionDto[]>();
    for (const p of perms.data ?? []) {
      if (needle && !`${p.code} ${p.description ?? ''}`.toLowerCase().includes(needle)) continue;
      const k = p.moduleCode ?? p.code.split('.')[0] ?? p.code;
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return [...m.entries()];
  }, [perms.data, search]);

  return (
    <AdminPage
      title={isNew ? 'New role' : role.name}
      subtitle={role.description ?? undefined}
      onRefresh={() => perms.refetch()}
      footer={
        canEdit ? (
          <Button
            label="Save role"
            disabled={!dirty || !!codeError}
            onPress={() => setConfirm(true)}
          />
        ) : undefined
      }
    >
      {fixed ? <Note>Super admin always has every permission. It cannot be changed.</Note> : null}
      {isNew ? (
        <Section>
          <TextField
            label="Name"
            value={d.name}
            maxLength={80}
            error={d.name.trim() ? codeError : null}
            onChangeText={(name) => setD({ ...d, name })}
          />
          <SelectField
            label="Scope"
            value={d.scope}
            onChange={(scope) => setD({ ...d, scope })}
            options={[
              { value: 'ORGANIZATION', label: 'Organisation (customer)' },
              { value: 'PLATFORM', label: 'Platform (staff)' },
            ]}
          />
          <TextField
            label="Description"
            value={d.description ?? ''}
            maxLength={300}
            onChangeText={(t) => setD({ ...d, description: t || null })}
          />
          {code ? <KV label="Code" value={code} /> : null}
        </Section>
      ) : (
        <Section>
          <KV label="Code" value={role.code} />
          <KV label="Scope" value={titleCase(role.scope)} />
          <KV label="Members" value={role.memberCount} />
          {role.isSystem ? <KV label="Type" value="System" /> : null}
        </Section>
      )}
      <SearchField value={search} onChangeText={setSearch} placeholder="Search permissions" />
      <Loaded query={perms}>
        {() =>
          modules.length ? (
            modules.map(([mod, list]) => (
              <Section key={mod} title={titleCase(mod)}>
                {list.map((p) => (
                  <SwitchRow
                    key={p.code}
                    label={p.description ?? p.code}
                    hint={p.description ? p.code : undefined}
                    value={d.permissions.includes(p.code)}
                    disabled={!canEdit}
                    onChange={(on) =>
                      setD((x) => ({
                        ...x,
                        permissions: on
                          ? [...x.permissions, p.code]
                          : x.permissions.filter((c) => c !== p.code),
                      }))
                    }
                  />
                ))}
              </Section>
            ))
          ) : (
            <Empty title="No permissions found" />
          )
        }
      </Loaded>
      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title={`Save ${d.name.trim()}`}
        description="Everyone with this role gets the new permissions on their next request."
        confirmLabel="Save role"
        onConfirm={async (reason) => {
          await run(
            'save',
            () =>
              adminApi().http.request<RoleDto>(
                'PUT',
                `/v1/admin/roles/${encodeURIComponent(code)}`,
                {
                  body: {
                    name: d.name.trim(),
                    description: d.description,
                    scope: d.scope,
                    permissions: d.permissions,
                    reason,
                    ...(isNew ? { create: true } : {}),
                  },
                },
              ),
            { success: 'Role saved', invalidate: [ROLES_KEY], rethrow: true },
          );
          onClose();
        }}
      >
        {added.length ? <Note>{`Added: ${added.join(', ')}`}</Note> : null}
        {removed.length ? <Note tone="warning">{`Removed: ${removed.join(', ')}`}</Note> : null}
      </ConfirmSheet>
    </AdminPage>
  );
}
