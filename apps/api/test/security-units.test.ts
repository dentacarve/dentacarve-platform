/** Security review 2026-12: unit tests for the new controls. */
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { signJwt, verifyJwt } from '../src/common/crypto';
import { redact, redactText } from '../src/common/redact';
import { buildZip, readZipDirectory } from '../src/common/zip';
import { loadEnv, parseKeyring } from '../src/config/env';
import { FieldCipher } from '../src/infra/crypto/field-crypto';
import { checkZipDirectory, sniffContent } from '../src/modules/files/sniff';

const k = () => randomBytes(32).toString('base64');

describe('field encryption (envelope, AES-256-GCM)', () => {
  const k1 = k();
  const k2 = k();
  const c1 = new FieldCipher(`k1:${k1}`, 'index-key');
  it('round-trips and never stores plaintext', () => {
    const e = c1.encrypt('PT-0042 Jane', 'Case.patientReference');
    expect(e.startsWith('enc:v1:k1:')).toBe(true);
    expect(e).not.toContain('Jane');
    expect(c1.decrypt(e, 'Case.patientReference')).toBe('PT-0042 Jane');
    expect(c1.encrypt('x', 'f')).not.toBe(c1.encrypt('x', 'f')); // random DEK + IV
  });
  it('binds ciphertext to its column (AAD)', () => {
    const e = c1.encrypt('secret', 'Case.patientReference');
    expect(() => c1.decrypt(e, 'Case.rx.notes')).toThrow();
  });
  it('passes legacy plaintext through and supports key rotation', () => {
    expect(c1.decrypt('PT-legacy', 'f')).toBe('PT-legacy');
    const old = c1.encrypt('v', 'f');
    const rotated = new FieldCipher(`k2:${k2},k1:${k1}`, 'index-key');
    expect(rotated.decrypt(old, 'f')).toBe('v');
    expect(rotated.needsRotation(old)).toBe(true);
    expect(rotated.encrypt('v', 'f').startsWith('enc:v1:k2:')).toBe(true);
    expect(() => new FieldCipher(`k2:${k2}`, 'i').decrypt(old, 'f')).toThrow(/unknown key/);
  });
  it('blind index is deterministic, case-insensitive and keyed', () => {
    expect(c1.blindIndex(' PT-1 ', 'f')).toBe(c1.blindIndex('pt-1', 'f'));
    expect(new FieldCipher(`k1:${k1}`, 'other').blindIndex('pt-1', 'f')).not.toBe(
      c1.blindIndex('pt-1', 'f'),
    );
  });
  it('rejects malformed keys', () => {
    expect(() => new FieldCipher('k1:c2hvcnQ=', 'i')).toThrow(/32 bytes/);
  });
});

describe('JWT key ids', () => {
  const ring = parseKeyring('k2', 'new-secret', 'k1:old-secret, bad, :x');
  const p = { sub: 'u', sid: 's', typ: 'access' as const };
  it('parses the keyring (current first)', () => {
    expect([...ring.keys()]).toEqual(['k2', 'k1']);
  });
  it('accepts current and retired kids, rejects unknown kids and kid-less tokens under old keys', () => {
    expect(verifyJwt(signJwt(p, 'new-secret', 60, 'k2').token, ring).ok).toBe(true);
    expect(verifyJwt(signJwt(p, 'old-secret', 60, 'k1').token, ring).ok).toBe(true);
    expect(verifyJwt(signJwt(p, 'old-secret', 60, 'k9').token, ring).ok).toBe(false);
    expect(verifyJwt(signJwt(p, 'new-secret', 60).token, ring).ok).toBe(true);
    expect(verifyJwt(signJwt(p, 'old-secret', 60).token, ring).ok).toBe(false);
    // A kid can't be used to pick a key it wasn't signed with.
    expect(verifyJwt(signJwt(p, 'new-secret', 60, 'k1').token, ring).ok).toBe(false);
  });
});

describe('log redaction', () => {
  it('redacts secret keys, bearer tokens, JWTs, signed-URL tokens, emails, phones', () => {
    const out = redact({
      headers: { authorization: 'Bearer abc.def', cookie: 'df_rt=1' },
      refreshToken: 'x',
      code: 'RATE_LIMITED',
      note: 'user a.b@c.com +919876543210 token eyJhbGciOi.eyJzdWIiOi.sig url /o?token=abc&x=1',
    }) as Record<string, unknown>;
    expect(out.headers).toEqual({ authorization: '[REDACTED]', cookie: '[REDACTED]' });
    expect(out.refreshToken).toBe('[REDACTED]');
    expect(out.code).toBe('RATE_LIMITED');
    const note = out.note as string;
    for (const leak of ['a.b@c.com', '+919876543210', 'eyJhbGciOi', 'token=abc'])
      expect(note).not.toContain(leak);
    expect(redactText('enc:v1:k1:AAA:BBB')).toBe('enc:v1:[CIPHERTEXT]');
  });
});

