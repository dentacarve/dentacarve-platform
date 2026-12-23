import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import {
  AdminBillingController,
  BillingController,
  PublicBillingController,
} from './billing.controller';
import { CreditTopUpsController } from './credit-topups.controller';
import { CreditTopUpsService } from './credit-topups.service';
import { InvoicesService } from './invoices.service';
import { SubscriptionsService } from './subscriptions.service';

/** Plans, subscriptions, credits (ledger lives in BillingCoreModule), invoices + receipts. */
@Module({
  imports: [PaymentsModule],
  controllers: [
    BillingController,
    AdminBillingController,
    PublicBillingController,
    CreditTopUpsController,
  ],
  providers: [SubscriptionsService, InvoicesService, CreditTopUpsService],
  exports: [SubscriptionsService, InvoicesService],
})
export class BillingModule {}
