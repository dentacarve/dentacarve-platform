import { Global, Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { ModulesService } from './modules.service';
import { SettingsService } from './settings.service';

/** Typed settings (registry + Setting rows), module registry, audit log, template overrides. Settings/Modules are global. */
@Global()
@Module({
  controllers: [AdminController],
  providers: [SettingsService, ModulesService, AdminService],
  exports: [SettingsService, ModulesService, AdminService],
})
export class ConfigCentreModule {}
