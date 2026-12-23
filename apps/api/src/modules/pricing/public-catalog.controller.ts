import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PublicCatalogDtoSchema, PublicCatalogQuerySchema } from '@dd/shared';
import type { z } from 'zod';
import { Public } from '../../common/auth.decorators';
import { ApiZodQuery, ApiZodResponse } from '../../common/openapi';
import { RateLimit } from '../../common/throttle';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { PricingService } from './pricing.service';

/** Unauthenticated catalogue for the public marketing site (pricing and service pages). */
@ApiTags('public')
@Controller('public')
export class PublicCatalogController {
  constructor(private readonly pricing: PricingService) {}

  @Get('catalog')
  @Public()
  @RateLimit({ limit: 60, windowSeconds: 60 })
  @Header('cache-control', 'public, max-age=300, stale-while-revalidate=600')
  @ApiOperation({
    summary:
      'Enabled case types and turnaround tiers with list prices from the effective price book for ?currency= (default USD)',
  })
  @ApiZodQuery(PublicCatalogQuerySchema)
  @ApiZodResponse(PublicCatalogDtoSchema)
  catalog(
    @Query(new ZodPipe(PublicCatalogQuerySchema))
    q: z.output<typeof PublicCatalogQuerySchema>,
  ) {
    return this.pricing.publicCatalog(q.currency ?? 'USD');
  }
}
