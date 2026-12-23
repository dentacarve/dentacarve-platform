import { Body, Controller, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AlertEvaluationSchema,
  AlertEventDtoSchema,
  AlertRuleDtoSchema,
  type UpdateAlertRuleRequest,
  UpdateAlertRuleRequestSchema,
} from '@dd/shared';
import {
  ApiAuth,
  type AuthContext,
  CurrentAuth,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { AlertsService } from './alerts.service';

@ApiTags('admin')
@ApiAuth()
@Controller('admin')
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  @Get('alert-rules')
  @RequirePermission(['monitoring.view', 'monitoring.manage'], 'platform')
  @ApiOperation({ summary: 'Alert rules (thresholds, channels, cooldown, last value)' })
  @ApiZodResponse(AlertRuleDtoSchema.array())
  rules() {
    return this.alerts.listRules();
  }

  @Put('alert-rules/:code')
  @RequirePermission('monitoring.manage', 'platform')
  @ApiOperation({ summary: 'Edit an alert rule (audited)' })
  @ApiZodBody(UpdateAlertRuleRequestSchema)
  @ApiZodResponse(AlertRuleDtoSchema)
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('code') code: string,
    @Body(new ZodPipe(UpdateAlertRuleRequestSchema)) body: UpdateAlertRuleRequest,
  ) {
    return this.alerts.updateRule(auth.userId, code, body);
  }

  @Get('alerts')
  @RequirePermission(['monitoring.view', 'monitoring.manage'], 'platform')
  @ApiOperation({ summary: 'Recent fired alerts (newest first)' })
  @ApiZodResponse(AlertEventDtoSchema.array())
  events(@Query('limit') limit?: string) {
    return this.alerts.events(Number(limit) || 100);
  }

  @Post('alert-rules/evaluate')
  @HttpCode(200)
  @RequirePermission('monitoring.manage', 'platform')
  @ApiOperation({ summary: 'Evaluate all rules now (same as the hourly cron step)' })
  @ApiZodResponse(AlertEvaluationSchema)
  evaluate() {
    return this.alerts.evaluate();
  }
}
