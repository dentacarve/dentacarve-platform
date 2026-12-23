'use client';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { errorMessage } from '@/components/ui/states';
import { analyticsSignOut } from '@/lib/analytics';
import { api, bffAuth } from '@/lib/api/client';
import { useConsents } from '@/lib/customer/api';
import { fmt } from '@/lib/i18n/format';
import { SITE } from '@/lib/site';
import { useAccountT } from './use-account-t';

/**
 * Terms / privacy acceptance (GET /v1/me/consents → needsAcceptance). Shown on
 * first use and again whenever a policy version changes; the portal stays
 * behind it until the user accepts or signs out.
 */
export function ConsentGate() {
  const qc = useQueryClient();
  const consents = useConsents();
  const tAll = useAccountT();
  const t = tAll.consent;
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = consents.data;
  if (!c?.needsAcceptance) return null;
  const accepted = (kind: 'TERMS' | 'PRIVACY') =>
    c.current.find((x) => x.kind === kind && x.granted)?.version ?? null;
  const updated = !!(accepted('TERMS') || accepted('PRIVACY'));
  return (
    <Dialog
      open
      onOpenChange={() => undefined}
      title={updated ? t.updatedTitle : t.firstTitle}
      description={fmt(updated ? t.updatedBody : t.firstBody, { brand: SITE.name })}
      footer={
        <>
          <Button
            variant="ghost"
            onClick={async () => {
              await analyticsSignOut();
              await bffAuth
                .request('POST', '/api/auth/logout', { anonymous: true })
                .catch(() => undefined);
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload drops client caches after the session changes
              window.location.assign('/login');
            }}
          >
            {tAll.common.signOut}
          </Button>
          <Button
            loading={busy}
            disabled={!checked}
            data-testid="accept-terms"
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                const r = await api.me.consents({
                  consents: [
                    { kind: 'TERMS', version: c.required.terms, granted: true },
                    { kind: 'PRIVACY', version: c.required.privacy, granted: true },
                  ],
                  source: 'web',
                });
                qc.setQueryData(['me', 'consents'], r);
              } catch (e) {
                setError(errorMessage(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {t.accept}
          </Button>
        </>
      }
    >
      <label className="flex items-start gap-3 text-small text-ink">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-forest-700"
          checked={checked}
          onChange={(e) => setChecked(e.target.checked)}
        />
        <span>
          {t.iAccept.split(/(\{\w+\})/).map((part, i) =>
            part === '{terms}' ? (
              <a key={i} href="/terms" target="_blank" rel="noopener">
                {t.terms}
              </a>
            ) : part === '{privacy}' ? (
              <a key={i} href="/privacy" target="_blank" rel="noopener">
                {t.privacy}
              </a>
            ) : (
              fmt(part, {
                termsVersion: c.required.terms,
                privacyVersion: c.required.privacy,
              })
            ),
          )}
        </span>
      </label>
      {error ? (
        <p role="alert" className="mt-3 rounded-md bg-danger-bg px-3 py-2 text-small text-danger">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
