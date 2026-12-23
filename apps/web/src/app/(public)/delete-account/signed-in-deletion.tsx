'use client';
import { DeleteAccount } from '@/app/(customer)/app/account/account';
import { analyticsSignOut } from '@/lib/analytics';
import { bffAuth } from '@/lib/api/client';
import { fmt, useT } from '@/lib/i18n/client';

/** Signed-in half of /delete-account: the Account-settings deletion card, returning here when done. */
export function SignedInDeletion({ myId, name }: { myId: string; name: string | null }) {
  const t = useT('site').deleteAccount;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-small text-ink-muted">
        {name ? fmt(t.signedInAs, { name }) : t.signedIn}{' '}
        <button
          type="button"
          className="font-semibold text-link hover:text-link-hover"
          onClick={async () => {
            await analyticsSignOut();
            await bffAuth
              .request('POST', '/api/auth/logout', { anonymous: true, body: { allDevices: false } })
              .catch(() => undefined);
            // Full reload on purpose: drops all client caches after the session changes.
            window.location.reload();
          }}
        >
          {t.notYou}
        </button>
      </p>
      <DeleteAccount myId={myId} afterDeleteHref="/delete-account?done=1" />
    </div>
  );
}
