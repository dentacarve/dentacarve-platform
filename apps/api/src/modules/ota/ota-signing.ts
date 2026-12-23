/**
 * Expo Updates hashing + RSA code signing. Ported from the earlier app lib/ota/signing.ts
 * (itself from Expo's custom-expo-updates-server) so the bytes match what the
 * embedded client verifies:
 *   hash = base64url(SHA-256(bytes))  integrity
 *   key  = hex(MD5(bytes))            asset identifier
 * Changed: the key comes from EXPO_OTA_PRIVATE_KEY (PEM, "\n"-escaped OK) or
 * EXPO_OTA_PRIVATE_KEY_PATH (file, dev key from `pnpm --filter @dd/api ota:keygen`),
 * and the key id is configurable (EXPO_OTA_KEY_ID, default "main").
 */
import crypto, { type BinaryLike } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';

export function toBase64URL(base64: string): string {
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function assetHash(data: BinaryLike): string {
  return toBase64URL(crypto.createHash('sha256').update(data).digest('base64'));
}

export function assetKey(data: BinaryLike): string {
  return crypto.createHash('md5').update(data).digest('hex');
}

export const OTA_ALG = 'rsa-v1_5-sha256';

export interface OtaSigner {
  configured: boolean;
  keyId: string;
  sign(body: string): string;
  header(body: string): string;
}

export function loadPrivateKey(env: {
  EXPO_OTA_PRIVATE_KEY?: string;
  EXPO_OTA_PRIVATE_KEY_PATH?: string;
}): string | null {
  const raw = env.EXPO_OTA_PRIVATE_KEY;
  if (raw) return raw.includes('\\n') ? raw.replace(/\\n/g, '\n') : raw;
  const p = env.EXPO_OTA_PRIVATE_KEY_PATH;
  if (p) {
    const abs = isAbsolute(p) ? p : resolve(process.cwd(), p);
    if (existsSync(abs)) return readFileSync(abs, 'utf8');
  }
  return null;
}

export function createSigner(pem: string | null, keyId = 'main'): OtaSigner {
  const sign = (body: string): string => {
    if (!pem) throw new Error('OTA code signing key is not configured');
    const s = crypto.createSign('RSA-SHA256');
    s.update(body, 'utf8');
    s.end();
    return s.sign(pem, 'base64');
  };
  return {
    configured: Boolean(pem),
    keyId,
    sign,
    // base64 only contains [A-Za-z0-9+/=] so quoting is safe without a full SFV serializer.
    header: (body) => `sig="${sign(body)}", keyid="${keyId}", alg="${OTA_ALG}"`,
  };
}

/** Deterministic include/exclude for staged rollout. Buckets are 0-99. */
export function isInRollout(bucket: number, rolloutPercent: number): boolean {
  if (rolloutPercent >= 100) return true;
  if (rolloutPercent <= 0) return false;
  return bucket < rolloutPercent;
}

/**
 * Which PUBLISHED release a device in `bucket` gets: the newest whose canary
 * includes it; otherwise the newest fully rolled-out one (a device outside a
 * new canary keeps receiving the previous 100% release). Paused (0%) releases
 * serve nobody. `candidates` may be in any order.
 */
export function pickActiveRelease<R extends { sequence: number; rolloutPercent: number }>(
  candidates: R[],
  bucket: number,
): R | null {
  const sorted = [...candidates].sort((a, b) => b.sequence - a.sequence);
  return (
    sorted.find((r) => isInRollout(bucket, r.rolloutPercent)) ??
    sorted.find((r) => r.rolloutPercent >= 100) ??
    null
  );
}

/** Sticky per-install rollout bucket from the expo-extra-params SFV dictionary. */
export function parseRolloutBucket(extraParams: string | null | undefined): number | null {
  if (!extraParams) return null;
  const m = /rollout-bucket\s*=\s*"?(\d{1,3})"?/i.exec(extraParams);
  if (!m) return null;
  const n = Number.parseInt(m[1]!, 10);
  return Number.isFinite(n) ? Math.min(99, Math.max(0, n)) : null;
}

/** Stable fallback bucket for installs that didn't send one. */
export function deterministicBucket(seed: string): number {
  return (
    Number.parseInt(crypto.createHash('sha256').update(seed).digest('hex').slice(0, 8), 16) % 100
  );
}

export interface MultipartPart {
  name: 'manifest' | 'directive' | 'extensions';
  body: string;
  sign: boolean;
}

/** multipart/mixed body; each signed part carries an expo-signature header over its exact bytes. */
export function buildMultipart(
  parts: MultipartPart[],
  signer: OtaSigner,
): { body: string; contentType: string } {
  const boundary = `expo-${crypto.randomBytes(12).toString('hex')}`;
  let body = '';
  for (const p of parts) {
    body += `--${boundary}\r\n`;
    body += 'Content-Type: application/json; charset=utf-8\r\n';
    body += `Content-Disposition: form-data; name="${p.name}"\r\n`;
    if (p.sign && signer.configured) body += `expo-signature: ${signer.header(p.body)}\r\n`;
    body += `\r\n${p.body}\r\n`;
  }
  body += `--${boundary}--\r\n`;
  return { body, contentType: `multipart/mixed; boundary=${boundary}` };
}
