/**
 * "Test payment" provider for local development: creating a payment returns
 * a test checkout payload and confirming it marks it captured — no money
 * moves. Never available in production (env schema + isConfigured()).
 */
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import {
  type CreatedPayment,
  type CreatePaymentInput,
  type PaymentProvider,
  type ProviderPaymentEvent,
} from './payment-provider';

@Injectable()
export class TestPaymentProvider implements PaymentProvider {
  readonly code = 'TEST' as const;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isConfigured(): boolean {
    return !this.config.isProduction;
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatedPayment> {
    return {
      provider: this.code,
      providerOrderId: `test_order_${input.paymentId}`,
      clientPayload: {
        testMode: true,
        amountMinor: input.amountMinor,
        currency: input.currency,
        instructions:
          'Test payment: call POST /v1/payments/:id/confirm to mark it paid. No money moves.',
      },
    };
  }

  verifyClientConfirmation(): boolean {
    return this.isConfigured();
  }

  parseWebhook(): ProviderPaymentEvent | null {
    return null;
  }

  supportsCurrency(): boolean {
    return true;
  }

  async refund(input: {
    refundId: string;
  }): Promise<{ providerRefundId: string; status: 'PROCESSED' }> {
    return { providerRefundId: `test_rfnd_${input.refundId.slice(-12)}`, status: 'PROCESSED' };
  }

  async fetchOrderCaptures(): Promise<[]> {
    return [];
  }

  async createSubscription(input: {
    subscriptionId: string;
  }): Promise<{ providerSubscriptionId: string; clientPayload: Record<string, unknown> }> {
    return {
      providerSubscriptionId: `test_sub_${input.subscriptionId.slice(-12)}`,
      clientPayload: { testMode: true },
    };
  }

  async cancelSubscription(): Promise<void> {
    /* nothing to do */
  }
}
