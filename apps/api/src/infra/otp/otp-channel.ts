/**
 * OTP delivery seam. The SERVER generates the code, stores only its hash in
 * OtpChallenge, and verifies it itself (BR-36). Channels only DELIVER.
 * Which channel a user gets is decided by the `otp.channels` setting per
 * country (India: SMS + email; others: email) — see @dd/shared SETTINGS.
 */
import { type OtpChannelType, type OtpPurpose } from '@dd/shared';

export interface OtpMessage {
  /** E.164 phone or lower-case email. */
  to: string;
  code: string;
  purpose: OtpPurpose;
  expiresInMinutes: number;
  locale?: string;
  /** Challenge id — used as idempotency key with providers that support it. */
  challengeId: string;
}

export interface OtpSendResult {
  provider: OtpProviderCode;
  providerRef?: string;
}

/** REVIEWER = store-reviewer identifier (fixed code, nothing sent); TEST = in-memory outbox for automated tests. */
export type OtpProviderCode = 'MSG91' | 'RESEND' | 'DEV' | 'TEST' | 'REVIEWER';

export interface OtpChannel {
  readonly provider: OtpProviderCode;
  readonly type: OtpChannelType;
  isConfigured(): boolean;
  send(msg: OtpMessage): Promise<OtpSendResult>;
}

export class OtpDeliveryError extends Error {
  constructor(
    message: string,
    readonly provider: OtpProviderCode,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'OtpDeliveryError';
  }
}

export const OTP_CHANNELS = Symbol('OTP_CHANNELS');
