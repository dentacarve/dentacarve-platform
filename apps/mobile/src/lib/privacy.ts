import type { DataExportDto } from '@dd/shared';
import { api } from './api';
import { mmkv } from './storage';
import { consentPayload, type DeletionStatus, normalizeDeletion } from './privacyLogic';
import { CONSENT_VERSIONS } from '../config/legal';

export * from './privacyLogic';

/**
 * Account deletion, data export and consent capture (App Store 5.1.1(v),
 * Google Play account-deletion policy, DPDP Act consent), through the
 * @dd/api-client data-rights methods:
 *   me.deletionStatus / requestDeletion / cancelDeletion   /v1/me/deletion-request
 *   me.exportData / exportStatus / latestExport            /v1/me/export (async ZIP)
 *   me.consents / getConsents                              /v1/me/consents
 */

export async function getDeletionStatus(): Promise<DeletionStatus> {
  return normalizeDeletion(await api().me.deletionStatus());
}

export async function requestDeletion(reason?: string): Promise<DeletionStatus> {
  return normalizeDeletion(await api().me.requestDeletion(reason ? { reason } : {}));
}

export async function cancelDeletion(): Promise<DeletionStatus> {
  return normalizeDeletion(await api().me.cancelDeletion());
}

export async function latestExport(): Promise<DataExportDto | null> {
  return (await api().me.latestExport()).export;
}

/**
 * Start an export and wait briefly for it (small accounts finish in seconds).
 * Returns the last state seen; the Account row keeps polling latestExport
 * while it is still QUEUED.
 */
export async function startExport(waitMs = 15_000): Promise<DataExportDto> {
  let e = await api().me.exportData();
  const until = Date.now() + waitMs;
  while (e.status === 'QUEUED' && Date.now() < until) {
    await new Promise<void>((r) => setTimeout(r, 1_500));
    e = await api().me.exportStatus(e.id);
  }
  return e;
}

// ---- consents --------------------------------------------------------------

const PENDING_CONSENT_KEY = 'privacy.pendingConsent';

/**
 * Record sign-up consent with the policy versions the server requires (local
 * CONSENT_VERSIONS as fallback). If the call fails (offline) the choice is kept
 * in MMKV and retried by flushPendingConsent() on the next signed-in launch —
 * onboarding is never blocked by it.
 */
export async function recordSignupConsent(marketing: boolean): Promise<boolean> {
  mmkv.set(PENDING_CONSENT_KEY, JSON.stringify({ marketing }));
  return flushPendingConsent();
}

export async function flushPendingConsent(): Promise<boolean> {
  const raw = mmkv.getString(PENDING_CONSENT_KEY);
  if (!raw) return true;
  try {
    const { marketing } = JSON.parse(raw) as { marketing: boolean };
    let versions: { terms: string; privacy: string } = CONSENT_VERSIONS;
    try {
      versions = (await api().me.getConsents()).required;
    } catch {
      /* use the bundled versions */
    }
    await api().me.consents(consentPayload(!!marketing, versions, 'signup'));
    mmkv.delete(PENDING_CONSENT_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Account → marketing toggle. */
export async function setMarketingConsent(granted: boolean): Promise<void> {
  await api().me.consents({ consents: [{ kind: 'MARKETING', granted }], source: 'settings' });
}
