/**
 * Minimal OAuth2 authorization-code (+ PKCE S256) client used by the scanner and
 * AI-design connectors. Pattern from the earlier app lib/phonepe.ts: refresh a
 * little before expiry (60 s safety margin) and share one in-flight refresh per
 * token so concurrent syncs don't burn the refresh token twice.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { ConnectorCredentials } from './connector';
import { ReauthRequiredError } from './connector';

export interface OAuth2Config {
  clientId: string;
  clientSecret?: string;
  authUrl?: string;
  tokenUrl: string;
  scopes: string[];
  /** Extra authorize params (audience, prompt…). */
  extraAuthParams?: Record<string, string>;
  timeoutMs?: number;
}

export const REFRESH_MARGIN_MS = 60_000;

export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}

export function buildAuthorizeUrl(
  cfg: OAuth2Config,
  state: string,
  redirectUri: string,
  codeChallenge: string,
): string {
  if (!cfg.authUrl) throw new Error('authUrl not configured');
  const u = new URL(cfg.authUrl);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('client_id', cfg.clientId);
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('scope', cfg.scopes.join(' '));
  u.searchParams.set('state', state);
  u.searchParams.set('code_challenge', codeChallenge);
  u.searchParams.set('code_challenge_method', 'S256');
  for (const [k, v] of Object.entries(cfg.extraAuthParams ?? {})) u.searchParams.set(k, v);
  return u.toString();
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
}

async function tokenCall(
  cfg: OAuth2Config,
  params: Record<string, string>,
  fetchImpl: typeof fetch,
): Promise<TokenResponse> {
  const body = new URLSearchParams({ client_id: cfg.clientId, ...params });
  if (cfg.clientSecret) body.set('client_secret', cfg.clientSecret);
  let res: Response;
  try {
    res = await fetchImpl(cfg.tokenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body,
      signal: AbortSignal.timeout(cfg.timeoutMs ?? 10_000),
    });
  } catch (e) {
    throw new Error(`token endpoint unreachable: ${(e as Error).name}`);
  }
  const text = await res.text();
  if (res.status === 400 || res.status === 401) {
    // invalid_grant = refresh token revoked/expired → the user must reconnect.
    throw new ReauthRequiredError(`token endpoint refused (${res.status})`);
  }
  if (!res.ok) throw new Error(`token endpoint error ${res.status}`);
  let json: TokenResponse;
  try {
    json = JSON.parse(text) as TokenResponse;
  } catch {
    throw new Error('token endpoint returned invalid JSON');
  }
  if (!json.access_token) throw new Error('token endpoint returned no access_token');
  return json;
}

function toCredentials(t: TokenResponse, prev?: ConnectorCredentials): ConnectorCredentials {
  return {
    ...prev,
    accessToken: t.access_token,
    refreshToken: t.refresh_token ?? prev?.refreshToken,
    expiresAt: t.expires_in ? Date.now() + t.expires_in * 1000 : undefined,
  };
}

export async function exchangeCode(
  cfg: OAuth2Config,
  code: string,
  redirectUri: string,
  codeVerifier: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ConnectorCredentials> {
  const t = await tokenCall(
    cfg,
    {
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    },
    fetchImpl,
  );
  return toCredentials(t);
}

const inflight = new Map<string, Promise<ConnectorCredentials>>();

/** Returns fresh credentials (refreshing when within the margin); unchanged when still valid. */
export async function ensureFreshToken(
  cfg: OAuth2Config,
  creds: ConnectorCredentials,
  fetchImpl: typeof fetch = fetch,
  now = Date.now(),
): Promise<ConnectorCredentials> {
  if (creds.accessToken && (!creds.expiresAt || creds.expiresAt - REFRESH_MARGIN_MS > now))
    return creds;
  if (!creds.refreshToken)
    throw new ReauthRequiredError('access token expired and no refresh token');
  const key = createHash('sha256').update(creds.refreshToken).digest('hex');
  let p = inflight.get(key);
  if (!p) {
    p = tokenCall(
      cfg,
      { grant_type: 'refresh_token', refresh_token: creds.refreshToken },
      fetchImpl,
    )
      .then((t) => toCredentials(t, creds))
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

/** Client-credentials grant (iTero/Align lab connector style, server-to-server). */
export async function clientCredentials(
  cfg: OAuth2Config,
  fetchImpl: typeof fetch = fetch,
): Promise<ConnectorCredentials> {
  const t = await tokenCall(
    cfg,
    { grant_type: 'client_credentials', scope: cfg.scopes.join(' ') },
    fetchImpl,
  );
  return toCredentials(t);
}
