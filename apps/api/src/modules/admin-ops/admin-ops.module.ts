import { Module } from '@nestjs/common';
import {
  AdminCatalogController,
  AdminOpsController,
  AdminPeopleController,
} from './admin-ops.controller';
import { CatalogAdminService } from './catalog-admin.service';
import { OpsAdminService } from './ops-admin.service';
import { PeopleAdminService } from './people-admin.service';

/** Admin: catalogue, pricing, workflows, users/orgs/roles, monitoring, dashboard. */
@Module({
  controllers: [AdminCatalogController, AdminPeopleController, AdminOpsController],
  providers: [CatalogAdminService, PeopleAdminService, OpsAdminService],
})
export class AdminOpsModule {}
