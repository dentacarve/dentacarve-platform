import { Module } from '@nestjs/common';
import { PrivacyController, PublicPrivacyController } from './privacy.controller';
import { PrivacyService } from './privacy.service';
import { RetentionService } from './retention.service';

/** Data-subject rights (deletion, export, consents) + retention purge. */
@Module({
  controllers: [PrivacyController, PublicPrivacyController],
  providers: [PrivacyService, RetentionService],
  exports: [PrivacyService, RetentionService],
})
export class PrivacyModule {}
