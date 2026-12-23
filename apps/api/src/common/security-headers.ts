/**
 * Security headers for a JSON API (helmet's defaults, trimmed to what an API
 * needs — no dependency). Responses are never framed, sniffed, cached by
 * shared caches or allowed to load sub-resources. Swagger UI (/docs, dev
 * only) is exempt from the strict CSP so it can render.
 */
import type { NextFunction, Request, Response } from 'express';

export function securityHeaders(opts: { hsts: boolean }) {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
    res.setHeader(
      'Permissions-Policy',
      'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    );
    if (!req.path.startsWith('/docs'))
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      );
    if (opts.hsts)
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    // Authenticated responses may carry personal data: never store in shared caches.
    if (req.headers.authorization && !res.getHeader('Cache-Control'))
      res.setHeader('Cache-Control', 'private, no-store');
    next();
  };
}
