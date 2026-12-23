import { Module } from '@nestjs/common';
import { InternalModule } from '../internal/internal.module';
import { SocialAdminController, SocialPublicController } from './social.controller';
import { SocialService } from './social.service';

/** Our own social media accounts, run from the admin (web and app). */
@Module({
  imports: [InternalModule],
  controllers: [SocialAdminController, SocialPublicController],
  providers: [SocialService],
})
export class SocialModule {}
