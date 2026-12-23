import { isApiError, NetworkError } from '@dd/api-client';
import { NextResponse } from 'next/server';

/** Map an api-client error to the same envelope the API uses, so the UI handles one shape. */
export function errorResponse(e: unknown) {
  if (isApiError(e))
    return NextResponse.json(
      {
        error: {
          code: e.code,
          message: e.message,
          requestId: e.requestId,
          details: e.details,
          retryAfter: e.retryAfter,
        },
      },
      { status: e.status },
    );
  const network = e instanceof NetworkError;
  return NextResponse.json(
    {
      error: {
        code: network ? 'API_UNREACHABLE' : 'INTERNAL',
        message: network
          ? 'The DentaCarve API is not reachable. Is it running?'
          : 'Something went wrong',
      },
    },
    { status: network ? 502 : 500 },
  );
}
