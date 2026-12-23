/**
 * Global exception filter -> `{ error: { code, message, requestId, details? } }`.
 * 5xx errors are reported to the in-house monitoring sink (ErrorEvent rows).
 * Internal error details are never leaked to clients.
 */
import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { type ErrorEnvelope } from '@dd/shared';
import type { Request, Response } from 'express';
import { ZodError } from 'zod';
import { ErrorSink } from '../modules/monitoring/error-sink.service';
import { AppError, statusToCode } from './app-error';
import { logger } from './logger';
import { localizeErrorMessage } from './i18n/localize-error';
import { currentLocale, currentRequestId } from './request-context';

interface Mapped {
  status: number;
  body: ErrorEnvelope['error'];
}

export function mapException(exception: unknown, requestId?: string): Mapped {
  if (exception instanceof AppError) {
    return {
      status: exception.status,
      body: {
        code: exception.code,
        message: exception.message,
        requestId,
        details: exception.details,
        retryAfter: exception.retryAfter,
      },
    };
  }
  if (exception instanceof ZodError) {
    return {
      status: 400,
      body: {
        code: 'VALIDATION_FAILED',
        message: 'Request validation failed',
        requestId,
        details: exception.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message,
          code: i.code,
        })),
      },
    };
  }
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const res = exception.getResponse();
    const message =
      typeof res === 'string'
        ? res
        : Array.isArray((res as { message?: unknown }).message)
          ? (res as { message: string[] }).message.join('; ')
          : ((res as { message?: string }).message ?? exception.message);
    return {
      status,
      body: {
        code: statusToCode(status),
        message: status >= 500 ? 'Internal server error' : message,
        requestId,
      },
    };
  }
  if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    if (exception.code === 'P2002')
      return {
        status: 409,
        body: { code: 'CONFLICT', message: 'Resource already exists', requestId },
      };
    if (exception.code === 'P2025')
      return { status: 404, body: { code: 'NOT_FOUND', message: 'Not found', requestId } };
  }
  if (exception instanceof Prisma.PrismaClientInitializationError) {
    return {
      status: 503,
      body: { code: 'SERVICE_UNAVAILABLE', message: 'Database unavailable', requestId },
    };
  }
  return { status: 500, body: { code: 'INTERNAL', message: 'Internal server error', requestId } };
}

@Catch()
export class ErrorEnvelopeFilter implements ExceptionFilter {
  constructor(private readonly sink: ErrorSink) {}

  async catch(exception: unknown, host: ArgumentsHost): Promise<void> {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { requestId?: string }>();
    const res = ctx.getResponse<Response>();
    const requestId = req.requestId ?? currentRequestId();
    const { status, body: raw } = mapException(exception, requestId);
    // Message in the caller's language (+ stable messageKey/params for clients).
    const body = { ...raw, ...localizeErrorMessage(raw.code, raw.message, currentLocale()) };

    if (status >= 500) {
      const err = exception instanceof Error ? exception : new Error(String(exception));
      logger().event(
        'error',
        err.message,
        { stack: err.stack, requestId, path: req.path },
        'exception',
      );
      this.sink.record({
        source: 'API',
        level: 'error',
        error: err,
        code: body.code,
        requestId,
        route: req.route?.path ?? req.path,
        method: req.method,
        statusCode: status,
      });
      // Serverless functions freeze after the response: flush first (the earlier app server-log lesson).
      await this.sink.flushIfServerless();
    }

    if (body.retryAfter) res.setHeader('retry-after', String(body.retryAfter));
    if (!res.headersSent) res.status(status).json({ error: body } satisfies ErrorEnvelope);
  }
}
