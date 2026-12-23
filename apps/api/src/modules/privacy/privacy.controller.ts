import { Body, Controller, Get, Header, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AccountDeletionPolicySchema,
  ConsentsResponseSchema,
  type CreateDeletionRequest,
  CreateDeletionRequestSchema,
  DataExportDtoSchema,
  DeletionStatusSchema,
  LatestDataExportResponseSchema,
  type RecordConsentsRequest,
  RecordConsentsRequestSchema,
} from '@dd/shared';
import { ApiAuth, type AuthContext, CurrentAuth, Public } from '../../common/auth.decorators';
import { ApiZodBody, ApiZodResponse } from '../../common/openapi';
import { RateLimit } from '../../common/throttle';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { PrivacyService } from './privacy.service';

@ApiTags('me')
@ApiAuth()
@Controller('me')
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  @Get('deletion-request')
  @ApiOperation({ summary: 'Account deletion status: open/last request, grace days, blockers' })
  @ApiZodResponse(DeletionStatusSchema)
  deletionStatus(@CurrentAuth() auth: AuthContext) {
    return this.privacy.deletionStatus(auth.userId);
  }

  @Post('deletion-request')
  @HttpCode(200)
  @RateLimit({ limit: 10, windowSeconds: 3600, by: 'user' })
  @ApiOperation({
    summary:
      'Request account deletion (anonymised after privacy.deletionGraceDays; 409 LAST_OWNER unless ownership is transferred)',
  })
  @ApiZodBody(CreateDeletionRequestSchema)
  @ApiZodResponse(DeletionStatusSchema)
  requestDeletion(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(CreateDeletionRequestSchema)) body: CreateDeletionRequest,
  ) {
    return this.privacy.requestDeletion(auth.userId, body);
  }

  @Post('deletion-request/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancel a pending account deletion' })
  @ApiZodResponse(DeletionStatusSchema)
  cancelDeletion(@CurrentAuth() auth: AuthContext) {
    return this.privacy.cancelDeletion(auth.userId);
  }

  @Post('export')
  @HttpCode(202)
  @RateLimit({ limit: 5, windowSeconds: 3600, by: 'user' })
  @ApiOperation({
    summary: 'Start a personal data export (async ZIP); poll GET /me/export/:id for the link',
  })
  @ApiZodResponse(DataExportDtoSchema)
  requestExport(@CurrentAuth() auth: AuthContext) {
    return this.privacy.requestExport(auth.userId);
  }

  @Get('export')
  @ApiOperation({ summary: 'Latest data export (null when none)' })
  @ApiZodResponse(LatestDataExportResponseSchema)
  async latestExport(@CurrentAuth() auth: AuthContext) {
    return { export: await this.privacy.exportStatus(auth.userId) };
  }

  @Get('export/:id')
  @ApiOperation({ summary: 'Data export status + short-lived download link when READY' })
  @ApiZodResponse(DataExportDtoSchema)
  exportStatus(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.privacy.exportStatus(auth.userId, id);
  }

  @Get('consents')
  @ApiOperation({ summary: 'Current consent state and the policy versions that must be accepted' })
  @ApiZodResponse(ConsentsResponseSchema)
  consents(@CurrentAuth() auth: AuthContext) {
    return this.privacy.consents(auth.userId);
  }

  @Post('consents')
  @HttpCode(200)
  @RateLimit({ limit: 30, windowSeconds: 3600, by: 'user' })
  @ApiOperation({
    summary: 'Record consents (terms/privacy version accepted, marketing opt-in/out) — append-only',
  })
  @ApiZodBody(RecordConsentsRequestSchema)
  @ApiZodResponse(ConsentsResponseSchema)
  recordConsents(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(RecordConsentsRequestSchema)) body: RecordConsentsRequest,
  ) {
    return this.privacy.recordConsents(auth.userId, body);
  }
}

/** Public account-deletion facts (Google Play Data-safety deletion URL page). */
@ApiTags('public')
@Controller('public')
export class PublicPrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  @Get('account-deletion')
  @Public()
  @RateLimit({ limit: 60, windowSeconds: 60 })
  @Header('cache-control', 'public, max-age=300')
  @ApiOperation({ summary: 'Grace period + retention periods shown on the public deletion page' })
  @ApiZodResponse(AccountDeletionPolicySchema)
  deletionPolicy() {
    return this.privacy.publicDeletionPolicy();
  }
}
