'use client';
import type { AdminRoleDto } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/shell/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Select } from '@/components/ui/field';
import { EmptyState, ErrorState, LoadingBlock, StubBadge } from '@/components/ui/states';
import { admin } from '@/lib/api/adapter';
import { notify } from '@/lib/api/hooks';
import { cn } from '@/lib/cn';
import { titleCase } from '@/lib/format';

export function Roles() {
  const qc = useQueryClient();
  const roles = useQuery({ queryKey: ['admin-roles'], queryFn: admin.roles });
  const perms = useQuery({ queryKey: ['admin-permissions'], queryFn: admin.permissions });
  const [sel, setSel] = useState<string | null>(null);
  const list = roles.data?.data ?? [];
  const role = list.find((r) => r.code === sel) ?? list[0];
  const [draft, setDraft] = useState<AdminRoleDto | null>(null);
  const [confirm, setConfirm] = useState(false);
  const current = draft && draft.code === role?.code ? draft : role;
  const modules = useMemo(() => {
    const m = new Map<string, { code: string; description: string | null }[]>();
    for (const p of perms.data?.data ?? []) {
      const k = p.moduleCode ?? p.code.split('.')[0]!;
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return [...m.entries()];
  }, [perms.data]);
  const dirty =
    !!draft &&
    !!role &&
    JSON.stringify([...draft.permissions].sort()) !== JSON.stringify([...role.permissions].sort());

  return (
    <>
      <PageHeader
        eyebrow="Admin console · People"
        title="Roles & permissions"
        actions={
          <Button
            variant="secondary"
            onClick={() =>
              setDraft({
                code: '',
                name: 'New role',
                description: null,
                scope: 'ORGANIZATION',
                permissions: [],
                isSystem: false,
                active: true,
                limits: null,
                memberCount: 0,
              })
            }
          >
            <Plus className="size-4" aria-hidden /> New role
          </Button>
        }
      />
      {roles.isPending ? (
        <LoadingBlock rows={8} />
      ) : roles.isError ? (
        <ErrorState error={roles.error} onRetry={() => roles.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState title="No roles" />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(220px,280px)_minmax(0,1fr)]">
          <Card className="h-max p-3 md:p-3">
            <div className="mb-2 flex justify-end">
              <StubBadge show={roles.data?.source === 'stub'} />
            </div>
            <ul className="flex flex-col gap-1">
              {list.map((r) => (
                <li key={r.code}>
                  <button
                    type="button"
                    aria-current={current?.code === r.code}
                    onClick={() => {
                      setSel(r.code);
                      setDraft(null);
                    }}
                    className={cn(
                      'w-full rounded-md px-3 py-2 text-left',
                      current?.code === r.code ? 'bg-mint-200' : 'hover:bg-surface-raised',
                    )}
                  >
                    <span className="flex items-center gap-1.5 text-small font-semibold">
                      {r.name}
                      {!r.active ? <Badge tone="neutral">Inactive</Badge> : null}
                    </span>
                    <span className="text-caption text-ink-muted">
                      {titleCase(r.scope)} · {r.permissions.length} permissions · {r.memberCount}{' '}
                      {r.memberCount === 1 ? 'member' : 'members'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          {current ? (
            <Card>
              <CardHeader
                title={current.code ? current.name : 'New role'}
                description={current.description ?? undefined}
                actions={
                  <>
                    {current.isSystem ? <Badge tone="neutral">System</Badge> : null}
                    <Badge tone="outline">{titleCase(current.scope)}</Badge>
                    <Button
                      disabled={!(dirty || (draft && !draft.code))}
                      onClick={() => setConfirm(true)}
                    >
                      Save role
                    </Button>
                  </>
                }
              />
              {draft && !draft.code ? (
                <div className="mb-4 grid gap-3 sm:grid-cols-3">
                  <Field label="Name" htmlFor="r-name">
                    <Input
                      id="r-name"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    />
                  </Field>
                  <Field label="Scope" htmlFor="r-scope">
                    <Select
                      id="r-scope"
                      value={draft.scope}
                      onChange={(e) => setDraft({ ...draft, scope: e.target.value })}
                    >
                      <option value="ORGANIZATION">Organisation (customer)</option>
                      <option value="PLATFORM">Platform (staff)</option>
                    </Select>
                  </Field>
                  <Field label="Description" htmlFor="r-desc">
                    <Input
                      id="r-desc"
                      value={draft.description ?? ''}
                      onChange={(e) => setDraft({ ...draft, description: e.target.value || null })}
                    />
                  </Field>
                </div>
              ) : null}
              {perms.isPending ? (
                <LoadingBlock rows={6} />
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {modules.map(([mod, ps]) => (
                    <fieldset
                      key={mod}
                      className="rounded-card border border-border bg-surface-raised p-3"
                    >
                      <legend className="px-1 text-label font-semibold">{titleCase(mod)}</legend>
                      <div className="flex flex-col gap-1.5">
                        {ps.map((p) => (
                          <Checkbox
                            key={p.code}
                            checked={current.permissions.includes(p.code)}
                            onChange={(e) => {
                              const base =
                                draft && draft.code === current.code ? draft : { ...current };
                              setDraft({
                                ...base,
                                permissions: e.target.checked
                                  ? [...base.permissions, p.code]
                                  : base.permissions.filter((x) => x !== p.code),
                              });
                            }}
                            label={
                              <span>
                                <span className="font-mono text-[12.5px]">{p.code}</span>
                                {p.description ? (
                                  <span className="block text-caption text-ink-muted">
                                    {p.description}
                                  </span>
                                ) : null}
                              </span>
                            }
                          />
                        ))}
                      </div>
                    </fieldset>
                  ))}
                </div>
              )}
            </Card>
          ) : null}
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Save ${current?.name}`}
        description="Everyone with this role gets the new permissions on their next request."
        confirmLabel="Save role"
        onConfirm={async (reason) => {
          if (!current) return;
          notify(
            await admin.saveRole(
              current.code || null,
              {
                name: current.name,
                description: current.description,
                scope: current.scope as 'PLATFORM' | 'ORGANIZATION',
                permissions: current.permissions,
              },
              reason,
            ),
            'Role saved',
          );
          setDraft(null);
          await qc.invalidateQueries({ queryKey: ['admin-roles'] });
        }}
      />
    </>
  );
}
