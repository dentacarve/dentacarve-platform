import * as Application from 'expo-application';
import * as Updates from 'expo-updates';
import { env } from '../config/env';

/**
 * Version numbers (the earlier app src/lib/appVersion.ts):
 *  - nativeBuildNumber(): CFBundleVersion / versionCode — OTA-immune, the only
 *    reliable "which store binary is installed" signal for the version gate.
 *  - otaBuildNumber(): manifest extra.otaBuildNumber of the running bundle.
 */
export function nativeBuildNumber(): number {
  return Number(Application.nativeBuildVersion ?? 0);
}

export function marketingVersion(): string {
  return Application.nativeApplicationVersion ?? '?';
}

/** OTA channel: the expo-updates channel when enabled, else derived from the branch. */
export function otaChannel(): string {
  try {
    if (Updates.isEnabled && Updates.channel) return Updates.channel;
  } catch {
    /* expo-updates unavailable */
  }
  return env.gitBranch === 'main' ? 'production' : 'development';
}

export function otaBuildNumber(): number {
  try {
    const m = Updates.manifest as { extra?: { otaBuildNumber?: number } } | null;
    return Number(m?.extra?.otaBuildNumber ?? 0);
  } catch {
    return 0;
  }
}

export function runtimeVersion(): string {
  try {
    return String(Updates.runtimeVersion ?? '');
  } catch {
    return '';
  }
}

/** "0.1.0 · build 1 · OTA 0 · development" for the Account screen. */
export function versionLabel(): string {
  return `${marketingVersion()} · build ${nativeBuildNumber()} · OTA ${otaBuildNumber()} · ${otaChannel()}`;
}

/** Compact string for the x-app-version header / push device registry (≤32 chars). */
export function appVersionHeader(): string {
  return `${marketingVersion()}(${nativeBuildNumber()})`.slice(0, 32);
}
