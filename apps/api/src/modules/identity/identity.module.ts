import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { IdentityService } from './identity.service';
import { MeController } from './me.controller';
import { OtpService } from './otp.service';
import { RateLimiterService } from './rate-limiter.service';
import { TokenService } from './token.service';

/** OTP login (phone/email), sessions + refresh rotation, identifiers. BR-31..BR-37. */
@Module({
  controllers: [AuthController, MeController],
  providers: [IdentityService, OtpService, RateLimiterService, TokenService],
  exports: [IdentityService, TokenService],
})
export class IdentityModule {}
