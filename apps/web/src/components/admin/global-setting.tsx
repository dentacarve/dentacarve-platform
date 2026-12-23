'use client';
/**
 * Dedicated admin editors for one registry setting (payments.routing,
 * credits.topUpPacks, whatsapp.*): load the GLOBAL value, validate drafts with
 * the shared zod schema from @dd/shared SETTINGS, and save through the same
 * audited PUT /v1/admin/settings/:key the config centre uses (reason required).
 */
import { SETTINGS, type SettingKey, type SettingValue } from '@dd/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useCan } from '@/components/shell/session-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { admin } from '@/lib/api/adapter';
import { notify } from '@/lib/api/hooks';
import { ago, titleCase } from '@/lib/format';

export function useGlobalSetting<K extends SettingKey>(key: K) {
  const q = useQuery({ queryKey: ['settings'], queryFn: () => admin.settings() });
  const setting = q.data?.find((s) => s.key === key);
  const global = setting?.overrides.find((o) => o.scopeType === 'GLOBAL');
  const parsed = setting
    ? SETTINGS[key].schema.safeParse(global ? global.value : setting.default)
    : null;
  return {
    q,
    setting,
    /** Saved GLOBAL value (or the code default), normalised by the schema. */
    value: (parsed?.success ? parsed.data : SETTINGS[key].default) as SettingValue<K>,
    global,
    scoped: setting?.overrides.filter((o) => o.scopeType !== 'GLOBAL') ?? [],
  };
}

/** May this person save the setting? Sensitive ones need the security permission. */
export function useCanEditSetting(key: string): boolean {
  const security = useCan('config.security.edit');
  const config = useCan('config.edit');
  const def = (SETTINGS as Record<string, { sensitive?: boolean } | undefined>)[key];
  return security || (config && !def?.sensitive);
}

/** Zod issues as "path: message" lines (empty = valid). */
export function issuesOf<K extends SettingKey>(key: K, value: unknown): string[] {
  const r = SETTINGS[key].schema.safeParse(value);
  return r.success
    ? []
    : r.error.issues.map((i) => `${i.path.length ? `${i.path.join('.')}: ` : ''}${i.message}`);
}

export function SettingSaveBar<K extends SettingKey>({
  settingKey,
  value,
  base,
  onDiscard,
  label = 'Save',
  extraErrors = [],
}: {
  settingKey: K;
  value: unknown;
  base: unknown;
  onDiscard: () => void;
  label?: string;
  /** Page-level checks on top of the schema (e.g. duplicate codes). */
  extraErrors?: string[];
}) {
  const qc = useQueryClient();
  const canEdit = useCanEditSetting(settingKey);
  const [open, setOpen] = useState(false);
  const dirty = JSON.stringify(value) !== JSON.stringify(base);
  const errors = [...issuesOf(settingKey, value), ...extraErrors];
  if (!canEdit)
    return (
      <p className="mt-5 border-t border-border pt-4 text-small text-ink-muted">
        You can look at this, but not change it.
      </p>
    );
  return (
    <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4">
      {dirty && errors.length ? (
        <ul role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
          {errors.slice(0, 6).map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="ghost" disabled={!dirty} onClick={onDiscard}>
          Discard
        </Button>
        <Button
          disabled={!dirty || errors.length > 0}
          onClick={() => setOpen(true)}
          data-testid={`save-${settingKey}`}
        >
          {label}
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Save ${settingKey}`}
        description="Global value. Takes effect immediately and is written to the audit log with your reason."
        confirmLabel="Save setting"
        onConfirm={async (reason) => {
          const parsed = SETTINGS[settingKey].schema.parse(value);
          await admin.putSetting(settingKey, {
            scopeType: 'GLOBAL',
            scopeId: '*',
            value: parsed,
            reason,
          });
          notify(null, 'Saved (audited)');
          await qc.invalidateQueries({ queryKey: ['settings'] });
        }}
      >
        <pre className="max-h-48 overflow-auto rounded-md bg-surface-raised p-3 font-mono text-caption">
          {JSON.stringify(value, null, 2)}
        </pre>
      </ConfirmDialog>
    </div>
  );
}

/** "Sensitive", last change, and a pointer to scoped overrides that win over the global value. */
export function SettingMeta({ info }: { info: ReturnType<typeof useGlobalSetting> }) {
  const { setting, global, scoped } = info;
  if (!setting) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 text-caption text-ink-muted">
      <Badge tone="outline" className="font-mono">
        {setting.key}
      </Badge>
      {setting.sensitive ? (
        <Badge tone="warning">
          <Lock className="size-3" aria-hidden /> Sensitive: super admins only
        </Badge>
      ) : null}
      <span>
        {global
          ? `Global v${global.version} · changed ${ago(global.updatedAt)}`
          : 'Using the built-in default'}
      </span>
      {scoped.length ? (
        <span>
          · {scoped.length} scoped override{scoped.length === 1 ? '' : 's'} (
          {scoped.map((o) => `${titleCase(o.scopeType).toLowerCase()} ${o.scopeId}`).join(', ')})
          win for those customers —{' '}
          <Link href="/admin/config" className="underline">
            edit in Config centre
          </Link>
        </span>
      ) : null}
    </div>
  );
}
