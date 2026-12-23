import { rejectCrossSite } from '@/lib/server/csrf';
import { NextResponse, type NextRequest } from 'next/server';
import { serverApi } from '@/lib/server/api';
import { clientIp } from '@/lib/server/tokens';
import { errorResponse } from '../../_shared';
import { requestLocale } from '@/lib/i18n/request';

export async function POST(req: NextRequest) {
  const forbidden = rejectCrossSite(req);
  if (forbidden) return forbidden;
  const body = (await req.json().catch(() => ({}))) as { challengeId?: string };
  if (!body.challengeId)
    return NextResponse.json(
      { error: { code: 'VALIDATION_FAILED', message: 'Missing challenge' } },
      { status: 400 },
    );
  try {
    return NextResponse.json(
      await serverApi({ locale: requestLocale(req), ip: clientIp(req.headers) }).auth.resendOtp(
        body.challengeId,
      ),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
