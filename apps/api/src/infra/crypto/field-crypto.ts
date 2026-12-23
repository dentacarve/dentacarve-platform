/**
 * App-level envelope encryption for PHI columns (patient reference, Rx
 * clinical notes) — defence in depth on top of Neon's disk encryption, so a
 * database dump, a read replica or a support query never shows them in clear.
 *
 *   enc:v1:<kid>:<b64url(iv|tag|wrappedDek)>:<b64url(iv|tag|ciphertext)>
 *
 * Each value gets its own random 256-bit data key (DEK), encrypted with
 * AES-256-GCM; the DEK is wrapped with the key-encryption key (KEK) named by
 * `kid` from DATA_ENCRYPTION_KEYS. The column name is bound as AAD so a
 * ciphertext can't be pasted into another column. Rotation: put the new key
 * first, keep the old ones until `rotate()` (re-wrap) has run over the data.
 * Values without the prefix are legacy plaintext and are returned unchanged.
 * Exact-match search uses an HMAC blind index (BLIND_INDEX_KEY).
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';

const PREFIX = 'enc:v1:';

export function parseDataKeys(spec: string): Map<string, Buffer> {
  const keys = new Map<string, Buffer>();
  for (const part of spec.split(',')) {
    const i = part.indexOf(':');
    if (i <= 0) continue;
    const kid = part.slice(0, i).trim();
    const key = Buffer.from(part.slice(i + 1).trim(), 'base64');
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(kid)) throw new Error(`Invalid data key id "${kid}"`);
    if (key.length !== 32) throw new Error(`Data key "${kid}" must be 32 bytes (base64)`);
    keys.set(kid, key);
  }
  if (keys.size === 0) throw new Error('DATA_ENCRYPTION_KEYS has no usable key');
  return keys;
}

function seal(key: Buffer, plain: Buffer, aad: string): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}

function open(key: Buffer, blob: Buffer, aad: string): Buffer {
  const d = createDecipheriv('aes-256-gcm', key, blob.subarray(0, 12));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(blob.subarray(12, 28));
  return Buffer.concat([d.update(blob.subarray(28)), d.final()]);
}

export class FieldCipher {
  private readonly keys: Map<string, Buffer>;
  readonly activeKid: string;

  constructor(
    spec: string,
    private readonly indexKey: string,
  ) {
    this.keys = parseDataKeys(spec);
    this.activeKid = this.keys.keys().next().value as string;
  }

  static isEncrypted(v: unknown): v is string {
    return typeof v === 'string' && v.startsWith(PREFIX);
  }

  encrypt(plain: string, field: string): string {
    if (FieldCipher.isEncrypted(plain)) return plain;
    const dek = randomBytes(32);
    const wrapped = seal(this.keys.get(this.activeKid)!, dek, `dek:${field}`);
    const body = seal(dek, Buffer.from(plain, 'utf8'), field);
    return `${PREFIX}${this.activeKid}:${wrapped.toString('base64url')}:${body.toString('base64url')}`;
  }

  decrypt(value: string, field: string): string {
    if (!FieldCipher.isEncrypted(value)) return value;
    const [kid, wrapped, body] = value.slice(PREFIX.length).split(':');
    const kek = kid ? this.keys.get(kid) : undefined;
    if (!kek || !wrapped || !body) throw new Error(`Cannot decrypt ${field}: unknown key "${kid}"`);
    const dek = open(kek, Buffer.from(wrapped, 'base64url'), `dek:${field}`);
    return open(dek, Buffer.from(body, 'base64url'), field).toString('utf8');
  }

  /** Encrypted with a key other than the active one (re-wrap candidate). */
  needsRotation(value: string): boolean {
    return !FieldCipher.isEncrypted(value) || !value.startsWith(`${PREFIX}${this.activeKid}:`);
  }

  /** Deterministic, keyed, case-insensitive index for exact-match lookups. */
  blindIndex(plain: string, field: string): string {
    return createHmac('sha256', this.indexKey)
      .update(`${field}\u0000${plain.trim().toLowerCase()}`)
      .digest('hex')
      .slice(0, 40);
  }
}

@Injectable()
export class FieldCryptoService extends FieldCipher {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super(config.DATA_ENCRYPTION_KEYS, config.BLIND_INDEX_KEY);
  }

  encryptOpt(v: string | null | undefined, field: string): string | null {
    return v === null || v === undefined || v === '' ? null : this.encrypt(v, field);
  }

  decryptOpt(v: string | null | undefined, field: string): string | null {
    return v === null || v === undefined ? null : this.decrypt(v, field);
  }

  /** Encrypt the string `notes` (clinical free text) inside an Rx JSON object. */
  sealRx<T extends Record<string, unknown>>(rx: T): T {
    if (typeof rx?.notes !== 'string' || rx.notes === '') return rx;
    return { ...rx, notes: this.encrypt(rx.notes, 'Case.rx.notes') };
  }

  openRx<T extends Record<string, unknown>>(rx: T): T {
    if (!FieldCipher.isEncrypted(rx?.notes)) return rx;
    return { ...rx, notes: this.decrypt(rx.notes as string, 'Case.rx.notes') };
  }
}

export const PATIENT_REF_FIELD = 'Case.patientReference';
