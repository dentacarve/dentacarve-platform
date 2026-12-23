import { Global, Module } from '@nestjs/common';
import { BankTransferProvider } from './bank-transfer.provider';
import { PAYMENT_PROVIDERS, type PaymentProvider } from './payment-provider';
import { RazorpayProvider } from './razorpay.provider';
import { StripeProvider } from './stripe.provider';
import { TestPaymentProvider } from './test.provider';

@Global()
@Module({
  providers: [
    RazorpayProvider,
    StripeProvider,
    BankTransferProvider,
    TestPaymentProvider,
    {
      provide: PAYMENT_PROVIDERS,
      useFactory: (
        rzp: RazorpayProvider,
        bank: BankTransferProvider,
        test: TestPaymentProvider,
        stripe: StripeProvider,
      ): Record<string, PaymentProvider> => ({
        [rzp.code]: rzp,
        [stripe.code]: stripe,
        [bank.code]: bank,
        [test.code]: test,
      }),
      inject: [RazorpayProvider, BankTransferProvider, TestPaymentProvider, StripeProvider],
    },
  ],
  exports: [
    PAYMENT_PROVIDERS,
    RazorpayProvider,
    StripeProvider,
    BankTransferProvider,
    TestPaymentProvider,
  ],
})
export class PaymentsInfraModule {}
