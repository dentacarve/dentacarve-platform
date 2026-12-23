import * as Updates from 'expo-updates';

/**
 * Sticky per-install OTA rollout bucket (0–99), sent to the self-hosted
 * updates server as `Expo-Extra-Params: rollout-bucket` for staged % rollouts.
 * Copied from the earlier app src/lib/ota.ts. No-op in dev (updates disabled).
 */
export async function ensureOtaRolloutBucket(): Promise<void> {
  try {
    if (!Updates.isEnabled) return;
    const params = await Updates.getExtraParamsAsync();
    if (params['rollout-bucket'] == null) {
      await Updates.setExtraParamAsync('rollout-bucket', String(Math.floor(Math.random() * 100)));
    }
  } catch {
    // expo-updates not available (e.g. dev) — ignore.
  }
}
