import { Module } from '@nestjs/common';
import {
  AdminPaymentsController,
  PaymentsController,
  TestPaymentController,
} from './payments.controller';
import { PaymentsService } from './payments.service';

/** Payments over the PaymentProvider seam (Test locally, Razorpay, bank transfer); idempotent capture + webhook. */
@Module({
  controllers: [PaymentsController, AdminPaymentsController, TestPaymentController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
