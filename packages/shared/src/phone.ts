/**
 * Identifier normalisation (FR-003 / BR-32):
 *   - phones -> E.164 via libphonenumber-js (all countries, not India-only)
 *   - emails -> trimmed + lower-cased
 * Adapted from the earlier app lib/phone.ts (Indian 10-digit / leading-zero /
 * "+91 98765-43210" variants) generalised with libphonenumber.
 */
import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/min';
import { z } from 'zod';

export const CountryCodeSchema = z
  .string()
  .regex(/^[A-Z]{2}$/, 'Country must be an ISO 3166-1 alpha-2 code (upper case)');

export const E164Schema = z
  .string()
  .regex(/^\+[1-9]\d{6,14}$/, 'Phone must be E.164, e.g. +919876543210');

export type PhoneNormalizeResult =
  | { ok: true; e164: string; country: string | undefined; nationalNumber: string }
  | { ok: false; reason: 'EMPTY' | 'UNPARSEABLE' | 'INVALID' };

/**
 * Normalise any phone-shaped input to E.164. `defaultCountry` is used when the
 * input has no international prefix (e.g. "098765 43210" with IN).
 */
export function normalizePhone(input: string, defaultCountry?: string): PhoneNormalizeResult {
  const raw = (input ?? '').trim();
  if (!raw) return { ok: false, reason: 'EMPTY' };
  // "0091..." / "00 44 ..." international dial-out prefix -> "+"
  const cleaned = raw.replace(/^00(?=[1-9])/, '+');
  const parsed = parsePhoneNumberFromString(cleaned, defaultCountry as CountryCode | undefined);
  if (!parsed) return { ok: false, reason: 'UNPARSEABLE' };
  if (!parsed.isValid()) return { ok: false, reason: 'INVALID' };
  return {
    ok: true,
    e164: parsed.number,
    country: parsed.country,
    nationalNumber: parsed.nationalNumber,
  };
}

/** Throwing variant. */
export function toE164(input: string, defaultCountry?: string): string {
  const r = normalizePhone(input, defaultCountry);
  if (!r.ok) throw new Error(`Invalid phone number (${r.reason})`);
  return r.e164;
}

/**
 * MSG91 wants digits only with country code ("919876543210"). Sending a bare
 * 10-digit number makes MSG91 read the first digits as a country code (known pitfall:
 * numbers starting 94 went to Sri Lanka and were DLT-blocked).
 */
export function e164ToMsg91(e164: string): string {
  return E164Schema.parse(e164).slice(1);
}

/** Mask for logs / UI: +91•••••43210 */
export function maskPhone(e164: string): string {
  if (e164.length <= 6) return '•'.repeat(e164.length);
  return `${e164.slice(0, 3)}${'•'.repeat(e164.length - 8)}${e164.slice(-5)}`;
}

export const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .email('Enter a valid email address');

export function normalizeEmail(input: string): string {
  return EmailSchema.parse(input);
}

export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  const head = local.slice(0, 1);
  return `${head}${'•'.repeat(Math.max(local.length - 1, 1))}@${domain}`;
}
