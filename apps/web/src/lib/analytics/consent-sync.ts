/**
 * Record the cookie choice on the account (POST /v1/me/consents, append-only:
 * kinds ANALYTICS / ADVERTISING, version CONSENT_VERSION, source "web") — DPDP /
 * GDPR proof of consent. Only while a signed-in shell is mounted
 * (<AnalyticsIdentity/> flips the flag): the session cookies are httpOnly, and
 * calling the API signed out would bounce to /login.
 *
 * A choice made on the marketing site before signing in is recorded the first
 * time a signed-in page mounts (`df_consent_synced` remembers which choice —
 * by its timestamp — was already recorded on this device).
 */
import { CONSENT_RECORD_KINDS, CONSENT_VERSION, type StoredConsent } from '@dd/shared';
import { api } from '@/lib/api/client';

const SYNCED_KEY = 'df_consent_synced';
let signedIn = false;
let inFlight: string | null = null;

export function setSignedIn(v: boolean): void {
  signedIn = v;
}

export function isSignedIn(): boolean {
  return signedIn;
}

function syncedAt(): string | null {
  try {
    return window.localStorage.getItem(SYNCED_KEY);
  } catch {
    return null;
  }
}

/** Record `c` on the account when signed in and not yet recorded from this device. */
export async function recordConsentIfNeeded(c: StoredConsent | null): Promise<boolean> {
  if (!c || !signedIn || typeof window === 'undefined') return false;
  if (syncedAt() === c.at || inFlight === c.at) return false;
  inFlight = c.at;
  try {
    await api.me.consents({
      consents: [
        { kind: CONSENT_RECORD_KINDS.analytics, version: CONSENT_VERSION, granted: c.analytics },
        { kind: CONSENT_RECORD_KINDS.marketing, version: CONSENT_VERSION, granted: c.marketing },
      ],
      source: 'web',
    });
    try {
      window.localStorage.setItem(SYNCED_KEY, c.at);
    } catch {
      /* retried next mount */
    }
    return true;
  } catch {
    return false;
  } finally {
    inFlight = null;
  }
}
