/**
 * Global request middleware: request id (accept a valid incoming
 * x-request-id from the gateway, else mint one), async request context,
 * gateway-secret check, and one structured access-log line per request.
 */
import { randomUUID } from 'node:crypto';
import { REQUEST_ID_HEADER } from '@dd/shared';
import type { NextFunction, Request, Response } from 'express';
import { recordLatency } from './latency';
import { type JsonLogger } from './logger';
import { requestContext } from './request-context';

const VALID_ID = /^[\w-]{8,128}$/;

export function requestIdMiddleware(log: JsonLogger, opts: { gatewaySecret?: string } = {}) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const incoming = req.header(REQUEST_ID_HEADER);
    const requestId = incoming && VALID_ID.test(incoming) ? incoming : randomUUID();
    res.setHeader(REQUEST_ID_HEADER, requestId);
    (req as Request & { requestId: string }).requestId = requestId;

    if (
      opts.gatewaySecret &&
      !req.path.startsWith('/v1/health') &&
      req.header('x-gateway-secret') !== opts.gatewaySecret
    ) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Requests must come through the API gateway',
          requestId,
        },
      });
      return;
    }

    const started = process.hrtime.bigint();
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
      const routePath = (req as Request & { route?: { path?: string } }).route?.path;
      recordLatency(
        req.method,
        routePath ? `${req.baseUrl}${routePath}` : '(unmatched)',
        res.statusCode,
        durationMs,
      );
      log.event(
        res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
        'request',
        {
          requestId,
          method: req.method,
          path: req.originalUrl.split('?')[0],
          status: res.statusCode,
          durationMs: Math.round(durationMs * 10) / 10,
          platform: req.header('x-client-platform') ?? undefined,
          appVersion: req.header('x-app-version') ?? undefined,
        },
        'http',
      );
    });

    // Behind a proxy/tunnel (Cloudflare, ngrok) the client-facing host arrives in
    // X-Forwarded-Host; signed storage URLs must use what the client can reach.
    const fwdHost = req.get('x-forwarded-host')?.split(',')[0]?.trim();
    const fwdProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
    const host = fwdHost || req.get('host');
    const proto = fwdHost && fwdProto ? fwdProto : req.protocol;
    requestContext.run(
      {
        requestId,
        method: req.method,
        path: req.path,
        ip: req.ip,
        userAgent: req.get('user-agent')?.slice(0, 256),
        acceptLanguage: req.get('accept-language')?.slice(0, 200),
        origin: host ? `${proto}://${host}` : undefined,
      },
      () => next(),
    );
  };
}
