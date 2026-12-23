import { Global, Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { PricingService } from './pricing.service';
import { PublicCatalogController } from './public-catalog.controller';

/** Catalogue (case types, tiers) and quotes over the @dd/shared pricing engine. */
@Global()
@Module({
  controllers: [CatalogController, PublicCatalogController],
  providers: [PricingService],
  exports: [PricingService],
})
export class PricingModule {}
