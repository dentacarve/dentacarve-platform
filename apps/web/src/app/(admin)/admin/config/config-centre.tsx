'use client';
import type { ModuleDto, ScopeType, SettingDto } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Lock, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCanEditSetting } from '@/components/admin/global-setting';
import { BandNotice, PageHeader } from '@/components/shell/page-header';
import { useCan } from '@/components/shell/session-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/card';
import { ConfirmDialog, Dialog } from '@/components/ui/dialog';
import { Checkbox, Field, Input, Select } from '@/components/ui/field';
import { Switch } from '@/components/ui/switch';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/ui/states';
import { Table, TableWrap, Td, Th, THead, Tr } from '@/components/ui/table';
import { admin } from '@/lib/api/adapter';
import { notify } from '@/lib/api/hooks';
import { ago, titleCase } from '@/lib/format';
import { isTyped, JsonEditor, TypedEditor } from './json-editor';

const SCOPE_HINT: Record<string, string> = {
  GLOBAL: '*',
  COUNTRY: 'Country code, e.g. IN',
  PLAN: 'Plan code, e.g. LAB_100',
  ORGANIZATION: 'Organisation id',
  ROLE: 'Role code, e.g. DESIGNER',
  USER: 'User id',
};

/** Boolean-only settings are presented as feature flags. */
const isFlag = (s: SettingDto) => {
  const js = s.jsonSchema as { type?: string; properties?: Record<string, { type?: string }> };
  return (
    js.type === 'boolean' ||
    (js.type === 'object' &&
      !!js.properties &&
      Object.values(js.properties).every((p) => p.type === 'boolean'))
  );
};

export function ConfigCentre() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => admin.settings() });
  const modules = useQuery({ queryKey: ['modules'], queryFn: admin.modules });
  return (
    <>
      <PageHeader eyebrow="Admin console · Configuration" title="Configuration centre" />
      <BandNotice
        action={
          <Link href="/admin/audit" className="underline">
            View audit log
          </Link>
        }
      >
        <FileText className="mr-2 inline size-4" aria-hidden />
        Every change is versioned and written to the audit log with your reason.
      </BandNotice>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.35fr)]">
        <div>
          {modules.isPending ? (
            <LoadingBlock rows={8} />
          ) : modules.isError ? (
            <ErrorState error={modules.error} onRetry={() => modules.refetch()} />
          ) : (
            <ModulesPanel modules={modules.data} />
          )}
        </div>
        <div>
          {settings.isPending ? (
            <LoadingBlock rows={8} />
          ) : settings.isError ? (
            <ErrorState error={settings.error} onRetry={() => settings.refetch()} />
          ) : (
            <SettingsPanel settings={settings.data} />
          )}
        </div>
      </div>
    </>
  );
}

