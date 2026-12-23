'use client';
import {
  SOCIAL_INFO,
  type SocialAccountDto,
  type SocialPlatform,
  usesLoginConfig,
  usesMetaApp,
} from '@dd/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Copy, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { errorMessage } from '@/components/ui/states';
import { dateTime } from '@/lib/format';
import { SOCIAL, social } from './social-api';

const STATUS: Record<SocialAccountDto['status'], { label: string; tone: BadgeTone }> = {
  NOT_SET_UP: { label: 'Not set up', tone: 'outline' },
  READY: { label: 'Ready to connect', tone: 'mint' },
  CONNECTED: { label: 'Connected', tone: 'success' },
  RECONNECT: { label: 'Connect again', tone: 'warning' },
};

export function Accounts({ accounts }: { accounts: SocialAccountDto[] }) {
  const qc = useQueryClient();
  const [keysFor, setKeysFor] = useState<SocialAccountDto | null>(null);
  const [off, setOff] = useState<SocialPlatform | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const reload = () => qc.invalidateQueries({ queryKey: SOCIAL });

  async function run(id: string, fn: () => Promise<unknown>) {
    setBusy(id);
    try {
      await fn();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {accounts.map((a) => {
          const info = SOCIAL_INFO[a.platform];
          const st = STATUS[a.status];
          const on = a.status === 'CONNECTED';
          return (
            <Card key={a.platform} className="flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-heading text-h-4 font-semibold text-primary">{info.name}</h2>
                <Badge tone={st.tone}>{st.label}</Badge>
              </div>
              {a.name ? (
                <p className="mt-2 text-small">
                  <span className="font-semibold">{a.name}</span>
                  {a.handle ? (
                    <span className="text-ink-muted"> · @{a.handle.replace(/^@/, '')}</span>
                  ) : null}
                </p>
              ) : null}
              {a.followers !== null ? (
                <p className="mt-1 text-small text-ink-muted" title={dateTime(a.statsAt)}>
                  {a.followers.toLocaleString('en-IN')} follower{a.followers === 1 ? '' : 's'}
                </p>
              ) : null}
              <p className="mt-2 text-caption text-ink-muted">{info.note}</p>
              {a.lastError ? <p className="mt-2 text-caption text-danger">{a.lastError}</p> : null}
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                {a.status !== 'NOT_SET_UP' && !on ? (
                  <Button
                    size="sm"
                    loading={busy === `c${a.platform}`}
                    onClick={() =>
                      run(`c${a.platform}`, async () => {
                        window.location.assign((await social.connect(a.platform)).authorizeUrl);
                      })
                    }
                  >
                    {a.status === 'RECONNECT' ? 'Connect again' : 'Connect'}
                  </Button>
                ) : null}
                {on ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy === `r${a.platform}`}
                    onClick={() =>
                      run(`r${a.platform}`, async () => {
                        await social.refreshAccount(a.platform);
                        await reload();
                      })
                    }
                  >
                    Refresh
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant={a.status === 'NOT_SET_UP' ? 'primary' : 'ghost'}
                  onClick={() => setKeysFor(a)}
                >
                  {a.status === 'NOT_SET_UP' ? 'Set up' : 'App keys'}
                </Button>
                {on || a.status === 'RECONNECT' ? (
                  <Button size="sm" variant="ghost" onClick={() => setOff(a.platform)}>
                    Disconnect
                  </Button>
                ) : null}
                {a.profileUrl ? (
                  <a
                    href={a.profileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 self-center text-small font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    Open <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                ) : null}
              </div>
            </Card>
          );
        })}
      </div>
      {keysFor ? (
        <KeysDialog
          account={keysFor}
          onClose={() => setKeysFor(null)}
          onSaved={async () => {
            toast.success('Keys saved. You can connect now.');
            await reload();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={!!off}
        onOpenChange={(v) => !v && setOff(null)}
        danger
        requireReason={false}
        title={off ? `Disconnect ${SOCIAL_INFO[off].name}?` : ''}
        description="Nothing can be posted or answered from here until you connect again. Posts already published stay up; scheduled ones will fail."
        confirmLabel="Disconnect"
        onConfirm={async () => {
          if (!off) return;
          await social.disconnect(off);
          await reload();
        }}
      />
    </>
  );
}

function KeysDialog({
  account,
  onClose,
  onSaved,
}: {
  account: SocialAccountDto;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const info = SOCIAL_INFO[account.platform];
  const [clientId, setClientId] = useState(account.clientId ?? '');
  const [clientSecret, setSecret] = useState('');
  const [configId, setConfigId] = useState(account.configId ?? '');
  const meta = usesMetaApp(account.platform);
  const config = usesLoginConfig(account.platform);
  const saved = !!account.clientId && clientId.trim() === account.clientId;
  return (
    <ConfirmDialog
      open
      onOpenChange={(v) => !v && onClose()}
      requireReason={false}
      title={`${info.name} app keys`}
      description="The secret is stored encrypted and is never shown again."
      confirmLabel="Save keys"
      onConfirm={async () => {
        const secret = clientSecret.trim();
        if (clientId.trim().length < 3 || (!secret && !saved && !meta))
          throw new Error('Fill in the client ID and secret.');
        if (config && !/^\d{5,30}$/.test(configId.trim()))
          throw new Error('Fill in the configuration ID. It is a number.');
        await social.saveKeys(account.platform, {
          clientId,
          ...(secret ? { clientSecret: secret } : {}),
          ...(config ? { configId } : {}),
        });
        await onSaved();
      }}
    >
      <ol className="mb-4 list-decimal space-y-2 pl-5 text-small">
        <li>
          Open the{' '}
          <a
            href={info.consoleUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-primary underline underline-offset-4"
          >
            {info.name} developer page
          </a>{' '}
          and create an app.
        </li>
        <li>
          Add this as the redirect address (callback URL):
          <span className="mt-1 flex items-center gap-2">
            <code className="min-w-0 flex-1 rounded-md bg-mint-100/60 px-2 py-1 text-caption break-all">
              {account.callbackUrl}
            </code>
            <Button
              size="iconSm"
              variant="ghost"
              aria-label="Copy the redirect address"
              onClick={async () => {
                await navigator.clipboard.writeText(account.callbackUrl);
                toast.success('Copied');
              }}
            >
              <Copy className="size-4" aria-hidden />
            </Button>
          </span>
        </li>
        {config ? (
          <li>
            Under Facebook Login for Business, create a configuration for your Instagram account and
            copy its ID.
          </li>
        ) : null}
        <li>
          {config
            ? 'Copy the app ID, app secret and configuration ID here.'
            : meta
              ? 'Copy the app ID and app secret here.'
              : 'Copy the client ID and secret here.'}
        </li>
      </ol>
      <Field label={meta ? 'App ID' : 'Client ID'} htmlFor="sk-id">
        <Input
          id="sk-id"
          value={clientId}
          autoComplete="off"
          onChange={(e) => setClientId(e.target.value)}
        />
      </Field>
      <Field label={meta ? 'App secret' : 'Client secret'} htmlFor="sk-secret" className="mt-3">
        <Input
          id="sk-secret"
          type="password"
          value={clientSecret}
          autoComplete="new-password"
          placeholder={saved ? 'Saved. Leave empty to keep it.' : undefined}
          onChange={(e) => setSecret(e.target.value)}
        />
      </Field>
      {meta && !saved ? (
        <p className="mt-1 text-caption text-ink-muted">
          Facebook and Instagram use the same app. Leave the secret empty if you already saved it
          for the other one.
        </p>
      ) : null}
      {config ? (
        <Field label="Configuration ID" htmlFor="sk-config" className="mt-3">
          <Input
            id="sk-config"
            value={configId}
            inputMode="numeric"
            autoComplete="off"
            onChange={(e) => setConfigId(e.target.value)}
          />
        </Field>
      ) : null}
      {account.status === 'CONNECTED' ? (
        <p className="mt-3 text-caption text-ink-muted">
          Saving new keys signs this account out. You connect again afterwards.
        </p>
      ) : null}
    </ConfirmDialog>
  );
}
