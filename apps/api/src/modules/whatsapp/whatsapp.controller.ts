import { timingSafeEqual } from 'node:crypto';
import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Inject,
  Post,
  Query,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { toE164 } from '@dd/shared';
import type { Request } from 'express';
import { z } from 'zod';
import { AppError } from '../../common/app-error';
import { ApiAuth, type AuthContext, CurrentAuth, Public } from '../../common/auth.decorators';
import { RateLimit } from '../../common/throttle';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PRISMA, type Db } from '../../db/prisma.module';
import {
  LogWhatsAppClient,
  verifyWhatsAppSignature,
  WHATSAPP_CLIENT,
  type WhatsAppClient,
} from '../../infra/whatsapp/whatsapp-client';
import { AccessService } from '../orgs/access.service';
import { type WaWebhookBody, WhatsAppIntakeService } from './whatsapp-intake.service';

function sameSecret(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Meta WhatsApp Cloud API webhook (Phase 4): verify handshake + signed inbound messages. */
@ApiTags('whatsapp')
@Controller('webhooks/whatsapp')
export class WhatsAppWebhookController {
  constructor(
    private readonly intake: WhatsAppIntakeService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** GET ?hub.mode=subscribe&hub.verify_token=…&hub.challenge=… -> echo the challenge. */
  @Public()
  @RateLimit({ limit: 30, windowSeconds: 60 })
  @Get()
  @Header('content-type', 'text/plain')
  @ApiExcludeEndpoint()
  verify(@Query() q: Record<string, string | undefined>): string {
    if (
      q['hub.mode'] !== 'subscribe' ||
      !sameSecret(q['hub.verify_token'], this.config.WHATSAPP_VERIFY_TOKEN)
    )
      throw new AppError('FORBIDDEN', 'Verification failed');
    return String(q['hub.challenge'] ?? '');
  }

  /** X-Hub-Signature-256 over the raw body; always 200 once verified (dedupe by message id). */
  @Public()
  @RateLimit({ limit: 600, windowSeconds: 60 })
  @Post()
  @HttpCode(200)
  @ApiExcludeEndpoint()
  async receive(
    @Req() req: RawBodyRequest<Request>,
    @Headers() headers: Record<string, string | undefined>,
  ): Promise<{ ok: true; queued: number; duplicates: number }> {
    if (!this.config.WHATSAPP_APP_SECRET) throw new AppError('NOT_FOUND', 'Not found');
    if (!req.rawBody) throw new AppError('BAD_REQUEST', 'Missing body');
    if (
      !verifyWhatsAppSignature(
        req.rawBody,
        headers['x-hub-signature-256'],
        this.config.WHATSAPP_APP_SECRET,
      )
    )
      throw new AppError('UNAUTHENTICATED', 'Invalid signature');
    let body: WaWebhookBody;
    try {
      body = JSON.parse(req.rawBody.toString('utf8')) as WaWebhookBody;
    } catch {
      throw new AppError('BAD_REQUEST', 'Invalid JSON');
    }
    // Delivery/read receipts (value.statuses) carry no messages and are acknowledged.
    return { ok: true, ...(await this.intake.enqueueWebhook(body)) };
  }
}

const SimulateSchema = z
  .object({
    from: z.string().min(6).max(20).optional(),
    text: z.string().max(4000).optional(),
    fileName: z.string().max(200).optional(),
    mimeType: z.string().max(100).optional(),
    /** File bytes, base64 (the API's 1 MB JSON limit applies: ~700 KB files). */
    contentBase64: z.string().max(1_000_000).optional(),
  })
  .refine((b) => b.text || b.contentBase64, 'Send text and/or a file');

/**
 * DEV ONLY (404 in production or with a real WhatsApp number): push a fake
 * inbound message through intake inline, as if the caller's phone sent it.
 * Staff may simulate any number (e.g. an unknown one).
 */
@ApiTags('whatsapp')
@ApiAuth()
@Controller('dev/whatsapp')
export class WhatsAppDevController {
  constructor(
    private readonly intake: WhatsAppIntakeService,
    @Inject(WHATSAPP_CLIENT) private readonly wa: WhatsAppClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly access: AccessService,
  ) {}

  @Post('simulate')
  @HttpCode(200)
  @RateLimit({ limit: 60, windowSeconds: 60 })
  @ApiOperation({ summary: 'DEV ONLY: simulate an inbound WhatsApp message (log-only WhatsApp)' })
  async simulate(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(SimulateSchema)) body: z.output<typeof SimulateSchema>,
  ) {
    if (this.config.isProduction || !(this.wa instanceof LogWhatsAppClient))
      throw new AppError('NOT_FOUND', 'Not found');
    const own = await this.prisma.userIdentifier.findFirst({
      where: { userId: auth.userId, type: 'PHONE', verifiedAt: { not: null } },
      select: { value: true },
    });
    let from = own?.value ?? null;
    if (body.from) {
      let wanted: string;
      try {
        wanted = toE164(body.from);
      } catch {
        throw new AppError('VALIDATION_FAILED', 'Enter the number in international format', [
          { path: 'from', message: 'Invalid phone number' },
        ]);
      }
      if (wanted !== from && (await this.access.platformPermissions(auth.userId)).size === 0)
        throw new AppError('FORBIDDEN', 'You can only simulate messages from your own number');
      from = wanted;
    }
    if (!from) throw new AppError('UNPROCESSABLE', 'Add and verify a mobile number first');
    const id = `wamid.SIM.${Date.now()}.${Math.random().toString(36).slice(2, 10)}`;
    let message: Parameters<WhatsAppIntakeService['handleInline']>[0];
    if (body.contentBase64) {
      const mediaId = `sim_media_${id}`;
      this.wa.stashMedia(mediaId, {
        bytes: Buffer.from(body.contentBase64, 'base64'),
        mimeType: body.mimeType ?? 'application/octet-stream',
      });
      message = {
        id,
        from: from.replace(/^\+/, ''),
        type: 'document',
        document: {
          id: mediaId,
          filename: body.fileName ?? 'scan.stl',
          mime_type: body.mimeType ?? 'application/octet-stream',
          caption: body.text,
        },
      };
    } else {
      message = { id, from: from.replace(/^\+/, ''), type: 'text', text: { body: body.text! } };
    }
    return this.intake.handleInline(message);
  }
}
