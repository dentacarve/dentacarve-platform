import { z } from 'zod';
import {
  IdentifierTypeSchema,
  OtpChannelTypeSchema,
  OtpPurposeSchema,
  PlatformSchema,
} from '../enums';
import { CountryCodeSchema } from '../phone';

export const DeviceInfoSchema = z.object({
  deviceId: z.string().max(128).optional(),
  name: z.string().max(128).optional(),
  platform: PlatformSchema,
  appVersion: z.string().max(32).optional(),
});
export type DeviceInfo = z.infer<typeof DeviceInfoSchema>;

/**
 * POST /v1/auth/otp/send — identifier is raw user input (phone or email); the
 * server normalises it. `type` is optional: when omitted it is inferred
 * (contains "@" -> EMAIL, else PHONE).
 */
export const OtpSendRequestSchema = z.object({
  type: IdentifierTypeSchema.optional(),
  identifier: z.string().min(3).max(254),
  /** Country used to parse national-format phones and to pick OTP channels. */
  countryCode: CountryCodeSchema.optional(),
  purpose: OtpPurposeSchema.default('LOGIN'),
});
export type OtpSendRequest = z.infer<typeof OtpSendRequestSchema>;

export const OtpSendResponseSchema = z.object({
  challengeId: z.string(),
  channel: OtpChannelTypeSchema,
  /** Masked destination, e.g. +91•••••43210 */
  destination: z.string(),
  expiresAt: z.string().datetime(),
  resendAfterSeconds: z.number().int(),
  /**
   * Local development ONLY (NODE_ENV=development + dev OTP channel): the code,
   * so the simulator can auto-fill. Never present in test/production.
   */
  devCode: z.string().optional(),
});
export type OtpSendResponse = z.infer<typeof OtpSendResponseSchema>;

/** POST /v1/auth/otp/verify — the ONLY way to obtain a session (BR-36 / FR-002). */
export const OtpVerifyRequestSchema = z.object({
  challengeId: z.string(),
  code: z.string().regex(/^\d{4,8}$/),
  device: DeviceInfoSchema.optional(),
  /**
   * Event layer: the device's analytics ids (only sent with analytics consent).
   * On first sign-in the API copies the visitor's first/last-touch attribution
   * from these sessions to the new account.
   */
  analytics: z
    .object({
      anonymousId: z
        .string()
        .min(8)
        .max(64)
        .regex(/^[A-Za-z0-9_-]+$/),
      sessionId: z.string().max(40).optional(),
    })
    .optional()
    // Never fail a sign-in over analytics ids.
    .catch(undefined),
});
export type OtpVerifyRequest = z.infer<typeof OtpVerifyRequestSchema>;

export const TokenPairSchema = z.object({
  accessToken: z.string(),
  accessTokenExpiresAt: z.string().datetime(),
  refreshToken: z.string(),
  refreshTokenExpiresAt: z.string().datetime(),
  sessionId: z.string(),
});
export type TokenPair = z.infer<typeof TokenPairSchema>;

export const OtpVerifyResponseSchema = TokenPairSchema.extend({
  isNewUser: z.boolean(),
});
export type OtpVerifyResponse = z.infer<typeof OtpVerifyResponseSchema>;

export const RefreshRequestSchema = z.object({ refreshToken: z.string().min(10) });
export type RefreshRequest = z.infer<typeof RefreshRequestSchema>;

export const LogoutRequestSchema = z.object({ allDevices: z.boolean().default(false) });
export type LogoutRequest = z.infer<typeof LogoutRequestSchema>;

/** GET /v1/auth/channels?countryCode=IN — which login channels the login screen should offer (FR-008). */
export const AuthChannelsResponseSchema = z.object({
  countryCode: z.string().nullable(),
  channels: z.array(OtpChannelTypeSchema),
  /** Identifier types the user may type (PHONE only when SMS is enabled for the country). */
  identifierTypes: z.array(IdentifierTypeSchema),
});
export type AuthChannelsResponse = z.infer<typeof AuthChannelsResponseSchema>;

/**
 * POST /v1/me/identifiers — add (or change) the second identifier. The server
 * sends one OTP to the NEW identifier and one to the user's CURRENT verified
 * identifier (re-confirmation, BR-35); both codes are needed to link.
 */
export const AddIdentifierRequestSchema = z.object({
  type: IdentifierTypeSchema.optional(),
  identifier: z.string().min(3).max(254),
  countryCode: CountryCodeSchema.optional(),
});
export type AddIdentifierRequest = z.infer<typeof AddIdentifierRequestSchema>;

export const AddIdentifierResponseSchema = z.object({
  /** OTP sent to the identifier being added. */
  newChallenge: OtpSendResponseSchema,
  /** OTP sent to the identifier already on the account. */
  currentChallenge: OtpSendResponseSchema,
  /** true when this replaces an existing verified identifier of the same type. */
  replacesExisting: z.boolean(),
});
export type AddIdentifierResponse = z.infer<typeof AddIdentifierResponseSchema>;

export const VerifyIdentifierRequestSchema = z.object({
  newChallengeId: z.string(),
  newCode: z.string().regex(/^\d{4,8}$/),
  currentChallengeId: z.string(),
  currentCode: z.string().regex(/^\d{4,8}$/),
});
export type VerifyIdentifierRequest = z.infer<typeof VerifyIdentifierRequestSchema>;
