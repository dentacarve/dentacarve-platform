/**
 * The visitor's cookie choice on this device (localStorage `df_consent`,
 * versioned by CONSENT_VERSION: a version bump makes readConsent() return null,
 * so the banner asks again). A tiny external store so React components
 * (useSyncExternalStore) and the plain-TS tracker read the same value.
 */
import {
  CONSENT_STORAGE_KEY,
  makeConsent,
  readConsent,
  type ConsentFlags,
  type StoredConsent,
} from '@dd/shared';

type Listener = () => void;
const listeners = new Set<Listener>();
/** Storage-denied browsers (Safari private mode): keep the choice for this page only. */
let memoryRaw: string | null = null;
let cache: { raw: string | null; value: StoredConsent | null } = { raw: null, value: null };
let settingsOpen = false;

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readRaw(): string | null {
  try {
    return storage()?.getItem(CONSENT_STORAGE_KEY) ?? memoryRaw;
  } catch {
    return memoryRaw;
  }
}

function emit() {
  for (const l of [...listeners]) l();
}

/** Current stored choice (null = never asked, corrupt or older CONSENT_VERSION). Referentially stable. */
export function getConsent(): StoredConsent | null {
  const raw = readRaw();
  if (raw !== cache.raw) cache = { raw, value: readConsent(raw) };
  return cache.value;
}

/** Flags for the event queue / wire body (null until the visitor chose). */
export function consentFlags(): ConsentFlags | null {
  const c = getConsent();
  return c ? { analytics: c.analytics, marketing: c.marketing } : null;
}

/** Save a choice (banner / settings). Necessary cookies are always on and not stored. */
export function saveConsent(choice: { analytics: boolean; marketing: boolean }): StoredConsent {
  const c = makeConsent(choice);
  const raw = JSON.stringify(c);
  memoryRaw = raw;
  try {
    storage()?.setItem(CONSENT_STORAGE_KEY, raw);
  } catch {
    /* memory only */
  }
  settingsOpen = false;
  emit();
  return c;
}

export function subscribeConsent(l: Listener): () => void {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === CONSENT_STORAGE_KEY || e.key === null) l();
  };
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
  };
}

// ── "Cookie settings" re-open ──

/** Re-open the consent dialog (footer "Cookie settings" link, account page…). */
export function openConsentSettings(): void {
  settingsOpen = true;
  emit();
}

export function closeConsentSettings(): void {
  if (!settingsOpen) return;
  settingsOpen = false;
  emit();
}

export function isConsentSettingsOpen(): boolean {
  return settingsOpen;
}

/** Test helper: forget in-memory state. */
export function resetConsentStoreForTests(): void {
  memoryRaw = null;
  cache = { raw: null, value: null };
  settingsOpen = false;
  listeners.clear();
}
