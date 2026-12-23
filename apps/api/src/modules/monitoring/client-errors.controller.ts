/**
 * Client error ingestion (mobile / web) into the in-house monitoring. Public
 * so crashes on the sign-in screen are reported too; bounded per request and
 * per IP so it can't be used to flood the table. Never echoes anything back.
 */
import { RateLimit } from '../../common/throttle';
import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Public } from '../../common/auth.decorators';
import { ApiZodBody } from '../../common/openapi';
import { currentContext } from '../../common/request-context';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { ErrorSink } from './error-sink.service';

const ClientErrorsSchema = z.object({
  events: z
    .array(
      z.object({
        message: z.string().max(500),
        stack: z.string().max(4000).optional(),
        fatal: z.boolean().default(false),
        at: z.string().max(40).optional(),
        platform: z.string().max(16).optional(),
        appVersion: z.string().max(64).optional(),
        context: z.record(z.unknown()).optional(),
      }),
    )
    .max(20),
});

const PER_IP_PER_HOUR = 120;
const hits = new Map<string, { n: number; reset: number }>();

@ApiTags('monitoring')
@Controller('client-errors')
export class ClientErrorsController {
  constructor(private readonly sink: ErrorSink) {}

  @Public()
  @RateLimit({ limit: 30, windowSeconds: 60 })
  @Post()
  @HttpCode(204)
  @ApiOperation({ summary: 'Report client (mobile/web) errors — batched, max 20 per call' })
  @ApiZodBody(ClientErrorsSchema)
  ingest(@Body(new ZodPipe(ClientErrorsSchema)) body: z.infer<typeof ClientErrorsSchema>): void {
    const ctx = currentContext();
    const ip = ctx?.ip ?? 'unknown';
    const now = Date.now();
    const h = hits.get(ip);
    const slot = h && h.reset > now ? h : { n: 0, reset: now + 3_600_000 };
    if (hits.size > 10_000) hits.clear();
    for (const e of body.events) {
      if (slot.n >= PER_IP_PER_HOUR) break;
      slot.n += 1;
      this.sink.record({
        source: e.platform === 'web' ? 'WEB' : 'MOBILE',
        level: e.fatal ? 'fatal' : 'error',
        message: e.message,
        error: Object.assign(new Error(e.message), { stack: e.stack }),
        platform: e.platform,
        release: e.appVersion,
        userId: ctx?.userId ?? undefined,
        requestId: ctx?.requestId,
        context: e.context,
      });
    }
    hits.set(ip, slot);
  }
}
