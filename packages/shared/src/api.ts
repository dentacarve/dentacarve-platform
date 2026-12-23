/** API envelope + pagination types shared by the API, gateway and clients. */
import { z } from 'zod';

/** Stable machine-readable error codes. Add, never rename. */
export const ERROR_CODES = [
  'BAD_REQUEST',
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'TOKEN_EXPIRED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'LOCKED',
  'OTP_INVALID',
  'OTP_EXPIRED',
  'IDENTIFIER_TAKEN',
  'MODULE_DISABLED',
  'PAYMENT_REQUIRED',
  'PRECONDITION_FAILED',
  'UNPROCESSABLE',
  'SERVICE_UNAVAILABLE',
  'INTERNAL',
] as const;
export const ErrorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ErrorEnvelopeSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string().optional(),
    details: z.unknown().optional(),
    /** Seconds until retry is allowed (rate limits, lockouts). */
    retryAfter: z.number().int().optional(),
    /**
     * Stable message id (e.g. "upload.tooLarge") + its params, when the API knows
     * one. `message` is already in the caller's language; clients may use the
     * key to render their own copy.
     */
    messageKey: z.string().optional(),
    params: z.record(z.string()).optional(),
  }),
});
export type ErrorEnvelope = z.infer<typeof ErrorEnvelopeSchema>;

export const REQUEST_ID_HEADER = 'x-request-id';

export const PaginationQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export function paginated<T extends z.ZodTypeAny>(item: T) {
  return z.object({
    items: z.array(item),
    nextCursor: z.string().nullable(),
    total: z.number().int().optional(),
  });
}
export type Paginated<T> = { items: T[]; nextCursor: string | null; total?: number };

export const IdParamSchema = z.object({ id: z.string().min(1) });
