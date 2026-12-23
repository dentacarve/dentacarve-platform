/**
 * Generate a DEV code-signing key + certificate for expo-updates.
 *
 *   pnpm --filter @dd/api ota:keygen            # -> apps/api/.secrets/ota/
 *
 * Writes private-key.pem (the API signs manifests with it), public-key.pem and,
 * when `openssl` is available, certificate.pem (self-signed, codeSigning EKU) for
 * the app's `updates.codeSigningCertificate`. Then set in apps/api/.env:
 *
 *   EXPO_OTA_PRIVATE_KEY_PATH=.secrets/ota/private-key.pem
 *
 * *.pem is gitignored. Production: generate with `npx expo-updates codesigning:generate`
 * and put the private key PEM in EXPO_OTA_PRIVATE_KEY (\n-escaped is fine).
 */
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const dir = path.resolve(__dirname, '../.secrets/ota');
const priv = path.join(dir, 'private-key.pem');
if (existsSync(priv) && !process.argv.includes('--force')) {
  console.info(`Key already exists at ${priv} (use --force to replace).`);
  process.exit(0);
}
mkdirSync(dir, { recursive: true });
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
writeFileSync(priv, privateKey, { mode: 0o600 });
writeFileSync(path.join(dir, 'public-key.pem'), publicKey);
try {
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-new',
      '-key',
      priv,
      '-sha256',
      '-days',
      '3650',
      '-subj',
      '/CN=DentaCarve OTA (dev)',
      '-addext',
      'keyUsage=critical,digitalSignature',
      '-addext',
      'extendedKeyUsage=critical,codeSigning',
      '-out',
      path.join(dir, 'certificate.pem'),
    ],
    { stdio: 'pipe' },
  );
  console.info('certificate.pem written (self-signed, codeSigning)');
} catch {
  console.info(
    'openssl not available: certificate.pem not written (use `npx expo-updates codesigning:generate`)',
  );
}
console.info(
  `Private key: ${priv}\nAdd to apps/api/.env:  EXPO_OTA_PRIVATE_KEY_PATH=.secrets/ota/private-key.pem`,
);
