import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import {
  LogWhatsAppClient,
  MetaWhatsAppClient,
  WHATSAPP_CLIENT,
  type WhatsAppClient,
} from './whatsapp-client';

/** Phase 4: Meta WhatsApp Cloud API when configured, else log-only (env switch only). */
@Global()
@Module({
  providers: [
    {
      provide: WHATSAPP_CLIENT,
      inject: [APP_CONFIG],
      useFactory: (c: AppConfig): WhatsAppClient =>
        c.WHATSAPP_ACCESS_TOKEN && c.WHATSAPP_PHONE_NUMBER_ID
          ? new MetaWhatsAppClient(
              c.WHATSAPP_ACCESS_TOKEN,
              c.WHATSAPP_PHONE_NUMBER_ID,
              c.WHATSAPP_API_VERSION,
            )
          : new LogWhatsAppClient(),
    },
  ],
  exports: [WHATSAPP_CLIENT],
})
export class WhatsAppInfraModule {}
