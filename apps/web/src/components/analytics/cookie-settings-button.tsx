'use client';
/**
 * "Cookie settings" trigger for footers / account pages: re-opens the consent
 * panel. Renders a plain button styled like a link so it fits any footer;
 * pass className to match the surrounding links.
 */
import type { ReactNode } from 'react';
import { openConsentSettings } from '@/lib/analytics/consent-store';
import { cn } from '@/lib/cn';

export function CookieSettingsButton({
  className,
  children = 'Cookie settings',
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={openConsentSettings}
      className={cn('cursor-pointer underline-offset-2 hover:underline', className)}
      data-testid="cookie-settings"
    >
      {children}
    </button>
  );
}

export { openConsentSettings };
