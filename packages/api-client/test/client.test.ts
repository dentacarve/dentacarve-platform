import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient, isSessionEnded, NetworkError } from '../src';

function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

describe('api-client', () => {
  it('injects bearer token and request id, builds query', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      json(200, { items: [], nextCursor: null }),
    );
    const api = createApiClient({
      baseUrl: 'https://api.test/',
      getAccessToken: () => 'tok',
      fetch: fetchMock as never,
      requestIdFactory: () => 'rid-1',
    });
    await api.cases.list({ status: 'DRAFT', limit: 10 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.test/v1/cases?status=DRAFT&limit=10');
    const h = init!.headers as Record<string, string>;
    expect(h.authorization).toBe('Bearer tok');
    expect(h['x-request-id']).toBe('rid-1');
  });

  it('sends the active organisation as x-org-id on authenticated calls only', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) =>
      json(200, { items: [], nextCursor: null }),
    );
    const api = createApiClient({
      baseUrl: 'https://api.test',
      getAccessToken: () => 'tok',
      getOrganizationId: () => 'org_1',
      fetch: fetchMock as never,
    });
    await api.cases.list();
    expect((fetchMock.mock.calls[0]![1]!.headers as Record<string, string>)['x-org-id']).toBe(
      'org_1',
    );
    fetchMock.mockImplementationOnce(async () =>
      json(200, { status: 'ok', version: '1', uptimeSeconds: 1, checks: {} }),
    );
    await api.health().catch(() => undefined);
    expect(
      (fetchMock.mock.calls[1]![1]!.headers as Record<string, string>)['x-org-id'],
    ).toBeUndefined();
  });

  it('does not send auth on anonymous OTP calls', async () => {
    const fetchMock = vi.fn(async () =>
      json(200, {
        challengeId: 'c',
        channel: 'EMAIL',
        destination: 'a',
        expiresAt: new Date().toISOString(),
        resendAfterSeconds: 30,
      }),
    );
    const api = createApiClient({
      baseUrl: 'https://api.test',
      getAccessToken: () => 'tok',
      fetch: fetchMock as never,
      validateResponses: true,
    });
    const r = await api.auth.sendOtp({ type: 'EMAIL', identifier: 'a@b.com', purpose: 'LOGIN' });
    expect(r.channel).toBe('EMAIL');
    const init = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>).authorization).toBeUndefined();
  });

  it('parses the error envelope', async () => {
    const fetchMock = vi.fn(async () =>
      json(429, {
        error: { code: 'RATE_LIMITED', message: 'Too many', requestId: 'r9', retryAfter: 60 },
      }),
    );
    const api = createApiClient({ baseUrl: 'https://api.test', fetch: fetchMock as never });
    const err = await api.me.get().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('RATE_LIMITED');
    expect((err as ApiError).retryAfter).toBe(60);
    expect((err as ApiError).requestId).toBe('r9');
  });

  it('refreshes once on 401 (single flight) and retries', async () => {
    let token = 'old';
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const auth = (init!.headers as Record<string, string>).authorization;
      return auth === 'Bearer new'
        ? json(200, { ok: true })
        : json(401, { error: { code: 'TOKEN_EXPIRED', message: 'expired' } });
    });
    const refresh = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 5));
      token = 'new';
      return true;
    });
    const api = createApiClient({
      baseUrl: 'https://api.test',
      getAccessToken: () => token,
      refresh,
      fetch: fetchMock as never,
    });
    const [a, b] = await Promise.all([
      api.http.request('GET', '/v1/me'),
      api.http.request('GET', '/v1/orgs'),
    ]);
    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('stays signed in when the refresh could not reach the server', async () => {
    const onUnauthorized = vi.fn();
    const offline = new NetworkError('offline', 'r1');
    const api = createApiClient({
      baseUrl: 'https://api.test',
      getAccessToken: () => 'x',
      refresh: async () => {
        throw offline;
      },
      onUnauthorized,
      fetch: (async () => json(401, { error: { code: 'TOKEN_EXPIRED', message: 'no' } })) as never,
    });
    await expect(api.me.get()).rejects.toBe(offline);
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(isSessionEnded(offline)).toBe(false);
    expect(isSessionEnded(new ApiError(503, { code: 'INTERNAL', message: '' }))).toBe(false);
    expect(isSessionEnded(new ApiError(401, { code: 'UNAUTHENTICATED', message: '' }))).toBe(true);
  });

  it('calls onUnauthorized when refresh fails', async () => {
    const onUnauthorized = vi.fn();
    const api = createApiClient({
      baseUrl: 'https://api.test',
      getAccessToken: () => 'x',
      refresh: async () => false,
      onUnauthorized,
      fetch: (async () =>
        json(401, { error: { code: 'UNAUTHENTICATED', message: 'no' } })) as never,
    });
    await expect(api.me.get()).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('wraps network failures', async () => {
    const api = createApiClient({
      baseUrl: 'https://api.test',
      fetch: (async () => {
        throw new TypeError('offline');
      }) as never,
    });
    await expect(api.health()).rejects.toBeInstanceOf(NetworkError);
  });
});
