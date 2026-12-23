import { Module } from '@nestjs/common';
import {
  AdminIntegrationsController,
  IntegrationsController,
  IntegrationsPublicController,
} from './integrations.controller';
import { IntegrationsService } from './integrations.service';

/** Phase 4 (integrations-ai): scanner-cloud connections, imports → draft cases, polling + webhooks, sync logs. */
@Module({
  controllers: [IntegrationsController, IntegrationsPublicController, AdminIntegrationsController],
  providers: [IntegrationsService],
  exports: [IntegrationsService],
})
export class IntegrationsModule {}
