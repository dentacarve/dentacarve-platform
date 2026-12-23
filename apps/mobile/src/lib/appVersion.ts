import { Platform } from 'react-native';
import type { VersionCheckResult } from '@dd/shared';
import { api } from './api';
import { devSettings } from './devSettings';
import {
  marketingVersion,
  nativeBuildNumber,
  otaBuildNumber,
  otaChannel,
  runtimeVersion,
} from './appInfo';

export type { VersionCheckResult };
export type VersionGate = 'ok' | 'soft' | 'force';

/**
 * In-app version gate (the earlier app src/lib/appVersion.ts + App.tsx).
 * GET /v1/app/version-check via @dd/api-client (`app.versionCheck`, public).
 * Any error (network, bad JSON, old API) → null and the app renders normally:
 * a flaky network must never lock users out. Demo mode never gates.
 */
export async function checkAppVersion(): Promise<VersionCheckResult | null> {
  if (devSettings.isMock()) return null;
  try {
    const res = await api().app.versionCheck({
      platform: Platform.OS === 'android' ? 'android' : 'ios',
      channel: otaChannel(),
      build: nativeBuildNumber(),
      nativeVersion: marketingVersion(),
      runtimeVersion: runtimeVersion() || undefined,
      ota: otaBuildNumber(),
    });
    return res && res.native ? res : null;
  } catch {
    return null;
  }
}

/** ok | soft | force from a result (older APIs sent only native.forced / updateAvailable). */
export function gateOf(r: VersionCheckResult | null): VersionGate {
  if (!r) return 'ok';
  if (r.status === 'force' || r.native.forced) return 'force';
  if (r.status === 'soft' || r.native.updateAvailable) return 'soft';
  return 'ok';
}
