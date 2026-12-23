import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { ApiExcludeController, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateSocialPostRequestSchema,
  SOCIAL_INFO,
  SocialAccountDtoSchema,
  SocialCommentDtoSchema,
  SocialConnectRequestSchema,
  SocialConnectResponseSchema,
  type SocialKeysRequest,
  SocialKeysRequestSchema,
  type SocialPlatform,
  SocialPlatformSchema,
  SocialPostDtoSchema,
  type SocialReplyRequest,
  SocialReplyRequestSchema,
  type SocialUploadRequest,
  SocialUploadRequestSchema,
  SocialUploadResponseSchema,
} from '@dd/shared';
import type { Response } from 'express';
import { z } from 'zod';
import {
  ApiAuth,
  type AuthContext,
  CurrentAuth,
  Public,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodQuery, ApiZodResponse } from '../../common/openapi';
import { RateLimit } from '../../common/throttle';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { SocialService } from './social.service';

/** social.manage once seeded; config.edit keeps existing admins working before the re-seed. */
const P = ['social.manage', 'config.edit'];
const Platform = new ZodPipe(SocialPlatformSchema);
const ListQuery = z.object({ limit: z.coerce.number().int().min(1).max(100).default(30) });
const CommentsQuery = z.object({ platform: SocialPlatformSchema });

@ApiTags('admin-social')
@ApiAuth()
@Controller('admin/social')
export class SocialAdminController {
  constructor(private readonly social: SocialService) {}

  @Get('accounts')
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Every platform with its connection; keys and sign-ins are never sent' })
  @ApiZodResponse(z.array(SocialAccountDtoSchema))
  accounts() {
    return this.social.accounts();
  }

  @Put('accounts/:platform/keys')
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: "Save the platform app's client ID and secret (stored encrypted)" })
  @ApiZodBody(SocialKeysRequestSchema)
  @ApiZodResponse(SocialAccountDtoSchema)
  keys(
    @CurrentAuth() a: AuthContext,
    @Param('platform', Platform) platform: SocialPlatform,
    @Body(new ZodPipe(SocialKeysRequestSchema)) body: SocialKeysRequest,
  ) {
    return this.social.saveKeys(a.userId, platform, body);
  }

  @Post('accounts/:platform/connect')
  @HttpCode(200)
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: "Address of the platform's own sign-in page" })
  @ApiZodBody(SocialConnectRequestSchema)
  @ApiZodResponse(SocialConnectResponseSchema)
  async connect(
    @CurrentAuth() a: AuthContext,
    @Param('platform', Platform) platform: SocialPlatform,
    @Body(new ZodPipe(SocialConnectRequestSchema))
    body: z.output<typeof SocialConnectRequestSchema>,
  ) {
    return { authorizeUrl: await this.social.authorizeUrl(a.userId, platform, body.from) };
  }

  @Post('accounts/:platform/refresh')
  @HttpCode(200)
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Read the name and follower count again' })
  @ApiZodResponse(SocialAccountDtoSchema)
  refresh(@Param('platform', Platform) platform: SocialPlatform) {
    return this.social.refreshAccount(platform);
  }

  @Delete('accounts/:platform')
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Forget the sign-in (the keys stay)' })
  @ApiZodResponse(SocialAccountDtoSchema)
  disconnect(@CurrentAuth() a: AuthContext, @Param('platform', Platform) platform: SocialPlatform) {
    return this.social.disconnect(a.userId, platform);
  }

  @Post('uploads')
  @HttpCode(200)
  @RequirePermission(P, 'platform')
  @ApiZodBody(SocialUploadRequestSchema)
  @ApiZodResponse(SocialUploadResponseSchema)
  upload(@Body(new ZodPipe(SocialUploadRequestSchema)) body: SocialUploadRequest) {
    return this.social.upload(body);
  }

  @Get('posts')
  @RequirePermission(P, 'platform')
  @ApiZodQuery(ListQuery)
  @ApiZodResponse(z.array(SocialPostDtoSchema))
  posts(@Query(new ZodPipe(ListQuery)) q: z.output<typeof ListQuery>) {
    return this.social.posts(q.limit);
  }

  @Post('posts')
  @RequirePermission(P, 'platform')
  @RateLimit({ limit: 20, windowSeconds: 60 })
  @ApiOperation({ summary: 'Publish to the chosen platforms now, or at a set time' })
  @ApiZodBody(CreateSocialPostRequestSchema)
  @ApiZodResponse(SocialPostDtoSchema)
  create(
    @CurrentAuth() a: AuthContext,
    @Body(new ZodPipe(CreateSocialPostRequestSchema))
    body: z.output<typeof CreateSocialPostRequestSchema>,
  ) {
    return this.social.create(a.userId, body);
  }

  @Post('posts/:id/cancel')
  @HttpCode(200)
  @RequirePermission(P, 'platform')
  @ApiZodResponse(SocialPostDtoSchema)
  cancel(@CurrentAuth() a: AuthContext, @Param('id') id: string) {
    return this.social.cancel(a.userId, id);
  }

  @Post('posts/:id/refresh')
  @HttpCode(200)
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Read likes and comment counts again' })
  @ApiZodResponse(SocialPostDtoSchema)
  refreshPost(@Param('id') id: string) {
    return this.social.refreshPost(id);
  }

  @Post('posts/:id/targets/:targetId/retry')
  @HttpCode(200)
  @RequirePermission(P, 'platform')
  @ApiZodResponse(SocialPostDtoSchema)
  retry(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Param('targetId') targetId: string,
  ) {
    return this.social.retry(a.userId, id, targetId);
  }

  @Get('comments')
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Latest comments of one platform, read live' })
  @ApiZodQuery(CommentsQuery)
  @ApiZodResponse(z.array(SocialCommentDtoSchema))
  comments(@Query(new ZodPipe(CommentsQuery)) q: z.output<typeof CommentsQuery>) {
    return this.social.comments(q.platform);
  }

  @Post('comments/reply')
  @HttpCode(204)
  @RequirePermission(P, 'platform')
  @RateLimit({ limit: 30, windowSeconds: 60 })
  @ApiZodBody(SocialReplyRequestSchema)
  async reply(
    @CurrentAuth() a: AuthContext,
    @Body(new ZodPipe(SocialReplyRequestSchema)) body: SocialReplyRequest,
  ) {
    await this.social.reply(a.userId, body);
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Where the platform sends the browser back after the sign-in. */
@ApiExcludeController()
@Public()
@RateLimit({ limit: 30, windowSeconds: 60 })
@Controller('social')
export class SocialPublicController {
  constructor(
    private readonly social: SocialService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Get('callback')
  async callback(
    @Query('state') state: string | undefined,
    @Query('code') code: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ) {
    const text = (v: unknown) => (typeof v === 'string' ? v : undefined);
    const r = await this.social.callback(text(state), text(code), text(error));
    if (r.from === 'app') {
      const name = r.platform ? SOCIAL_INFO[r.platform].name : 'The account';
      const line = r.error ?? `${name} is connected.`;
      res
        .status(r.error ? 400 : 200)
        .type('html')
        .send(
          `<!doctype html><meta name="viewport" content="width=device-width"><title>DentaCarve</title><h1>${esc(line)}</h1><p>Close this page and go back to the DentaCarve app.</p>`,
        );
      return;
    }
    const to = new URL('/admin/social', this.config.PUBLIC_WEB_URL);
    if (r.error) to.searchParams.set('error', r.error);
    else to.searchParams.set('connected', r.platform!);
    res.redirect(302, to.toString());
  }
}
