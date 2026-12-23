import { rejectCrossSite } from '@/lib/server/csrf';
import { OtpSendRequestSchema } from '@dd/shared';
import { NextResponse, type NextRequest } from 'next/server';
import { serverApi } from '@/lib/server/api';
import { clientIp } from '@/lib/server/tokens';
import { errorResponse } from '../../_shared';
import { requestLocale } from '@/lib/i18n/request';

export async function POST(req: NextRequest) {
  const forbidden = rejectCrossSite(req);
  if (forbidden) return forbidden;
  const parsed = OtpSendRequestSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success)
    return NextResponse.json(
      { error: { code: 'VALIDATION_FAILED', message: 'Enter a phone number or email' } },
      { status: 400 },
    );
  try {
    // devCode is only ever present when the API runs in development with the dev OTP channel.
    const res = await serverApi({
      locale: requestLocale(req),
      ip: clientIp(req.headers),
    }).auth.sendOtp(parsed.data);
    return NextResponse.json(res);
  } catch (e) {
    return errorResponse(e);
  }
}
