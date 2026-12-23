/**
 * Small crypto helpers on node:crypto (no extra deps): HS256 JWTs for access
 * tokens, opaque random tokens (refresh), HMAC signing for local-storage URLs
 * and OTP hashing. All comparisons are timing-safe.
 */
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export function b64url(buf: Buffer | string): string {
  return Buffer.from(buf).toString('base64url');
}

export function sha256Hex(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

export function hmacHex(secret: string, data: string): string {
  return createHmac('sha256', secret).update(data).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** Uniform numeric code (crypto RNG, leading zeros allowed). */
export function numericCode(length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) out += String(randomInt(0, 10));
  return out;
}

export interface JwtPayload {
  sub: string;
  sid: string;
  typ: 'access';
  iat: number;
  exp: number;
  [k: string]: unknown;
}

export function signJwt(
  payload: Omit<JwtPayload, 'iat' | 'exp'>,
  secret: string,
  ttlSeconds: number,
  kid?: string,
): {
  token: string;
  expiresAt: Date;
} {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + ttlSeconds;
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT', ...(kid ? { kid } : {}) }));
  const body = b64url(JSON.stringify({ ...payload, iat, exp }));
  const sig = createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return { token: `${header}.${body}.${sig}`, expiresAt: new Date(exp * 1000) };
}

export type JwtVerifyResult =
  | { ok: true; payload: JwtPayload }
  | { ok: false; reason: 'MALFORMED' | 'BAD_SIGNATURE' | 'EXPIRED' };

/**
 * Verify an access JWT. `keys` is one secret or a kid→secret keyring (current
 * key first). Key rotation: tokens carry `kid`; a token without kid (issued
 * before rotation support) is checked against the current key only; an
 * unknown kid fails.
 */
export function verifyJwt(
  token: string,
  keys: string | Map<string, string>,
  now = Date.now(),
): JwtVerifyResult {
  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, reason: 'MALFORMED' };
  const [h, b, s] = parts as [string, string, string];
  let header: { alg?: string; kid?: unknown };
  try {
    header = JSON.parse(Buffer.from(h, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: unknown;
    };
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }
  // Pin the algorithm: never accept "none" or anything we did not issue.
  if (header.alg !== 'HS256') return { ok: false, reason: 'MALFORMED' };
  let secret: string | undefined;
  if (typeof keys === 'string') secret = keys;
  else if (header.kid === undefined) secret = keys.values().next().value;
  else if (typeof header.kid === 'string') secret = keys.get(header.kid);
  if (!secret) return { ok: false, reason: 'BAD_SIGNATURE' };
  const expected = createHmac('sha256', secret).update(`${h}.${b}`).digest('base64url');
  if (!safeEqual(expected, s)) return { ok: false, reason: 'BAD_SIGNATURE' };
  let payload: JwtPayload;
  try {
    payload = JSON.parse(Buffer.from(b, 'base64url').toString('utf8')) as JwtPayload;
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= now)
    return { ok: false, reason: 'EXPIRED' };
  if (
    payload.typ !== 'access' ||
    typeof payload.sub !== 'string' ||
    typeof payload.sid !== 'string'
  )
    return { ok: false, reason: 'MALFORMED' };
  return { ok: true, payload };
}

/** Signed, expiring token for local-storage URLs: base64url(json).hmac */
export function signUrlToken(
  data: Record<string, unknown>,
  secret: string,
  ttlSeconds: number,
): string {
  const body = b64url(JSON.stringify({ ...data, exp: Math.floor(Date.now() / 1000) + ttlSeconds }));
  return `${body}.${hmacHex(secret, body)}`;
}

export function verifyUrlToken<T extends Record<string, unknown>>(
  token: string,
  secret: string,
): (T & { exp: number }) | null {
  const i = token.lastIndexOf('.');
  if (i <= 0) return null;
  const body = token.slice(0, i);
  const sig = token.slice(i + 1);
  if (!safeEqual(hmacHex(secret, body), sig)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T & { exp: number };
    if (typeof data.exp !== 'number' || data.exp * 1000 < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}
