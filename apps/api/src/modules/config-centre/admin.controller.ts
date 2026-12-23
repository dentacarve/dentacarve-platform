import { Body, Controller, Delete, Get, HttpCode, Param, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuditLogDtoSchema,
  AuditLogQuerySchema,
  type AuditLogQuery,
  ModuleDtoSchema,
  NotificationTemplateDtoSchema,
  paginated,
  PutNotificationTemplateRequestSchema,
  type PutNotificationTemplateRequest,
  PutSettingRequestSchema,
  type PutSettingRequest,
  ResetSettingRequestSchema,
  type ResetSettingRequest,
  ScopeTypeSchema,
  SettingDtoSchema,
  SettingsQuerySchema,
  type SettingsQuery,
  ToggleModuleRequestSchema,
  type ToggleModuleRequest,
} from '@dd/shared';
import { z } from 'zod';
import {
  type AccessContext,
  ApiAuth,
  type AuthContext,
  CurrentAccess,
  CurrentAuth,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodQuery, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { AdminService } from './admin.service';

const DeleteQuery = z.object({
  scopeType: ScopeTypeSchema.default('GLOBAL'),
  scopeId: z.string().default('*'),
});

@ApiTags('admin')
@ApiAuth()
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('settings')
  @RequirePermission(['config.view', 'config.edit'], 'platform')
  @ApiOperation({
    summary: 'All settings: default, overrides per scope, effective value, JSON schema',
  })
  @ApiZodQuery(SettingsQuerySchema)
  @ApiZodResponse(z.array(SettingDtoSchema))
  settings(@Query(new ZodPipe(SettingsQuerySchema)) q: SettingsQuery) {
    return this.admin.listSettings(q);
  }

  @Get('settings/:key')
  @ApiOperation({ summary: 'One setting: effective value, scopes and schema' })
  @RequirePermission(['config.view', 'config.edit'], 'platform')
  @ApiZodQuery(SettingsQuerySchema)
  @ApiZodResponse(SettingDtoSchema)
  setting(@Param('key') key: string, @Query(new ZodPipe(SettingsQuerySchema)) q: SettingsQuery) {
    return this.admin.getSetting(key, q);
  }

  @Put('settings/:key')
  @RequirePermission(['config.edit', 'config.security.edit'], 'platform')
  @ApiOperation({
    summary:
      'Set a value at a scope (validated against the registry schema; sensitive keys need config.security.edit)',
  })
  @ApiZodBody(PutSettingRequestSchema)
  @ApiZodResponse(SettingDtoSchema)
  put(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('key') key: string,
    @Body(new ZodPipe(PutSettingRequestSchema)) body: PutSettingRequest,
  ) {
    return this.admin.putSetting(auth.userId, access.permissions, key, body);
  }

  @Delete('settings/:key')
  @HttpCode(204)
  @RequirePermission(['config.edit', 'config.security.edit'], 'platform')
  @ApiOperation({ summary: 'Remove an override (falls back to the next scope / code default)' })
  @ApiZodQuery(DeleteQuery)
  @ApiZodBody(ResetSettingRequestSchema)
  async reset(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('key') key: string,
    @Query(new ZodPipe(DeleteQuery)) q: z.infer<typeof DeleteQuery>,
    @Body(new ZodPipe(ResetSettingRequestSchema)) body: ResetSettingRequest,
  ): Promise<void> {
    await this.admin.deleteSetting(
      auth.userId,
      access.permissions,
      key,
      q.scopeType,
      q.scopeId,
      body.reason,
    );
  }

  @Get('modules')
  @ApiOperation({ summary: 'Feature modules and their on/off state' })
  @RequirePermission(['config.view', 'module.toggle'], 'platform')
  @ApiZodResponse(z.array(ModuleDtoSchema))
  modules() {
    return this.admin.listModules();
  }

  @Put('modules/:code')
  @RequirePermission('module.toggle', 'platform')
  @ApiOperation({
    summary: 'Switch a module on/off (core modules stay on; dependencies respected)',
  })
  @ApiZodBody(ToggleModuleRequestSchema)
  @ApiZodResponse(ModuleDtoSchema)
  toggle(
    @CurrentAuth() auth: AuthContext,
    @Param('code') code: string,
    @Body(new ZodPipe(ToggleModuleRequestSchema)) body: ToggleModuleRequest,
  ) {
    return this.admin.toggleModule(auth.userId, code, body.enabled, body.reason);
  }

  @Get('audit-logs')
  @RequirePermission('audit.view', 'platform')
  @ApiOperation({ summary: 'Audit log (append-only), newest first, filterable' })
  @ApiZodQuery(AuditLogQuerySchema)
  @ApiZodResponse(paginated(AuditLogDtoSchema))
  auditLogs(@Query(new ZodPipe(AuditLogQuerySchema)) q: AuditLogQuery) {
    return this.admin.auditLogs(q);
  }

  @Get('notification-templates')
  @ApiOperation({ summary: 'Notification templates (code default + overrides)' })
  @RequirePermission(['notification.template.edit', 'config.view'], 'platform')
  @ApiZodResponse(z.array(NotificationTemplateDtoSchema))
  templates() {
    return this.admin.templates();
  }

  @Put('notification-templates/:eventCode')
  @RequirePermission('notification.template.edit', 'platform')
  @ApiOperation({
    summary: 'Override a template ({var} placeholders) or switch a channel off (active=false)',
  })
  @ApiZodBody(PutNotificationTemplateRequestSchema)
  @ApiZodResponse(NotificationTemplateDtoSchema)
  putTemplate(
    @CurrentAuth() auth: AuthContext,
    @Param('eventCode') eventCode: string,
    @Body(new ZodPipe(PutNotificationTemplateRequestSchema)) body: PutNotificationTemplateRequest,
  ) {
    return this.admin.putTemplate(auth.userId, eventCode, body);
  }
}
