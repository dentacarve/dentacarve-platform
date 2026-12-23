import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CaseTypeDtoSchema,
  QuoteRequestSchema,
  type QuoteRequest,
  QuoteResponseSchema,
  TierDtoSchema,
} from '@dd/shared';
import { z } from 'zod';
import {
  type AccessContext,
  ApiAuth,
  CurrentAccess,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { PricingService } from './pricing.service';

@ApiTags('catalogue')
@ApiAuth()
@Controller()
export class CatalogController {
  constructor(private readonly pricing: PricingService) {}

  @Get('case-types')
  @ApiOperation({
    summary: 'Enabled case types with Rx form fields, required file slots and allowed tiers',
  })
  @ApiZodResponse(z.array(CaseTypeDtoSchema))
  caseTypes() {
    return this.pricing.caseTypes();
  }

  @Get('tiers')
  @ApiOperation({
    summary:
      'Turnaround tiers (optionally only those eligible for a case type), with live availability',
  })
  @ApiZodResponse(z.array(TierDtoSchema))
  tiers(@Query('caseTypeCode') caseTypeCode?: string) {
    return this.pricing.tiers(caseTypeCode || undefined);
  }

  @Post(['quote', 'quotes'])
  @HttpCode(200)
  @RequirePermission(['case.create', 'price.view'])
  @ApiOperation({
    summary: 'Price a case with the active price book (line breakdown, tier comparison, credits)',
    description:
      'Same engine and inputs as the snapshot stored at submit, so the quote equals the charged price (FR-027).',
  })
  @ApiZodBody(QuoteRequestSchema)
  @ApiZodResponse(QuoteResponseSchema)
  quote(
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(QuoteRequestSchema)) body: QuoteRequest,
  ) {
    return this.pricing.quote({
      organizationId: access.orgId!,
      caseTypeCode: body.caseTypeCode,
      tierCode: body.tierCode,
      teeth: body.teeth,
      units: body.units,
    });
  }
}
