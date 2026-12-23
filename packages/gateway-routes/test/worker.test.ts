import { describe, expect, it, vi, afterEach } from 'vitest';
import { findRoute, matchPath, toKrakend } from '../src';
import { handle } from '../src/worker';

afterEach(() => vi.unstubAllGlobals());

describe('routes', () => {
  it('matches wildcards and picks the first match', () => {
    expect(matchPath('/v1/*', '/v1/cases/1')).toBe(true);
    expect(matchPath('/v1/*', '/v2/cases')).toBe(false);
    expect(findRoute('POST', '/v1/auth/otp/send')?.path).toBe('/v1/auth/otp/*');
    expect(findRoute('GET', '/v1/cases')?.path).toBe('/v1/*');
    expect(findRoute('GET', '/admin')).toBeUndefined();
  });
  it('translates to KrakenD', () => {
    const k = toKrakend('http://origin') as { endpoints: unknown[] };
    expect(k.endpoints.length).toBeGreaterThan(5);
  });
});

describe('worker', () => {
  it('proxies to ORIGIN_URL with a request id', async () => {
    const fetchMock = vi.fn(
      async (_url: string, _init: RequestInit) => new Response('{"ok":true}', { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const res = await handle(new Request('https://api.example.com/v1/cases?limit=5'), {
      ORIGIN_URL: 'https://origin.example.com',
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBeTruthy();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://origin.example.com/v1/cases?limit=5');
    expect((init.headers as Headers).get('x-request-id')).toBe(res.headers.get('x-request-id'));
  });

  it('keeps a valid incoming request id and 404s unknown paths', async () => {
    const res = await handle(
      new Request('https://api.example.com/nope', { headers: { 'x-request-id': 'abcdef123456' } }),
      { ORIGIN_URL: 'https://o' },
    );
    expect(res.status).toBe(404);
    expect(res.headers.get('x-request-id')).toBe('abcdef123456');
  });

  it('enforces the rate limit hook', async () => {
    const res = await handle(
      new Request('https://api.example.com/v1/auth/otp/send', { method: 'POST' }),
      {
        ORIGIN_URL: 'https://o',
        RATE_LIMITER: { limit: async () => ({ success: false }) },
      },
    );
    expect(res.status).toBe(429);
  });
});
