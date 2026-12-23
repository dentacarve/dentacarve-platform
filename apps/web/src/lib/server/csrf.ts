import { NextResponse, type NextRequest } from 'next/server';

/**
 * CSRF guard for state-changing BFF / auth requests (security review S-1).
 * Browsers send Sec-Fetch-Site on every request; older ones still send Origin
 * on non-GET requests. A request carrying neither is refused — only browsers
 * call these routes.
 */
export function isSameOrigin(req: NextRequest): boolean {
  const site = req.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const origin = req.headers.get('origin');
  if (!origin) return false;
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  try {
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** 403 for cross-site non-GET requests, else null. */
export function rejectCrossSite(req: NextRequest): NextResponse | null {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return null;
  if (isSameOrigin(req)) return null;
  return NextResponse.json(
    { error: { code: 'FORBIDDEN', message: 'Cross-site request blocked' } },
    { status: 403 },
  );
}
