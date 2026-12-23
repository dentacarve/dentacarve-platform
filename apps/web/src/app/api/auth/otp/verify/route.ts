import { rejectCrossSite } from '@/lib/server/csrf';
import { OtpVerifyRequestSchema } from '@dd/shared';
import { NextResponse, type NextRequest } from 'next/server';
import { activeMembership, DELETE_ACCOUNT_PATH, homeFor, safeNext } from '@/lib/roles';
import { serverApi } from '@/lib/server/api';
import { clientIp, writeOrgCookie, writeTokenCookies } from '@/lib/server/tokens';
import { errorResponse } from '../../_shared';
import { requestLocale } from '@/lib/i18n/request';

/**
 * Verifies the OTP with the API (the ONLY way to get a session) and stores the
 * token pair in httpOnly cookies. The browser never sees either token.
 */
export async function POST(req: NextRequest) {
  const forbidden = rejectCrossSite(req);
  if (forbidden) return forbidden;
  const raw = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = OtpVerifyRequestSchema.safeParse({
    challengeId: raw.challengeId,
    code: raw.code,
    device: { platform: 'web', name: req.headers.get('user-agent')?.slice(0, 120) ?? 'Web' },
    // Event layer: analytics ids for sign-up attribution (sent by the browser only with consent).
    analytics: raw.analytics ?? undefined,
  });
  if (!parsed.success)
    return NextResponse.json(
      { error: { code: 'VALIDATION_FAILED', message: 'Enter the 6-digit code' } },
      { status: 400 },
    );
  try {
    const ip = clientIp(req.headers);
    const pair = await serverApi({ locale: requestLocale(req), ip }).auth.verifyOtp(parsed.data);
    const me = await serverApi({ token: pair.accessToken, ip }).me.get();
    const m = activeMembership(me);
    const home = homeFor(m?.permissions ?? []);
    const next = safeNext(typeof raw.next === 'string' ? raw.next : null);
    // The public /delete-account page signs in inline and must come back to itself, whoever signs in.
    // New customers (no organisation yet) set up their practice first — same as the app.
    // Otherwise only honour `next` inside the area the user's role lands in.
    const redirect =
      next === DELETE_ACCOUNT_PATH
        ? next
        : !m
          ? '/onboarding'
          : next && next.startsWith(home)
            ? next
            : home;
    const res = NextResponse.json({ redirect, name: me.name, isNewUser: pair.isNewUser });
    writeTokenCookies(res.cookies, pair);
    if (m) writeOrgCookie(res.cookies, m.organizationId);
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
