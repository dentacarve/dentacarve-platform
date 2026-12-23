import { RateLimit } from '../../common/throttle';
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  type RawBodyRequest,
  Req,
  Res,
} from '@nestjs/common';
import { ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AdminIntegrationsOverviewSchema,
  ConnectorInfoSchema,
  type ConnectScannerRequest,
  ConnectScannerRequestSchema,
  ConnectScannerResponseSchema,
  type ImportToCaseRequest,
  ImportToCaseRequestSchema,
  IntegrationSyncLogDtoSchema,
  paginated,
  ScannerConnectionDtoSchema,
  ScannerConnectorCodeSchema,
  ScannerImportDtoSchema,
  type ShareLinkImportRequest,
  ShareLinkImportRequestSchema,
  SyncResultSchema,
  UpdateConnectorRequestSchema,
} from '@dd/shared';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../common/app-error';
import {
  type AccessContext,
  ApiAuth,
  type AuthContext,
  CurrentAccess,
  CurrentAuth,
  Public,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodQuery, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { EmailInSchema, IntegrationsService } from './integrations.service';

const ImportsQuery = z.object({ status: z.string().max(20).optional() });
const LogsQuery = z.object({
  connector: z.string().max(20).optional(),
  status: z.string().max(20).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
const AdminPatch = UpdateConnectorRequestSchema;

function orgOf(access: AccessContext): string {
  if (!access.orgId) throw new AppError('BAD_REQUEST', 'Pick an organisation (x-org-id)');
  return access.orgId;
}

/** Customer side: "Connected scanners" (web + app). */
@ApiTags('integrations')
@ApiAuth()
@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly svc: IntegrationsService) {}

  @Get('connectors')
  @RequirePermission(['case.view', 'case.create'])
  @ApiOperation({ summary: 'Scanner clouds this organisation can connect (admin-enabled)' })
  @ApiZodResponse(z.array(ConnectorInfoSchema))
  async connectors(@CurrentAccess() access: AccessContext) {
    return (await this.svc.connectorInfos(orgOf(access))).filter((c) => c.enabled);
  }

  @Get('connections')
  @RequirePermission(['case.view', 'case.create'])
  @ApiZodResponse(z.array(ScannerConnectionDtoSchema))
  connections(@CurrentAccess() access: AccessContext) {
    return this.svc.listConnections(orgOf(access));
  }

  @Post('connections')
  @RequirePermission('case.create')
  @ApiOperation({
    summary:
      'Connect a scanner account (OAuth2 returns authorizeUrl; MOCK/share link connect at once)',
  })
  @ApiZodBody(ConnectScannerRequestSchema)
  @ApiZodResponse(ConnectScannerResponseSchema)
  connect(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(ConnectScannerRequestSchema)) body: ConnectScannerRequest,
  ) {
    return this.svc.connect(auth.userId, orgOf(access), body);
  }

  @Delete('connections/:id')
  @HttpCode(204)
  @RequirePermission('case.create')
  async disconnect(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
  ) {
    await this.svc.disconnect(auth.userId, orgOf(access), id);
  }

  @Post('connections/:id/sync')
  @HttpCode(200)
  @RequirePermission('case.create')
  @RateLimit({ limit: 10, windowSeconds: 60 })
  @ApiOperation({ summary: 'Sync now (look for new scans)' })
  @ApiZodResponse(SyncResultSchema)
  sync(@CurrentAccess() access: AccessContext, @Param('id') id: string) {
    return this.svc.syncNow(orgOf(access), id);
  }

  @Post('connections/:id/inbound-address')
  @HttpCode(200)
  @RequirePermission('case.create')
  @ApiOperation({
    summary: 'Issue a new email-in address for a share-link connection (shown once)',
  })
  @ApiZodResponse(ScannerConnectionDtoSchema)
  rotate(@CurrentAccess() access: AccessContext, @Param('id') id: string) {
    return this.svc.rotateInbound(orgOf(access), id);
  }

  @Post('connections/:id/mock/simulate')
  @HttpCode(200)
  @RequirePermission('case.create')
  @ApiOperation({ summary: 'Development only: the demo scanner account receives a new scan' })
  @ApiZodResponse(SyncResultSchema)
  simulate(@CurrentAccess() access: AccessContext, @Param('id') id: string) {
    return this.svc.mockSimulate(orgOf(access), id);
  }

  @Get('imports')
  @RequirePermission(['case.view', 'case.create'])
  @ApiOperation({ summary: 'Imported scans (inbox), newest first' })
  @ApiZodQuery(ImportsQuery)
  @ApiZodResponse(z.array(ScannerImportDtoSchema))
  imports(
    @CurrentAccess() access: AccessContext,
    @Query(new ZodPipe(ImportsQuery)) q: z.infer<typeof ImportsQuery>,
  ) {
    return this.svc.listImports(orgOf(access), q.status);
  }

  @Post('imports/:id/case')
  @HttpCode(200)
  @RequirePermission('case.create')
  @ApiOperation({
    summary: 'Turn an imported scan into an order (DRAFT case) or attach it to a draft',
  })
  @ApiZodBody(ImportToCaseRequestSchema)
  @ApiZodResponse(ScannerImportDtoSchema)
  toCase(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(ImportToCaseRequestSchema)) body: ImportToCaseRequest,
  ) {
    return this.svc.importToCase(auth.userId, access, orgOf(access), id, body);
  }

  @Post('imports/:id/ignore')
  @HttpCode(200)
  @RequirePermission('case.create')
  @ApiZodResponse(ScannerImportDtoSchema)
  ignore(@CurrentAccess() access: AccessContext, @Param('id') id: string) {
    return this.svc.ignore(orgOf(access), id);
  }

  @Post('imports/:id/push-back')
  @HttpCode(200)
  @RequirePermission('case.create')
  @ApiOperation({ summary: 'Send the released design back to the scanner cloud (where supported)' })
  @ApiZodResponse(ScannerImportDtoSchema)
  pushBack(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
  ) {
    return this.svc.pushBack(auth.userId, orgOf(access), id);
  }

  @Post('share-link')
  @HttpCode(200)
  @RequirePermission('case.create')
  @RateLimit({ limit: 20, windowSeconds: 60 })
  @ApiOperation({
    summary: 'Import scans from a download link (Dexis/Carestream, Medit, Dropbox, Drive…)',
  })
  @ApiZodBody(ShareLinkImportRequestSchema)
  @ApiZodResponse(ScannerImportDtoSchema)
  shareLink(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(ShareLinkImportRequestSchema)) body: ShareLinkImportRequest,
  ) {
    return this.svc.shareLinkImport(auth.userId, access, orgOf(access), body);
  }
}

