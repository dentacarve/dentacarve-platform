import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { RateLimit } from '../../common/throttle';
import { ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AppVersionGateDtoSchema,
  CreateOtaReleaseRequestSchema,
  OtaAssetPresignRequestSchema,
  OtaAssetPresignResponseSchema,
  OtaPlatformSchema,
  OtaReleaseDtoSchema,
  OtaReleaseListQuerySchema,
  OtaRollbackRequestSchema,
  OtaRolloutRequestSchema,
  PutAppVersionGateRequestSchema,
  VersionCheckQuerySchema,
  VersionCheckResultSchema,
} from '@dd/shared';
import type { Response } from 'express';
import { z } from 'zod';
import {
  AllowReleaseToken,
  ApiAuth,
  type AuthContext,
  CurrentAuth,
  Public,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodQuery, ApiZodResponse } from '../../common/openapi';
import { currentContext } from '../../common/request-context';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { isLoopbackUrl } from '../../infra/storage/local-storage';
import { OtaService } from './ota.service';

const OtaArchiveRequestSchema = z.object({ reason: z.string().max(500).optional() });
type Out<T extends z.ZodTypeAny> = z.output<T>;
/** app.release.manage (mobile_app module, what the admin nav checks) or the older config.* grants CI tokens use. */
const OTA_EDIT = ['app.release.manage', 'config.edit'];
const OTA_VIEW = ['app.release.manage', 'config.view', 'config.edit'];

@ApiTags('app')
@Controller()
export class OtaPublicController {
  constructor(
    private readonly ota: OtaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Same rule as signed storage URLs: PUBLIC_API_URL unless it is loopback and the device came in on another host. */
  private base(): string {
    const origin = currentContext()?.origin;
    const fixed = this.config.PUBLIC_API_URL;
    const b =
      fixed && !(origin && isLoopbackUrl(fixed) && !isLoopbackUrl(origin))
        ? fixed
        : (origin ?? fixed ?? `http://localhost:${this.config.PORT}`);
    return b.replace(/\/+$/, '');
  }

  @Public()
  @Get('app/version-check')
  @ApiOperation({
    summary: 'Native version gate (ok | soft | force) + latest OTA sequence. Never cached.',
  })
  @ApiZodQuery(VersionCheckQuerySchema)
  @ApiZodResponse(VersionCheckResultSchema)
  async versionCheck(
    @Query(new ZodPipe(VersionCheckQuerySchema)) q: Out<typeof VersionCheckQuerySchema>,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('cache-control', 'no-store, no-cache, must-revalidate, max-age=0');
    return this.ota.versionCheck(q);
  }

  @Public()
  @RateLimit({ limit: 120, windowSeconds: 60 })
  @Get('updates/manifest')
  @ApiOperation({
    summary: 'expo-updates manifest endpoint (protocol v1, multipart/mixed, RSA code-signed)',
  })
  async manifest(
    @Headers() h: Record<string, string | undefined>,
    @Query() q: Record<string, string | undefined>,
    @Res() res: Response,
  ) {
    const r = await this.ota.manifest(h, q, this.base());
    res.status(r.status);
    for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
    res.send(r.body);
  }

  @Public()
  @Get('updates/assets/:id')
  @ApiExcludeEndpoint()
  async asset(@Param('id') id: string, @Res() res: Response) {
    res.setHeader('cache-control', 'private, max-age=60');
    res.redirect(302, await this.ota.assetUrl(id));
  }
}

@ApiTags('admin')
@ApiAuth()
@Controller('admin')
export class OtaAdminController {
  constructor(private readonly ota: OtaService) {}

  @Get('app-versions')
  @AllowReleaseToken()
  @ApiOperation({ summary: 'Native version gates per platform/channel' })
  @RequirePermission(OTA_VIEW, 'platform')
  @ApiZodResponse(z.array(AppVersionGateDtoSchema))
  gates() {
    return this.ota.gates();
  }

  @Put('app-versions/:platform')
  @AllowReleaseToken()
  @RequirePermission(OTA_EDIT, 'platform')
  @ApiOperation({
    summary:
      'Set latest / minimum supported build (min <= latest; force only when the latest is live)',
  })
  @ApiZodBody(PutAppVersionGateRequestSchema)
  @ApiZodResponse(AppVersionGateDtoSchema)
  putGate(
    @CurrentAuth() a: AuthContext,
    @Param('platform', new ZodPipe(OtaPlatformSchema)) platform: 'ios' | 'android',
    @Body(new ZodPipe(PutAppVersionGateRequestSchema))
    body: Out<typeof PutAppVersionGateRequestSchema>,
  ) {
    return this.ota.putGate(a.userId, platform, body);
  }

