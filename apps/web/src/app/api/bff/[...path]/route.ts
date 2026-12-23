import { type NextRequest, NextResponse } from 'next/server';
import { API_URL, COOKIE } from '@/lib/config';
import { rejectCrossSite } from '@/lib/server/csrf';
import { LOCALE_COOKIE, resolveLocale } from '@/lib/i18n/config';
import { clientIp } from '@/lib/server/tokens';

/**
 * BFF proxy: the browser's @dd/api-client talks to /api/bff/v1/..., this handler
 * adds `Authorization: Bearer <access token from the httpOnly cookie>` and the
 * active org, and streams the API response back. No token ever reaches JS.
 *
 * On 401 the browser client calls /api/auth/refresh (single-flight) and retries.
 */
const FORWARD_REQ = [
  'accept',
  'content-type',
  'idempotency-key',
  'x-request-id',
  'x-org-id',
  'x-app-version',
];
const FORWARD_RES = [
  'content-type',
  'content-length',
  'content-disposition',
  'etag',
  'x-request-id',
  'retry-after',
  'cache-control',
];

function blocked(path: string): boolean {
  if (!path.startsWith('v1/')) return true;
  // Token-bearing auth routes go through /api/auth/* only.
  if (path.startsWith('v1/auth/') && path !== 'v1/auth/channels') return true;
  return false;
}

async function handle(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const forbidden = rejectCrossSite(req);
  if (forbidden) return forbidden;
  const { path: parts } = await ctx.params;
  const path = parts.map(encodeURIComponent).join('/');
  if (blocked(path))
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'Not found' } },
      { status: 404 },
    );

  const isPublicStorage = path.startsWith('v1/storage/local/'); // signed URLs, no auth needed
  const token = req.cookies.get(COOKIE.access)?.value;
  if (!token && !isPublicStorage)
    return NextResponse.json(
      { error: { code: 'TOKEN_EXPIRED', message: 'Session expired' } },
      { status: 401 },
    );

  const headers = new Headers();
  for (const h of FORWARD_REQ) {
    const v = req.headers.get(h);
    if (v) headers.set(h, v);
  }
  if (token) headers.set('authorization', `Bearer ${token}`);
  const org = req.cookies.get(COOKIE.org)?.value;
  if (org && !headers.has('x-org-id')) headers.set('x-org-id', org);
  const ip = clientIp(req.headers);
  if (ip) headers.set('x-forwarded-for', ip);
  headers.set('x-client', 'web');
  // The API answers in the language the visitor picked on the site (cookie), else the browser's.
  headers.set(
    'accept-language',
    resolveLocale({
      cookie: req.cookies.get(LOCALE_COOKIE)?.value,
      acceptLanguage: req.headers.get('accept-language'),
    }),
  );

  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  let upstream: Response;
  try {
    upstream = await fetch(`${API_URL}/${path}${req.nextUrl.search}`, {
      method: req.method,
      headers,
      body: hasBody ? await req.arrayBuffer() : undefined,
      redirect: 'manual',
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json(
      { error: { code: 'API_UNREACHABLE', message: 'The DentaCarve API is not reachable' } },
      { status: 502 },
    );
  }
  const out = new Headers();
  for (const h of FORWARD_RES) {
    const v = upstream.headers.get(h);
    if (v) out.set(h, v);
  }
  return new NextResponse(upstream.body, { status: upstream.status, headers: out });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const dynamic = 'force-dynamic';
