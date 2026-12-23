import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ModuleDto, SettingDto } from '@dd/shared';
import { Button, Card, Chip } from '../../components/ui';
import { spacing } from '../../theme';
import { useCan } from '../AdminAuthProvider';
import { ago } from '../format';
import {
  AdminPage,
  ConfirmSheet,
  Empty,
  KV,
  Loaded,
  Note,
  Pills,
  RowCard,
  SearchField,
  SwitchRow,
  useAction,
} from '../kit';
import { adminApi } from '../session';
import { useAdminNav } from '../useAdminNav';
import { SETTINGS_KEY, SettingSheet } from './config/setting-sheet';
import { Chips, withDetails } from './config/shared';
import { isFlag, type Schema } from './config/typed-editor';

const MODULES_KEY = ['admin', 'modules'];
type Tab = 'settings' | 'modules';

export function ConfigScreen() {
  const nav = useAdminNav();
  const canAudit = useCan('audit.view');
  const settings = useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: () => adminApi().admin.settings(),
  });
  const modules = useQuery({ queryKey: MODULES_KEY, queryFn: () => adminApi().admin.modules() });
  const [tab, setTab] = useState<Tab>('settings');
  return (
    <AdminPage
      title="Configuration centre"
      onRefresh={() => Promise.all([settings.refetch(), modules.refetch()])}
      below={
        <Pills<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'settings', label: 'Flags & settings' },
            { value: 'modules', label: 'Modules' },
          ]}
        />
      }
    >
      <Note>Every change is versioned and written to the audit log with your reason.</Note>
      {canAudit ? (
        <Button
          label="View audit log"
          variant="ghost"
          size="md"
          onPress={() => nav.navigate('Audit')}
        />
      ) : null}
      {tab === 'settings' ? (
        <Loaded query={settings}>{(rows) => <Settings settings={rows} />}</Loaded>
      ) : (
        <Loaded query={modules}>{(rows) => <Modules modules={rows} />}</Loaded>
      )}
    </AdminPage>
  );
}

function preview(v: unknown): string {
  if (v === null || v === undefined) return '—';
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return t.length > 80 ? `${t.slice(0, 80)}…` : t;
}

const lastChange = (s: SettingDto) =>
  s.overrides.reduce<string | null>((a, o) => (!a || o.updatedAt > a ? o.updatedAt : a), null);

function Settings({ settings }: { settings: SettingDto[] }) {
  const [q, setQ] = useState('');
  const [flagsOnly, setFlagsOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const needle = q.trim().toLowerCase();
  const rows = settings.filter(
    (s) =>
      (!flagsOnly || isFlag(s.jsonSchema as Schema)) &&
      (!needle ||
        s.key.toLowerCase().includes(needle) ||
        s.description.toLowerCase().includes(needle)),
  );
  const current = settings.find((s) => s.key === open);
  return (
    <>
      <SearchField value={q} onChangeText={setQ} placeholder="Search settings" />
      <SwitchRow label="Flags only" value={flagsOnly} onChange={setFlagsOnly} />
      <Note>Most specific scope wins: user, organisation, role, plan, country, global.</Note>
      {rows.length ? null : <Empty title="No settings match" />}
      {rows.map((s) => {
        const last = lastChange(s);
        const scoped = s.overrides.filter((o) => o.scopeType !== 'GLOBAL');
        return (
          <RowCard
            key={s.key}
            title={s.key}
            subtitle={s.description}
            onPress={() => setOpen(s.key)}
          >
            <KV label="Value" value={s.sensitive ? '••••••' : preview(s.effective)} />
            <KV label="Changed" value={last ? ago(last) : 'Default'} />
            {scoped.length ? (
              <Chips>
                {scoped.map((o) => (
                  <Chip
                    key={`${o.scopeType}:${o.scopeId}`}
                    tone="review"
                    label={`${o.scopeType.toLowerCase()}: ${o.scopeId}`}
                  />
                ))}
              </Chips>
            ) : null}
          </RowCard>
        );
      })}
      {current ? (
        <SettingSheet key={current.key} setting={current} onClose={() => setOpen(null)} />
      ) : null}
    </>
  );
}

function Modules({ modules }: { modules: ModuleDto[] }) {
  const { run } = useAction();
  const canToggle = useCan('module.toggle');
  const [pending, setPending] = useState<{ m: ModuleDto; enabled: boolean } | null>(null);
  const isOn = (code: string) => !!modules.find((m) => m.code === code)?.enabled;
  const affected = pending
    ? modules.filter((m) => m.enabled && m.dependsOn.includes(pending.m.code))
    : [];
  return (
    <>
      <Note>
        {`${modules.filter((m) => m.enabled).length} of ${modules.length} on. Dependencies are checked before a switch.`}
      </Note>
      {modules.map((m) => {
        const missing = m.dependsOn.filter((d) => !isOn(d));
        return (
          <Card key={m.code} style={{ gap: spacing[2] }}>
            <SwitchRow
              label={m.name}
              hint={m.code}
              value={m.enabled}
              disabled={!canToggle || m.core || (!m.enabled && missing.length > 0)}
              onChange={(enabled) => setPending({ m, enabled })}
            />
            {m.core || m.phase ? (
              <Chips>
                {m.core ? <Chip label="Core" tone="review" /> : null}
                {m.phase ? <Chip label={m.phase} /> : null}
              </Chips>
            ) : null}
            {m.dependsOn.length ? <Note>{`Needs: ${m.dependsOn.join(', ')}`}</Note> : null}
            {missing.length && !m.enabled ? (
              <Note tone="warning">{`Turn on ${missing.join(', ')} first`}</Note>
            ) : null}
          </Card>
        );
      })}
      <ConfirmSheet
        open={!!pending}
        onClose={() => setPending(null)}
        danger={!!pending && !pending.enabled}
        title={pending ? `${pending.enabled ? 'Enable' : 'Disable'} ${pending.m.name}` : ''}
        description={
          pending && !pending.enabled && affected.length
            ? `Also affects: ${affected.map((d) => d.name).join(', ')}.`
            : 'Takes effect for every user immediately.'
        }
        confirmLabel={pending?.enabled ? 'Enable' : 'Disable'}
        onConfirm={async (reason) => {
          if (!pending) return;
          const { m, enabled } = pending;
          await run(
            'toggle',
            () => withDetails(() => adminApi().admin.toggleModule(m.code, enabled, reason)),
            {
              success: `${m.name} ${enabled ? 'enabled' : 'disabled'}`,
              invalidate: [MODULES_KEY],
              rethrow: true,
            },
          );
        }}
      />
    </>
  );
}
