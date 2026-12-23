'use client';
import { Button } from '@/components/ui/button';
import { analyticsSignOut } from '@/lib/analytics';
import { bffAuth } from '@/lib/api/client';
import { useT } from '@/lib/i18n/client';

export function SignOutButton() {
  const t = useT('common').shell;
  return (
    <Button
      variant="secondary"
      onClick={async () => {
        await analyticsSignOut();
        await bffAuth
          .request('POST', '/api/auth/logout', { anonymous: true })
          .catch(() => undefined);
        // Full reload on purpose: drops all client caches after the session changes.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign('/login');
      }}
    >
      {t.signOut}
    </Button>
  );
}
