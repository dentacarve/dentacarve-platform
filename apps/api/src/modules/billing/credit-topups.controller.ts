import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateCreditTopUpRequestSchema,
  type CreateCreditTopUpRequest,
  CreditTopUpOptionsResponseSchema,
  PaymentDtoSchema,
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
import { CreditTopUpsService } from './credit-topups.service';

const OptionsQuery = z.object({
  currency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional(),
});

/** Phase 4: credit packs, paid through the payment router like cases. */
@ApiTags('billing')
@ApiAuth()
@Controller('credits/top-ups')
export class CreditTopUpsController {
  constructor(private readonly topUps: CreditTopUpsService) {}

  @Get()
  @RequirePermission(['plan.view', 'plan.subscribe', 'payment.pay'])
  @ApiOperation({ summary: 'Credit packs for sale in a currency (credits.topUpPacks)' })
  @ApiZodQuery(OptionsQuery)
  @ApiZodResponse(CreditTopUpOptionsResponseSchema)
  options(
    @CurrentAccess() access: AccessContext,
    @Query(new ZodPipe(OptionsQuery)) q: z.output<typeof OptionsQuery>,
  ) {
    return this.topUps.options(access.orgId!, q.currency);
  }

  @Post()
  @RequirePermission('payment.pay')
  @ApiOperation({
    summary:
      'Buy a credit pack: returns the payment (routed provider) — credits are granted when it is captured',
  })
  @ApiZodBody(CreateCreditTopUpRequestSchema)
  @ApiZodResponse(PaymentDtoSchema)
  create(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(CreateCreditTopUpRequestSchema)) body: CreateCreditTopUpRequest,
  ) {
    return this.topUps.create(auth.userId, access.orgId!, body);
  }
}
