import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/events/route';
import { API_URL, COOKIE } from '@/lib/config';

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/131 Safari/537.36';
const batch = JSON.stringify({
  anonymousId: 'anon_12345678',
  platform: 'web',
  consent: { analytics: true, marketing: false },
  events: [{ id: 'evt_12345678', name: 'page_view', occurredAt: new Date().toISOString() }],
});

function req(opts: { body?: string; headers?: Record<string, string>; cookies?: string } = {}) {
  return new NextRequest('http://localhost:3000/api/events', {
    method: 'POST',
    body: opts.body ?? batch,
    headers: {
      'content-type': 'application/json',
      'sec-fetch-site': 'same-origin',
      'user-agent': UA,
      'x-forwarded-for': '203.0.113.7, 10.0.0.1',
      ...(opts.cookies ? { cookie: opts.cookies } : {}),
      ...opts.headers,
    },
  });
}

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify({ sessionId: 's1', accepted: 1, rejected: 0 }), {
        status: 202,
        headers: { 'content-type': 'application/json' },
      }),
  );
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const sentHeaders = (i = 0) => (fetchMock.mock.calls[i]![1] as RequestInit).headers as Headers;

describe('POST /api/events', () => {
  it('forwards an anonymous batch with UA and client IP, never 401', async () => {
    const res = await POST(req());
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ sessionId: 's1', accepted: 1, rejected: 0 });
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe(`${API_URL}/v1/events`);
    expect(init.method).toBe('POST');
    expect(new TextDecoder().decode(init.body as ArrayBuffer)).toBe(batch);
    const h = sentHeaders();
    expect(h.get('user-agent')).toBe(UA);
    expect(h.get('x-forwarded-for')).toBe('203.0.113.7');
    expect(h.get('authorization')).toBeNull();
  });

  it('attaches the session (access cookie → bearer, org cookie → x-org-id)', async () => {
    await POST(req({ cookies: `${COOKIE.access}=tok123; ${COOKIE.org}=org_1` }));
    const h = sentHeaders();
    expect(h.get('authorization')).toBe('Bearer tok123');
    expect(h.get('x-org-id')).toBe('org_1');
  });

  it('retries anonymously when the API rejects a stale token', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 401 }));
    const res = await POST(req({ cookies: `${COOKIE.access}=stale` }));
    expect(res.status).toBe(202);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sentHeaders(1).get('authorization')).toBeNull();
  });

  it('blocks cross-site posts', async () => {
    const res = await POST(req({ headers: { 'sec-fetch-site': 'cross-site' } }));
    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('caps the body size', async () => {
    const res = await POST(req({ body: 'x'.repeat(70 * 1024) }));
    expect(res.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('502 (retryable) when the API is down', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    const res = await POST(req());
    expect(res.status).toBe(502);
  });
});
