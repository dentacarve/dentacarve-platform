import { AsyncLocalStorage } from 'node:async_hooks';
import { type AppLocale, resolveLocale } from '@dd/shared';

export interface RequestContext {
  requestId: string;
  method?: string;
  path?: string;
  userId?: string;
  ip?: string;
  userAgent?: string;
  /** Origin the client used (proto://host), for building absolute URLs (local storage). */
  origin?: string;
  /** Raw Accept-Language header (guests / public endpoints). */
  acceptLanguage?: string;
  /** Signed-in user's saved User.locale (set by the auth guard). */
  userLocale?: string;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

export function currentRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}

export function currentContext(): RequestContext | undefined {
  return requestContext.getStore();
}

/**
 * Language for this request: the signed-in user's saved locale, else the
 * Accept-Language header, else English. Outside a request (jobs) → 'en'.
 */
export function currentLocale(): AppLocale {
  const c = requestContext.getStore();
  return resolveLocale({ userLocale: c?.userLocale, acceptLanguage: c?.acceptLanguage });
}

/**
 * Language for admin-entered catalogue text (case types, tiers, plans, Rx
 * forms, reference lists). Admin endpoints edit the English source, so they
 * always get English (+ the raw translations); everyone else gets
 * currentLocale().
 */
export function contentLocale(): AppLocale {
  const path = requestContext.getStore()?.path ?? '';
  return path.startsWith('/v1/admin') ? 'en' : currentLocale();
}
