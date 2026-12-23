import { Module } from '@nestjs/common';
import { OtaAdminController, OtaPublicController } from './ota.controller';
import { OtaService } from './ota.service';

/** expo-updates server (code-signed manifests, sticky canary, rollback) + native version gate. */
@Module({
  controllers: [OtaPublicController, OtaAdminController],
  providers: [OtaService],
})
export class OtaModule {}
