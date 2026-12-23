import { Global, Module } from '@nestjs/common';
import { CronService } from './cron.service';
import { InternalController } from './internal.controller';

@Global()
@Module({
  controllers: [InternalController],
  providers: [CronService],
  exports: [CronService],
})
export class InternalModule {}