/** Machine endpoints: OAuth callback, vendor webhooks, inbound email. */
@ApiTags('integrations')
@Public()
@RateLimit({ limit: 60, windowSeconds: 60 })
@Controller('integrations')
export class IntegrationsPublicController {
  constructor(private readonly svc: IntegrationsService) {}

  @Get('oauth/callback')
  @ApiExcludeEndpoint()
  async callback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ) {
    if (error || !code || !state) {
      res
        .status(400)
        .type('text/plain')
        .send('The scanner connection was cancelled or failed. You can close this window.');
      return;
    }
    const r = await this.svc.oauthCallback(code, state);
    if (r.redirect) res.redirect(302, r.redirect);
    else
      res
        .type('text/plain')
        .send('Scanner connected. You can close this window and return to DentaCarve.');
  }

  @Post('webhooks/:connector')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Vendor webhook: new scans for an account → queue a sync (signature verified)',
  })
  webhook(@Param('connector') connector: string, @Req() req: RawBodyRequest<Request>) {
    const code = ScannerConnectorCodeSchema.safeParse(connector.toUpperCase());
    if (!code.success) throw new AppError('NOT_FOUND', 'Unknown connector');
    const headers = Object.fromEntries(
      Object.entries(req.headers).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]),
    );
    return this.svc.webhook(code.data, headers, req.rawBody?.toString('utf8') ?? '', req.body);
  }

  @Post('email-in/:token')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Inbound email (mail provider webhook, normalised JSON {messageId, subject, attachments[{filename, contentBase64}]}; x-dd-signature = HMAC-SHA256 of the body)',
  })
  emailIn(
    @Param('token') token: string,
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-dd-signature') sig?: string,
  ) {
    const raw = req.rawBody?.toString('utf8') ?? '';
    if (!this.svc.verifyInboundSignature(raw, sig))
      throw new AppError('UNAUTHENTICATED', 'Bad signature');
    const parsed = EmailInSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError('VALIDATION_FAILED', 'Invalid inbound email payload');
    return this.svc.emailIn(token, parsed.data);
  }
}

/** Admin: enable connectors, connections, sync logs. */
@ApiTags('admin')
@ApiAuth()
@Controller('admin/integrations')
export class AdminIntegrationsController {
  constructor(private readonly svc: IntegrationsService) {}

  @Get()
  @RequirePermission(['config.view', 'config.edit', 'intake.scanner_cloud'], 'platform')
  @ApiZodResponse(AdminIntegrationsOverviewSchema)
  overview() {
    return this.svc.adminOverview();
  }

  @Patch()
  @RequirePermission('config.edit', 'platform')
  @ApiOperation({ summary: 'Enable/disable a connector, polling, auto-draft (audited setting)' })
  @ApiZodBody(AdminPatch)
  @ApiZodResponse(AdminIntegrationsOverviewSchema)
  update(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(AdminPatch)) body: z.infer<typeof AdminPatch>,
  ) {
    return this.svc.adminUpdate(auth.userId, access.permissions, body);
  }

  @Get('sync-logs')
  @RequirePermission(
    ['config.view', 'config.edit', 'intake.scanner_cloud', 'monitoring.view'],
    'platform',
  )
  @ApiZodQuery(LogsQuery)
  @ApiZodResponse(paginated(IntegrationSyncLogDtoSchema))
  logs(@Query(new ZodPipe(LogsQuery)) q: z.infer<typeof LogsQuery>) {
    return this.svc.syncLogs(q);
  }

  @Post('connections/:id/sync')
  @HttpCode(200)
  @RequirePermission(['config.edit', 'intake.scanner_cloud'], 'platform')
  @ApiZodResponse(SyncResultSchema)
  sync(@Param('id') id: string) {
    return this.svc.adminSync(id);
  }
}
