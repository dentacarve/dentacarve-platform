import { Module } from '@nestjs/common';
import { RateLimiterService } from '../identity/rate-limiter.service';
import { WhatsAppDevController, WhatsAppWebhookController } from './whatsapp.controller';
import { WhatsAppIntakeService } from './whatsapp-intake.service';

/** Phase 4: WhatsApp inbound intake (webhook -> job -> DRAFT case) + dev simulator. Outbound lives in NotificationsService. */
@Module({
  controllers: [WhatsAppWebhookController, WhatsAppDevController],
  providers: [WhatsAppIntakeService, RateLimiterService],
  exports: [WhatsAppIntakeService],
})
export class WhatsAppModule {}