function SettingsPanel({ settings }: { settings: SettingDto[] }) {
  const canSecurity = useCan('config.security.edit');
  const canConfig = useCan('config.edit');
  const [q, setQ] = useState('');
  const [flagsOnly, setFlagsOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const rows = settings.filter(
    (s) =>
      (!flagsOnly || isFlag(s)) &&
      (!q ||
        s.key.toLowerCase().includes(q.toLowerCase()) ||
        s.description.toLowerCase().includes(q.toLowerCase())),
  );
  const current = settings.find((s) => s.key === open);
  const last = (s: SettingDto) =>
    s.overrides.reduce<string | null>((a, o) => (!a || o.updatedAt > a ? o.updatedAt : a), null);
  return (
    <Card>
      <CardHeader
        title="Feature flags & settings"
        description="Most specific scope wins: user, organisation, role, plan, country, global."
        actions={
          <>
            <Checkbox
              label="Flags only"
              checked={flagsOnly}
              onChange={(e) => setFlagsOnly(e.target.checked)}
            />
            <Input
              aria-label="Search settings"
              placeholder="Search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="h-10 w-44"
            />
          </>
        }
      />
      {rows.length === 0 ? (
        <EmptyState title="No settings match" />
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <tr>
                <Th>Key</Th>
                <Th>Scope</Th>
                <Th>Value</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </THead>
            <tbody>
              {rows.map((s) => (
                <Tr key={s.key}>
                  <Td>
                    <p className="font-mono text-[12.5px] font-semibold">{s.key}</p>
                    <p className="max-w-52 truncate text-caption text-ink-muted">{s.description}</p>
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone="neutral">global</Badge>
                      {s.overrides
                        .filter((o) => o.scopeType !== 'GLOBAL')
                        .map((o) => (
                          <Badge key={`${o.scopeType}:${o.scopeId}`} tone="mint">
                            {o.scopeType.toLowerCase()}: {o.scopeId}
                          </Badge>
                        ))}
                    </div>
                  </Td>
                  <Td className="max-w-40">
                    <p className="truncate font-mono text-[12.5px]">
                      {s.sensitive ? '••••••' : preview(s.effective)}
                    </p>
                    <p className="text-caption text-ink-muted">
                      {last(s) ? `changed ${ago(last(s))}` : 'default'}
                    </p>
                  </Td>
                  <Td className="text-right">
                    <Button size="sm" variant="secondary" onClick={() => setOpen(s.key)}>
                      {canSecurity || (canConfig && !s.sensitive) ? 'Edit' : 'View'}
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
      <Dialog
        open={!!current}
        onOpenChange={(v) => !v && setOpen(null)}
        title={<span className="font-mono">{current?.key}</span>}
        description={current?.description}
        wide
      >
        {current ? <SettingEditor key={current.key} setting={current} /> : null}
      </Dialog>
    </Card>
  );
}

function preview(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'object') {
    const t = JSON.stringify(v);
    return t.length > 28 ? `${t.slice(0, 28)}…` : t;
  }
  return String(v);
}

function SettingEditor({ setting }: { setting: SettingDto }) {
  const qc = useQueryClient();
  const canEdit = useCanEditSetting(setting.key);
  const [scopeType, setScopeType] = useState<ScopeType>(setting.scopes[0] ?? 'GLOBAL');
  const [scopeId, setScopeId] = useState('*');
  const override = setting.overrides.find(
    (o) => o.scopeType === scopeType && o.scopeId === (scopeType === 'GLOBAL' ? '*' : scopeId),
  );
  const base = override ? override.value : (setting.effective ?? setting.default);
  const [draft, setDraft] = useState<unknown>(base);
  const [text, setText] = useState(JSON.stringify(base, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'save' | 'reset' | null>(null);
  const typed = isTyped(setting.jsonSchema as never);
  const value = typed
    ? draft
    : (() => {
        try {
          return JSON.parse(text);
        } catch {
          return undefined;
        }
      })();
  const dirty = JSON.stringify(value) !== JSON.stringify(base);
  const sid = scopeType === 'GLOBAL' ? '*' : scopeId.trim();

  const resetTo = (v: unknown) => {
    setDraft(v);
    setText(JSON.stringify(v, null, 2));
    setJsonError(null);
  };

  return (
    <div>
      {setting.sensitive ? (
        <Badge tone="warning" className="mb-3">
          <Lock className="size-3" aria-hidden /> Sensitive
        </Badge>
      ) : null}
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Field label="Scope" htmlFor="s-scope">
          <Select
            id="s-scope"
            value={scopeType}
            onChange={(e) => {
              const st = e.target.value as ScopeType;
              setScopeType(st);
              const o = setting.overrides.find(
                (x) => x.scopeType === st && (st === 'GLOBAL' || x.scopeId === scopeId),
              );
              resetTo(o ? o.value : (setting.effective ?? setting.default));
            }}
          >
            {setting.scopes.map((s) => (
              <option key={s} value={s}>
                {titleCase(s)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Scope id" htmlFor="s-scope-id" hint={SCOPE_HINT[scopeType]}>
          <Input
            id="s-scope-id"
            value={sid}
            disabled={scopeType === 'GLOBAL'}
            onChange={(e) => setScopeId(e.target.value)}
          />
        </Field>
      </div>
      <fieldset disabled={!canEdit} className="min-w-0">
        {typed ? (
          <TypedEditor schema={setting.jsonSchema as never} value={draft} onChange={setDraft} />
        ) : (
          <JsonEditor
            value={text}
            error={jsonError}
            onChange={(t) => {
              setText(t);
              try {
                JSON.parse(t);
                setJsonError(null);
              } catch (e) {
                setJsonError((e as Error).message);
              }
            }}
          />
        )}
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-caption text-ink-muted">
          {override
            ? `Override v${override.version} · updated ${ago(override.updatedAt)}`
            : 'Using the default for this scope.'}
        </p>
        {canEdit ? (
          <div className="flex gap-2">
            <Button variant="ghost" disabled={!dirty} onClick={() => resetTo(base)}>
              Discard
            </Button>
            {override ? (
              <Button variant="secondary" onClick={() => setConfirm('reset')}>
                <RotateCcw className="size-4" aria-hidden /> Reset to default
              </Button>
            ) : null}
            <Button
              disabled={
                !dirty || !!jsonError || value === undefined || (scopeType !== 'GLOBAL' && !sid)
              }
              onClick={() => setConfirm('save')}
            >
              Save
            </Button>
          </div>
        ) : null}
      </div>

      {setting.overrides.length ? (
        <div className="mt-6">
          <p className="mb-2 text-label font-semibold">All overrides</p>
          <ul className="divide-y divide-border rounded-md border border-border">
            {setting.overrides.map((o) => (
              <li
                key={`${o.scopeType}:${o.scopeId}`}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-small"
              >
                <span>
                  <Badge tone="outline">{titleCase(o.scopeType)}</Badge>{' '}
                  <span className="font-mono">{o.scopeId}</span>
                </span>
                <span className="max-w-md truncate font-mono text-caption text-ink-muted">
                  {JSON.stringify(o.value)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm === 'save'}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={`Save ${setting.key}`}
        description={`Scope ${titleCase(scopeType)}${scopeType === 'GLOBAL' ? '' : ` · ${sid}`}. Takes effect immediately.`}
        confirmLabel="Save setting"
        onConfirm={async (reason) => {
          await admin.putSetting(setting.key, { scopeType, scopeId: sid, value, reason });
          notify(null, 'Setting saved');
          await qc.invalidateQueries({ queryKey: ['settings'] });
        }}
      >
        <pre className="max-h-48 overflow-auto rounded-md bg-surface-raised p-3 font-mono text-caption">
          {JSON.stringify(value, null, 2)}
        </pre>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === 'reset'}
        onOpenChange={(v) => !v && setConfirm(null)}
        danger
        title={`Reset ${setting.key}`}
        description="Removes this override. The scope falls back to the next level (or the default)."
        confirmLabel="Reset"
        onConfirm={async (reason) => {
          await admin.resetSetting(setting.key, scopeType, sid, reason);
          notify(null, 'Override removed');
          await qc.invalidateQueries({ queryKey: ['settings'] });
        }}
      />
    </div>
  );
}

function ModulesPanel({ modules }: { modules: ModuleDto[] }) {
  const canToggle = useCan('module.toggle');
  const qc = useQueryClient();
  const [pending, setPending] = useState<{ m: ModuleDto; enabled: boolean } | null>(null);
  const byCode = new Map(modules.map((m) => [m.code, m]));
  const dependents = (code: string) =>
    modules.filter((m) => m.enabled && m.dependsOn.includes(code));
  return (
    <Card>
      <CardHeader
        title="Module registry"
        description="Each module declares its routes, menus, permissions and settings. Dependencies are checked before a switch."
        actions={
          <Badge tone="outline">
            {modules.filter((m) => m.enabled).length} of {modules.length} on
          </Badge>
        }
      />
      <ul className="flex flex-col gap-2">
        {modules.map((m) => {
          const missing = m.dependsOn.filter((d) => !byCode.get(d)?.enabled);
          return (
            <li
              key={m.code}
              className="flex items-start justify-between gap-3 rounded-md border border-border bg-surface-raised px-4 py-3"
            >
              <div className="min-w-0">
                <p className="font-semibold">
                  {m.name} {m.core ? <Badge tone="dark">Core</Badge> : null}{' '}
                  {m.phase ? <Badge tone="outline">{m.phase}</Badge> : null}
                </p>
                <p className="font-mono text-caption text-ink-muted">{m.code}</p>
                {m.dependsOn.length ? (
                  <p className="mt-1 text-caption text-ink-muted">
                    Needs: {m.dependsOn.join(', ')}
                  </p>
                ) : null}
                {missing.length && !m.enabled ? (
                  <p className="mt-1 text-caption text-warning">
                    Turn on {missing.join(', ')} first
                  </p>
                ) : null}
              </div>
              <Switch
                checked={m.enabled}
                disabled={!canToggle || m.core || (!m.enabled && missing.length > 0)}
                onCheckedChange={(v) => setPending({ m, enabled: v })}
                label={`${m.enabled ? 'Disable' : 'Enable'} ${m.name}`}
              />
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(v) => !v && setPending(null)}
        danger={pending ? !pending.enabled : false}
        title={pending ? `${pending.enabled ? 'Enable' : 'Disable'} ${pending.m.name}` : ''}
        description={
          pending && !pending.enabled && dependents(pending.m.code).length
            ? `Also affects: ${dependents(pending.m.code)
                .map((d) => d.name)
                .join(', ')}.`
            : 'Takes effect for every user immediately.'
        }
        confirmLabel={pending?.enabled ? 'Enable' : 'Disable'}
        onConfirm={async (reason) => {
          if (!pending) return;
          await admin.toggleModule(pending.m.code, pending.enabled, reason);
          notify(null, `${pending.m.name} ${pending.enabled ? 'enabled' : 'disabled'}`);
          await qc.invalidateQueries({ queryKey: ['modules'] });
        }}
      />
    </Card>
  );
}