  @Get('ota/releases')
  @ApiOperation({ summary: 'OTA releases' })
  @RequirePermission(OTA_VIEW, 'platform')
  @ApiZodQuery(OtaReleaseListQuerySchema)
  @ApiZodResponse(z.array(OtaReleaseDtoSchema))
  releases(
    @Query(new ZodPipe(OtaReleaseListQuerySchema)) q: Out<typeof OtaReleaseListQuerySchema>,
  ) {
    return this.ota.releases(q);
  }

  @Post('ota/assets/presign')
  @AllowReleaseToken()
  @HttpCode(200)
  @RequirePermission(OTA_EDIT, 'platform')
  @ApiOperation({
    summary: 'Signed PUT URLs for content-addressed bundle/asset files (null = already uploaded)',
  })
  @ApiZodBody(OtaAssetPresignRequestSchema)
  @ApiZodResponse(OtaAssetPresignResponseSchema)
  presign(
    @Body(new ZodPipe(OtaAssetPresignRequestSchema)) body: Out<typeof OtaAssetPresignRequestSchema>,
  ) {
    return this.ota.presignAssets(body.files);
  }

  @Post('ota/releases')
  @AllowReleaseToken()
  @RequirePermission(OTA_EDIT, 'platform')
  @ApiOperation({
    summary:
      'Register a release (DRAFT, or publish=true at rolloutPercent); kind ROLLBACK = revert to embedded',
  })
  @ApiZodBody(CreateOtaReleaseRequestSchema)
  @ApiZodResponse(OtaReleaseDtoSchema)
  create(
    @CurrentAuth() a: AuthContext,
    @Body(new ZodPipe(CreateOtaReleaseRequestSchema))
    body: Out<typeof CreateOtaReleaseRequestSchema>,
  ) {
    return this.ota.createRelease(a.userId, body);
  }

  @Post('ota/releases/:id/rollout')
  @HttpCode(200)
  @RequirePermission(OTA_EDIT, 'platform')
  @ApiOperation({
    summary: 'Make live at a sticky canary % (archives the other live release in the slot)',
  })
  @ApiZodBody(OtaRolloutRequestSchema)
  @ApiZodResponse(OtaReleaseDtoSchema)
  rollout(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(OtaRolloutRequestSchema)) body: Out<typeof OtaRolloutRequestSchema>,
  ) {
    return this.ota.rollout(a.userId, id, body.rolloutPercent, body.reason);
  }

  @Post('ota/releases/:id/percent')
  @ApiOperation({ summary: 'Change the rollout percent of a published release' })
  @HttpCode(200)
  @RequirePermission(OTA_EDIT, 'platform')
  @ApiZodBody(OtaRolloutRequestSchema)
  @ApiZodResponse(OtaReleaseDtoSchema)
  percent(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(OtaRolloutRequestSchema)) body: Out<typeof OtaRolloutRequestSchema>,
  ) {
    return this.ota.setPercent(a.userId, id, body.rolloutPercent, body.reason);
  }

  @Post('ota/releases/:id/archive')
  @HttpCode(200)
  @RequirePermission(OTA_EDIT, 'platform')
  @ApiOperation({
    summary:
      'Retire a release so it is never served (the earlier app archiveOtaRelease). Archiving the live one stops it spreading; devices already on it stay until a newer release or rollback.',
  })
  @ApiZodBody(OtaArchiveRequestSchema)
  @ApiZodResponse(OtaReleaseDtoSchema)
  archive(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(OtaArchiveRequestSchema)) body: Out<typeof OtaArchiveRequestSchema>,
  ) {
    return this.ota.archive(a.userId, id, body.reason);
  }

  @Post('ota/rollback')
  @HttpCode(200)
  @RequirePermission(OTA_EDIT, 'platform')
  @ApiOperation({
    summary:
      'Undo the live release: publishes a copy of the previous update, or a return to the store build when there is none',
  })
  @ApiZodBody(OtaRollbackRequestSchema)
  @ApiZodResponse(OtaReleaseDtoSchema)
  rollback(
    @CurrentAuth() a: AuthContext,
    @Body(new ZodPipe(OtaRollbackRequestSchema)) body: Out<typeof OtaRollbackRequestSchema>,
  ) {
    const { channel, platform, runtimeVersion } = body;
    return this.ota.rollback(a.userId, { channel, platform, runtimeVersion }, body.reason);
  }
}
