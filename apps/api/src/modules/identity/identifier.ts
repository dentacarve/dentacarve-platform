import {
  type IdentifierType,
  maskEmail,
  maskPhone,
  normalizeEmail,
  normalizePhone,
} from '@dd/shared';
import { AppError } from '../../common/app-error';

export interface ParsedIdentifier {
  type: IdentifierType;
  /** E.164 phone or lower-case email. */
  value: string;
  /** Country of the phone number (or the caller-supplied country for emails). */
  countryCode: string | undefined;
}

/** Normalise raw user input (FR-003). Type is inferred when omitted: "@" => EMAIL. */
export function parseIdentifier(
  raw: string,
  type?: IdentifierType,
  countryCode?: string,
): ParsedIdentifier {
  const t: IdentifierType = type ?? (raw.includes('@') ? 'EMAIL' : 'PHONE');
  if (t === 'EMAIL') {
    try {
      return { type: 'EMAIL', value: normalizeEmail(raw), countryCode };
    } catch {
      throw new AppError('VALIDATION_FAILED', 'Enter a valid email address', [
        { path: 'identifier', message: 'Invalid email' },
      ]);
    }
  }
  const r = normalizePhone(raw, countryCode);
  if (!r.ok)
    throw new AppError('VALIDATION_FAILED', 'Enter a valid phone number with country code', [
      { path: 'identifier', message: `Invalid phone (${r.reason})` },
    ]);
  return { type: 'PHONE', value: r.e164, countryCode: r.country ?? countryCode };
}

export function maskIdentifier(type: IdentifierType | string, value: string): string {
  return type === 'PHONE' ? maskPhone(value) : maskEmail(value);
}

export function identifierKey(type: string, value: string): string {
  return `${type}:${value}`;
}
