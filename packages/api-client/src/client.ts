/**
 * Typed fetch client for the DentaCarve API. Works in React Native, browsers
 * and Node 18+ (uses global fetch; no Node-only APIs).
 *
 *  - injects `Authorization: Bearer <access token>` from `getAccessToken`
 *  - sends `x-request-id` on every request (generated if not supplied)
 *  - sends the active organisation as `x-org-id` (from `getOrganizationId`)
 *  - on 401 TOKEN_EXPIRED/UNAUTHENTICATED calls `refresh()` once (single-flight)
 *    and retries the request
 *  - parses the error envelope into ApiError
 *  - optionally validates responses with the Zod schema from @dd/shared
 */
import { ORG_ID_HEADER, REQUEST_ID_HEADER } from '@dd/shared';
import type { ZodType, ZodTypeDef } from 'zod';
import { ApiError, NetworkError } from './errors';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiClientOptions {
  /** e.g. https://api.dentacarve.com (no trailing /v1) */
  baseUrl: string;
  /** Current access token or null when signed out. */
  getAccessToken?: () => string | null | undefined | Promise<string | null | undefined>;
  /**
   * Active organisation (the org switcher). Sent as `x-org-id` on authenticated
   * requests; the server checks it against your memberships. Optional when the
   * user belongs to exactly one organisation.
   */
  getOrganizationId?: () => string | null | undefined | Promise<string | null | undefined>;
  /**
   * Refresh hook. Called once per burst of 401s; return true when new tokens
   * were stored (the request is retried), false to give up (user signed out).
   */
  /**
   * Renew the session. `false` = it has ended (sign in again). Throw when the server could not
   * be asked (offline, restarting): the request fails, but the user stays signed in.
   */
  refresh?: () => Promise<boolean>;
  /** Called after a failed refresh — app should clear session and route to login. */
  onUnauthorized?: () => void;
  fetch?: typeof fetch;
  requestIdFactory?: () => string;
  /** Extra headers on every call (app version, platform…). */
  defaultHeaders?: Record<string, string> | (() => Record<string, string>);
  timeoutMs?: number;
  /** Validate response bodies with Zod (recommended in dev; small cost). */
  validateResponses?: boolean;
}

export interface RequestOptions<T> {
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  schema?: ZodType<T, ZodTypeDef, unknown>;
  /** Skip auth header + refresh (OTP send/verify, refresh itself). */
  anonymous?: boolean;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  idempotencyKey?: string;
  /** 'arrayBuffer' for binary bodies (invoice/receipt PDFs). Default: JSON. */
  responseType?: 'json' | 'arrayBuffer';
}

export function defaultRequestId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  // RFC4122-ish fallback for old JS engines.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function buildUrl(baseUrl: string, path: string, query?: RequestOptions<unknown>['query']): string {
  const base = baseUrl.replace(/\/+$/, '');
  const qs = query
    ? Object.entries(query)
        .filter(([, v]) => v !== undefined && v !== null)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&')
    : '';
  return `${base}${path.startsWith('/') ? path : `/${path}`}${qs ? `?${qs}` : ''}`;
}

export class HttpClient {
  private refreshing: Promise<boolean> | null = null;

  constructor(private readonly opts: ApiClientOptions) {}

  async request<T = unknown>(
    method: HttpMethod,
    path: string,
    ro: RequestOptions<T> = {},
  ): Promise<T> {
    const first = await this.send(method, path, ro);
    if (first.status === 401 && !ro.anonymous && this.opts.refresh) {
      const ok = await this.refreshOnce();
      if (ok) return this.finish(await this.send(method, path, ro), ro);
      this.opts.onUnauthorized?.();
    }
    return this.finish(first, ro);
  }

  private refreshOnce(): Promise<boolean> {
    if (!this.refreshing) {
      this.refreshing = (this.opts.refresh as () => Promise<boolean>)().finally(() => {
        this.refreshing = null;
      });
    }
    return this.refreshing;
  }

  private async send<T>(
    method: HttpMethod,
    path: string,
    ro: RequestOptions<T>,
  ): Promise<Response & { requestId: string }> {
    const requestId = (this.opts.requestIdFactory ?? defaultRequestId)();
    const defaults =
      typeof this.opts.defaultHeaders === 'function'
        ? this.opts.defaultHeaders()
        : this.opts.defaultHeaders;
    const headers: Record<string, string> = {
      accept: 'application/json',
      ...defaults,
      ...ro.headers,
      [REQUEST_ID_HEADER]: requestId,
    };
    if (ro.body !== undefined) headers['content-type'] = 'application/json';
    if (ro.idempotencyKey) headers['idempotency-key'] = ro.idempotencyKey;
    if (!ro.anonymous && this.opts.getAccessToken) {
      const token = await this.opts.getAccessToken();
      if (token) headers.authorization = `Bearer ${token}`;
    }
    if (!ro.anonymous && this.opts.getOrganizationId && !(ORG_ID_HEADER in headers)) {
      const orgId = await this.opts.getOrganizationId();
      if (orgId) headers[ORG_ID_HEADER] = orgId;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.opts.timeoutMs ?? 30_000);
    const onAbort = () => controller.abort();
    ro.signal?.addEventListener('abort', onAbort);
    const doFetch = this.opts.fetch ?? fetch;
    try {
      const res = await doFetch(buildUrl(this.opts.baseUrl, path, ro.query), {
        method,
        headers,
        body: ro.body === undefined ? undefined : JSON.stringify(ro.body),
        signal: controller.signal,
      });
      return Object.assign(res, { requestId });
    } catch (e) {
      throw new NetworkError(
        e instanceof Error ? e.message : 'Network request failed',
        requestId,
        e,
      );
    } finally {
      clearTimeout(timeout);
      ro.signal?.removeEventListener('abort', onAbort);
    }
  }

  private async finish<T>(
    res: Response & { requestId: string },
    ro: RequestOptions<T>,
  ): Promise<T> {
    if (!res.ok)
      throw await ApiError.fromResponse(res, res.headers.get(REQUEST_ID_HEADER) ?? res.requestId);
    if (res.status === 204) return undefined as T;
    if (ro.responseType === 'arrayBuffer') return (await res.arrayBuffer()) as T;
    const text = await res.text();
    const data: unknown = text ? JSON.parse(text) : undefined;
    if (ro.schema && this.opts.validateResponses) return ro.schema.parse(data);
    return data as T;
  }
}
