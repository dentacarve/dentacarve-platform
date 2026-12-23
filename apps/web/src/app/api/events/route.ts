import { type NextRequest, NextResponse } from 'next/server';
import { API_URL, COOKIE } from '@/lib/config';
import { rejectCrossSite } from '@/lib/server/csrf';
import { clientIp } from '@/lib/server/tokens';

/**
 * Same-origin ingest proxy for the web tracker (fetch keepalive + sendBeacon):
 * POST /api/events → API POST /v1/events. the earlier app pattern (app/api/events/route.ts
 * fed by lib/analytics-session.ts), here a thin proxy because the API owns
 * validation, consent, bot and PII filtering.
 *
 * - CSRF: same-origin only (sendBeacon from our pages sends Sec-Fetch-Site / Origin).
 * - Forwards the browser's User-Agent (the API drops bots by UA) and client IP.
 * - A session, when present, attaches the user (access cookie → Bearer, org cookie
 *   → x-org-id). Never 401s: a stale token degrades to anonymous.
 * - Body capped at 64 KB (50 events max per batch anyway).
 */
const MAX_EVENTS_BODY = 64 * 1024;

const json = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status });

export async function POST(req: NextRequest) {
  const forbidden = rejectCrossSite(req);
  if (forbidden) return forbidden;
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > MAX_EVENTS_BODY) return json(413, 'PAYLOAD_TOO_LARGE', 'Batch too large');
  const body = await req.arrayBuffer().catch(() => null);
  if (!body || body.byteLength === 0) return json(400, 'VALIDATION_FAILED', 'Empty batch');
  if (body.byteLength > MAX_EVENTS_BODY) return json(413, 'PAYLOAD_TOO_LARGE', 'Batch too large');

  const base = new Headers({ 'content-type': 'application/json', 'x-client': 'web' });
  const ua = req.headers.get('user-agent');
  if (ua) base.set('user-agent', ua);
  const lang = req.headers.get('accept-language');
  if (lang) base.set('accept-language', lang);
  const ip = clientIp(req.headers);
  if (ip) base.set('x-forwarded-for', ip);
  const token = req.cookies.get(COOKIE.access)?.value;
  const org = req.cookies.get(COOKIE.org)?.value;

  const send = (withAuth: boolean) => {
    const headers = new Headers(base);
    if (withAuth && token) {
      headers.set('authorization', `Bearer ${token}`);
      if (org) headers.set('x-org-id', org);
    }
    return fetch(`${API_URL}/v1/events`, {
      method: 'POST',
      headers,
      body,
      redirect: 'manual',
      cache: 'no-store',
    });
  };

  let upstream: Response;
  try {
    upstream = await send(true);
    // Belt and braces: an expired token must never cost the batch.
    if (upstream.status === 401 && token) upstream = await send(false);
  } catch {
    // 502 → the tracker keeps the batch and retries later.
    return json(502, 'API_UNREACHABLE', 'Analytics is not reachable');
  }
  const out = new Headers({ 'cache-control': 'no-store' });
  const ct = upstream.headers.get('content-type');
  if (ct) out.set('content-type', ct);
  const retry = upstream.headers.get('retry-after');
  if (retry) out.set('retry-after', retry);
  return new NextResponse(upstream.body, { status: upstream.status, headers: out });
}
