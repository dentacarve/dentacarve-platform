import { Body, Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AddIdentifierRequestSchema,
  type AddIdentifierRequest,
  AddIdentifierResponseSchema,
  MeSchema,
  UpdateMeRequestSchema,
  type UpdateMeRequest,
  VerifyIdentifierRequestSchema,
  type VerifyIdentifierRequest,
} from '@dd/shared';
import { ApiAuth, type AuthContext, CurrentAuth } from '../../common/auth.decorators';
import { ApiZodBody, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { IdentityService } from './identity.service';

@ApiTags('me')
@ApiAuth()
@Controller('me')
export class MeController {
  constructor(private readonly identity: IdentityService) {}

  @Get()
  @ApiOperation({
    summary: 'Current user, identifiers and organisation memberships (live permissions)',
  })
  @ApiZodResponse(MeSchema)
  me(@CurrentAuth() auth: AuthContext) {
    return this.identity.me(auth.userId);
  }

  @Patch()
  @ApiOperation({ summary: 'Update profile (name, country, time zone, locale, currency)' })
  @ApiZodBody(UpdateMeRequestSchema)
  @ApiZodResponse(MeSchema)
  update(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(UpdateMeRequestSchema)) body: UpdateMeRequest,
  ) {
    return this.identity.updateMe(auth.userId, body);
  }

  @Post('identifiers')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Add (or change) your phone/email — sends an OTP to the new AND to your current identifier',
  })
  @ApiZodBody(AddIdentifierRequestSchema)
  @ApiZodResponse(AddIdentifierResponseSchema)
  addIdentifier(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(AddIdentifierRequestSchema)) body: AddIdentifierRequest,
  ) {
    return this.identity.startAddIdentifier(auth.userId, body);
  }

  @Post('identifiers/verify')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Confirm both codes to link the identifier (409 IDENTIFIER_TAKEN if verified elsewhere)',
  })
  @ApiZodBody(VerifyIdentifierRequestSchema)
  @ApiZodResponse(MeSchema)
  verifyIdentifier(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(VerifyIdentifierRequestSchema)) body: VerifyIdentifierRequest,
  ) {
    return this.identity.finishAddIdentifier(auth.userId, body);
  }
}
