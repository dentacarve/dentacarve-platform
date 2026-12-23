import { Global, Module } from '@nestjs/common';
import { CreditsService } from './credits.service';

/** Credit ledger + entitlements, used by pricing (quotes) and cases (approval). */
@Global()
@Module({
  providers: [CreditsService],
  exports: [CreditsService],
})
export class BillingCoreModule {}
