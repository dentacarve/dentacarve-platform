'use client';
/**
 * Mounted inside the signed-in shells (AppShell): tells the consent sync a
 * session exists, so the cookie choice is recorded on the account
 * (POST /v1/me/consents). The session cookies are httpOnly, so the root
 * layout can't tell on its own.
 */
import { useEffect } from 'react';
import { getConsent } from '@/lib/analytics/consent-store';
import { recordConsentIfNeeded, setSignedIn } from '@/lib/analytics/consent-sync';

export function AnalyticsIdentity() {
  useEffect(() => {
    setSignedIn(true);
    void recordConsentIfNeeded(getConsent());
    return () => setSignedIn(false);
  }, []);
  return null;
}
