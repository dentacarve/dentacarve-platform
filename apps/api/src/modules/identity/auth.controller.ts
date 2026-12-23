import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { RateLimit } from '../../common/throttle';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthChannelsResponseSchema,
  CountryCodeSchema,
  LogoutRequestSchema,
  type LogoutRequest,
  OtpSendRequestSchema,
  type OtpSendRequest,
  OtpSendResponseSchema,
  OtpVerifyRequestSchema,
  type OtpVerifyRequest,
  OtpVerifyResponseSchema,
  RefreshRequestSchema,
  type RefreshRequest,
  TokenPairSchema,
} from '@dd/shared';
import { z } from 'zod';
import { ApiAuth, type AuthContext, CurrentAuth, Public } from '../../common/auth.decorators';
import { ApiZodBody, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { AuditService } from '../audit/audit.service';
import { IdentityService } from './identity.service';
import { OtpService } from './otp.service';
import { TokenService } from './token.service';

const ResendSchema = z.object({ challengeId: z.string().min(1) });
const ChannelsQuery = z.object({ countryCode: CountryCodeSchema.optional() });

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly identity: IdentityService,
    private readonly otp: OtpService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
  ) {}

  @Public()
  @Get('channels')
  @ApiOperation({
    summary: 'Login channels offered for a country (India: SMS + email; elsewhere email)',
  })
  @ApiZodResponse(AuthChannelsResponseSchema)
  channels(@Query(new ZodPipe(ChannelsQuery)) q: z.infer<typeof ChannelsQuery>) {
    return this.identity.channels(q.countryCode);
  }

  @Public()
  @RateLimit({ limit: 20, windowSeconds: 60, bucket: 'otp.send' })
  @Post('otp/send')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Send a login OTP to a phone or email',
    description:
      'Rate limited (otp.limits). In local development with the dev channel the response includes `devCode`.',
  })
  @ApiZodBody(OtpSendRequestSchema)
  @ApiZodResponse(OtpSendResponseSchema)
  send(@Body(new ZodPipe(OtpSendRequestSchema)) body: OtpSendRequest) {
    return this.identity.sendLoginOtp(body);
  }

  @Public()
  @RateLimit({ limit: 20, windowSeconds: 60, bucket: 'otp.send' })
  @Post('otp/resend')
  @HttpCode(200)
  @ApiOperation({ summary: 'Send a fresh code for an earlier challenge (cooldown + limits apply)' })
  @ApiZodBody(ResendSchema)
  @ApiZodResponse(OtpSendResponseSchema)
  async resend(@Body(new ZodPipe(ResendSchema)) body: z.infer<typeof ResendSchema>) {
    // Only anonymous LOGIN challenges can be resent here.
    return this.otp.resend(body.challengeId, null);
  }

  @Public()
  @RateLimit({ limit: 30, windowSeconds: 60 })
  @Post('otp/verify')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Verify the OTP and start a session (the only way to sign in)',
    description:
      'Creates the account on first verify. Returns a 15-min access JWT + rotating refresh token.',
  })
  @ApiZodBody(OtpVerifyRequestSchema)
  @ApiZodResponse(OtpVerifyResponseSchema)
  verify(@Body(new ZodPipe(OtpVerifyRequestSchema)) body: OtpVerifyRequest) {
    return this.identity.verifyLogin(body.challengeId, body.code, body.device, body.analytics);
  }

  @Public()
  @RateLimit({ limit: 60, windowSeconds: 60 })
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Rotate the refresh token',
    description: 'Each refresh token works once. Re-using an old one revokes the whole session.',
  })
  @ApiZodBody(RefreshRequestSchema)
  @ApiZodResponse(TokenPairSchema)
  refresh(@Body(new ZodPipe(RefreshRequestSchema)) body: RefreshRequest) {
    return this.tokens.refresh(body.refreshToken);
  }

  @ApiAuth()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'End this session (or all sessions with allDevices=true)' })
  @ApiZodBody(LogoutRequestSchema)
  async logout(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(LogoutRequestSchema)) body: LogoutRequest,
  ): Promise<void> {
    if (body.allDevices) await this.tokens.revokeAll(auth.userId, 'LOGOUT_ALL');
    else await this.tokens.revokeSession(auth.sessionId, 'LOGOUT');
    await this.audit.record({
      action: body.allDevices ? 'auth.logout.all' : 'auth.logout',
      entityType: 'Session',
      entityId: auth.sessionId,
      actorUserId: auth.userId,
    });
  }
}
