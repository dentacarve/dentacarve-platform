/** Phase 4 (payments-messaging): provider routing, credit top-ups, notification preferences (WhatsApp), dev WhatsApp simulator. */
import {
  type CreateCreditTopUpRequest,
  type CreditTopUpOptionsResponse,
  CreditTopUpOptionsResponseSchema,
  type NotificationPreferences,
  NotificationPreferencesSchema,
  type PaymentDto,
  PaymentDtoSchema,
  type PaymentRoutePreviewRequest,
  type PaymentRoutePreviewResponse,
  PaymentRoutePreviewResponseSchema,
  type PaymentRouteResponse,
  PaymentRouteResponseSchema,
  type UpdateNotificationPreferencesRequest,
} from '@dd/shared';
import { type HttpClient } from './client';

export interface SimulateWhatsAppRequest {
  /** Sender phone (E.164). */
  from: string;
  text?: string;
  fileName?: string;
  mimeType?: string;
  /** File bytes, base64. */
  contentBase64?: string;
}

export interface SimulateWhatsAppResponse {
  outcome: string;
  caseId: string | null;
  caseReference: string | null;
  replies: string[];
}

export function createPaymentsMessagingEndpoints(http: HttpClient) {
  return {
    /** Merged into `payments`. */
    payments: {
      /** Which provider the router picks for this org + currency (what the pay sheet shows). */
      route: (currency: string) =>
        http.request<PaymentRouteResponse>('GET', '/v1/payments/route', {
          query: { currency },
          schema: PaymentRouteResponseSchema,
        }),
    },
    /** Merged into `billing`. */
    billing: {
      topUpOptions: (currency?: string) =>
        http.request<CreditTopUpOptionsResponse>('GET', '/v1/credits/top-ups', {
          query: currency ? { currency } : {},
          schema: CreditTopUpOptionsResponseSchema,
        }),
      /** Buy a credit pack: returns the payment to complete with the same pay flow as cases. */
      topUp: (body: CreateCreditTopUpRequest) =>
        http.request<PaymentDto>('POST', '/v1/credits/top-ups', {
          body,
          schema: PaymentDtoSchema,
        }),
    },
    /** Merged into `me`. */
    me: {
      notificationPreferences: () =>
        http.request<NotificationPreferences>('GET', '/v1/me/notification-preferences', {
          schema: NotificationPreferencesSchema,
        }),
      /** WhatsApp on/off appends a consent record (append-only). 422 without a verified phone. */
      updateNotificationPreferences: (body: UpdateNotificationPreferencesRequest) =>
        http.request<NotificationPreferences>('PUT', '/v1/me/notification-preferences', {
          body,
          schema: NotificationPreferencesSchema,
        }),
    },
    /** Merged into `admin`. */
    admin: {
      /** Which provider each currency would use now and why (saved routing, or a draft to preview). */
      paymentRoutePreview: (body: PaymentRoutePreviewRequest) =>
        http.request<PaymentRoutePreviewResponse>('POST', '/v1/admin/payments/route-preview', {
          body,
          schema: PaymentRoutePreviewResponseSchema,
        }),
    },
    /** DEV ONLY (404 in production): run a fake inbound WhatsApp message through intake. */
    devTools: {
      simulateWhatsApp: (body: SimulateWhatsAppRequest) =>
        http.request<SimulateWhatsAppResponse>('POST', '/v1/dev/whatsapp/simulate', { body }),
    },
  };
}
