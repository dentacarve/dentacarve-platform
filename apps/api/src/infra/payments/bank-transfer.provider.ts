/**
 * Direct bank transfer: the customer pays to the account shown for the
 * currency (setting C-20) and enters the reference (UTR/SWIFT ref); finance
 * verifies it manually (Payment status VERIFYING -> CAPTURED). Pattern from
 * the earlier app's UTR verification flow.
 */
import { Injectable } from '@nestjs/common';
import {
  type CreatedPayment,
  type CreatePaymentInput,
  type PaymentProvider,
  type ProviderPaymentEvent,
} from './payment-provider';

@Injectable()
export class BankTransferProvider implements PaymentProvider {
  readonly code = 'BANK_TRANSFER' as const;

  isConfigured(): boolean {
    return true;
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatedPayment> {
    return {
      provider: this.code,
      clientPayload: {
        reference: input.paymentId,
        amountMinor: input.amountMinor,
        currency: input.currency,
        // Account details: GET /v1/payments/:id/bank-details (payments.bankAccounts setting).
        instructions:
          'Pay the exact amount and quote the reference. Then enter your bank reference (UTR) in the app.',
      },
    };
  }

  verifyClientConfirmation(): boolean {
    return false; // always needs finance verification
  }

  parseWebhook(): ProviderPaymentEvent | null {
    return null; // no webhooks (virtual-account webhooks may arrive later)
  }

  supportsCurrency(): boolean {
    return true;
  }

  /** Money goes back by a manual bank transfer; finance records it. */
  async refund(input: {
    refundId: string;
  }): Promise<{ providerRefundId: string; status: 'PENDING' }> {
    return { providerRefundId: `manual_${input.refundId.slice(-12)}`, status: 'PENDING' };
  }
}
