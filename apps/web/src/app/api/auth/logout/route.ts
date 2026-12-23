import { rejectCrossSite } from '@/lib/server/csrf';
import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE } from '@/lib/config';
import { serverApi } from '@/lib/server/api';
import { clearAuthCookies, clientIp } from '@/lib/server/tokens';

export async function POST(req: NextRequest) {
  const forbidden = rejectCrossSite(req);
  if (forbidden) return forbidden;
  const token = req.cookies.get(COOKIE.access)?.value;
  const body = (await req.json().catch(() => ({}))) as { allDevices?: unknown };
  const allDevices = body.allDevices === true;
  if (token) {
    // Best effort: the cookies are cleared regardless.
    await serverApi({ token, ip: clientIp(req.headers) })
      .auth.logout({ allDevices })
      .catch(() => undefined);
  }
  const res = NextResponse.json({ ok: true });
  clearAuthCookies(res.cookies);
  return res;
}
