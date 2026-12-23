import { type ErrorEnvelope, ErrorEnvelopeSchema } from '@dd/shared';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | undefined;
  readonly details: unknown;
  readonly retryAfter: number | undefined;

  constructor(status: number, envelope: ErrorEnvelope['error'], fallbackRequestId?: string) {
    super(envelope.message);
    this.name = 'ApiError';
    this.status = status;
    this.code = envelope.code;
    this.requestId = envelope.requestId ?? fallbackRequestId;
    this.details = envelope.details;
    this.retryAfter = envelope.retryAfter;
  }

  static async fromResponse(res: Response, requestId?: string): Promise<ApiError> {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = undefined;
    }
    const parsed = ErrorEnvelopeSchema.safeParse(body);
    if (parsed.success) return new ApiError(res.status, parsed.data.error, requestId);
    return new ApiError(
      res.status,
      {
        code: res.status >= 500 ? 'INTERNAL' : 'BAD_REQUEST',
        message: res.statusText || `HTTP ${res.status}`,
      },
      requestId,
    );
  }
}

/** Network failure / timeout (no HTTP response). */
export class NetworkError extends Error {
  constructor(
    message: string,
    readonly requestId: string,
    override readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'NetworkError';
  }
}

export function isApiError(e: unknown, code?: string): e is ApiError {
  return e instanceof ApiError && (code === undefined || e.code === code);
}

/**
 * True when the server itself said the session is over. False for no connection, a server
 * error or a rate limit: those say nothing about the session, so nobody may be signed out.
 */
export function isSessionEnded(e: unknown): boolean {
  return (
    e instanceof ApiError && e.status >= 400 && e.status < 500 && ![408, 429].includes(e.status)
  );
}