describe('upload content sniffing', () => {
  const binStl = (tris: number) => {
    const b = Buffer.alloc(84 + tris * 50);
    b.writeUInt32LE(tris, 80);
    return b;
  };
  it('accepts real formats', () => {
    expect(sniffContent('stl', Buffer.from('solid x\nfacet'), 13).ok).toBe(true);
    const s = binStl(3);
    expect(sniffContent('stl', s, s.length).ok).toBe(true);
    expect(sniffContent('ply', Buffer.from('ply\nformat'), 10).ok).toBe(true);
    expect(
      sniffContent('png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 8).ok,
    ).toBe(true);
    expect(sniffContent('pdf', Buffer.from('%PDF-1.7'), 8).ok).toBe(true);
    const dcm = Buffer.alloc(200);
    dcm.write('DICM', 128, 'latin1');
    expect(sniffContent('dcm', dcm, 200).ok).toBe(true);
    const z = buildZip([{ name: 'a.stl', data: 'solid' }]);
    expect(sniffContent('zip', z, z.length).ok).toBe(true);
  });
  it('rejects mismatches and executables', () => {
    expect(sniffContent('png', Buffer.from('GIF89a'), 6).ok).toBe(false);
    expect(sniffContent('stl', binStl(3), 84 + 3 * 50 + 1).ok).toBe(false);
    const r = sniffContent('pdf', Buffer.from('MZ\x90\x00'), 4);
    expect(r.ok === false && r.reason).toMatch(/Windows executable/);
    expect(sniffContent('obj', Buffer.from('#!/bin/sh\nrm -rf /'), 18).ok).toBe(false);
    expect(sniffContent('jpg', Buffer.from('<svg onload=alert(1)>'), 20).ok).toBe(false);
  });
  it('zip guards mirror the worker (ratio, traversal, entries)', () => {
    const ok = buildZip([{ name: 'scan/a.stl', data: randomBytes(5000) }]);
    expect(checkZipDirectory(ok, ok.length).ok).toBe(true);
    const bomb = buildZip([{ name: 'a.stl', data: Buffer.alloc(2 * 1024 * 1024) }]);
    expect(checkZipDirectory(bomb, bomb.length).ok).toBe(false);
    for (const name of ['../x', '/etc/passwd', 'C:/x', 'a/../../b']) {
      const z = buildZip([{ name, data: 'x' }]);
      expect(checkZipDirectory(z, z.length).ok, name).toBe(false);
    }
    const many = buildZip(Array.from({ length: 5001 }, (_, i) => ({ name: `f${i}`, data: 'x' })));
    expect(checkZipDirectory(many, many.length).ok).toBe(false);
  });
  it('reads the central directory from a tail slice', () => {
    const z = buildZip([
      { name: 'one.txt', data: 'hello' },
      { name: 'two.txt', data: 'world!' },
    ]);
    const dir = readZipDirectory(z.subarray(z.length - 140), z.length);
    expect(dir?.map((e) => [e.name, e.uncompressedSize])).toEqual([
      ['one.txt', 5],
      ['two.txt', 6],
    ]);
  });
});

describe('production env hardening', () => {
  const base = {
    DATABASE_URL: 'postgresql://localhost/x',
    NODE_ENV: 'production',
    JWT_ACCESS_SECRET: 'a'.repeat(40),
    JWT_REFRESH_SECRET: 'b'.repeat(40),
    CRON_SECRET: 'c'.repeat(40),
    DATA_ENCRYPTION_KEYS: `p1:${k()}`,
    BLIND_INDEX_KEY: 'd'.repeat(40),
    CORS_ORIGINS: 'https://app.example.com',
  };
  it('boots with a complete production config', () => {
    expect(loadEnv(base).isProduction).toBe(true);
  });
  it('requires PHI keys and an explicit https CORS allowlist', () => {
    expect(() => loadEnv({ ...base, DATA_ENCRYPTION_KEYS: '' })).toThrow(/DATA_ENCRYPTION_KEYS/);
    expect(() => loadEnv({ ...base, BLIND_INDEX_KEY: '' })).toThrow(/BLIND_INDEX_KEY/);
    expect(() => loadEnv({ ...base, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
    expect(() => loadEnv({ ...base, CORS_ORIGINS: 'http://app.example.com' })).toThrow(
      /CORS_ORIGINS/,
    );
  });
});
