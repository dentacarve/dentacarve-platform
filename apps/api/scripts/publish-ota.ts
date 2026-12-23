/**
 * Publish an OTA update from an `expo export` dist (ported from the earlier app scripts/publish-ota.ts).
 *
 *   pnpm --filter @dd/api ota:publish -- \
 *     --platform android --runtime 1.0.0 [--channel production] \
 *     [--dist ../mobile/dist] [--message "Fix X"] [--publish --rollout 10] [--export]
 *
 * Talks to the API (so it works with any storage driver):
 *   DD_API_URL (default http://localhost:4000) and DD_RELEASE_TOKEN (the API's RELEASE_TOKEN;
 *   the pipeline uses this) or DD_ADMIN_TOKEN (your own admin access token, for a local run).
 * Reads dist/metadata.json fileMetadata[platform].bundle/assets, uploads files
 * content-addressed (skips ones already stored), then registers the release:
 * DRAFT by default, or live with --publish at --rollout % (the earlier app canary flow).
 * Changed from the earlier app: storage via API presigned URLs (not Vercel Blob), sequence
 * assigned server-side, launch asset flagged, git commit recorded.
 */
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const CONTENT_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2',
  json: 'application/json',
  mp4: 'video/mp4',
  hbc: 'application/javascript',
  js: 'application/javascript',
  bundle: 'application/javascript',
};
const contentTypeFor = (ext: string) =>
  CONTENT_TYPES[ext.toLowerCase().replace(/^\./, '')] ?? 'application/octet-stream';

function arg(name: string, fallback?: string): string {
  const i = process.argv.indexOf(`--${name}`);
  if (i >= 0 && process.argv[i + 1] && !process.argv[i + 1]!.startsWith('--'))
    return process.argv[i + 1]!;
  if (fallback !== undefined) return fallback;
  throw new Error(`Missing required --${name}`);
}
const flag = (n: string) => process.argv.includes(`--${n}`);
const b64url = (b: Buffer) =>
  b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function api<T>(method: string, p: string, body?: unknown): Promise<T> {
  const base = (process.env.DD_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
  const token = process.env.DD_RELEASE_TOKEN || process.env.DD_ADMIN_TOKEN;
  if (!token) throw new Error('Set DD_RELEASE_TOKEN (or DD_ADMIN_TOKEN, an admin access token)');
  const res = await fetch(`${base}${p}`, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${p} -> ${res.status}: ${text.slice(0, 400)}`);
  return JSON.parse(text) as T;
}

async function main() {
  const platform = arg('platform');
  if (platform !== 'ios' && platform !== 'android')
    throw new Error('--platform must be ios|android');
  const runtimeVersion = arg('runtime');
  const channel = arg('channel', 'production');
  const dist = path.resolve(arg('dist', path.resolve(__dirname, '../../mobile/dist')));
  const publish = flag('publish');
  const rolloutPercent = Math.min(
    100,
    Math.max(0, Number.parseInt(arg('rollout', publish ? '0' : '100'), 10)),
  );
  if (flag('export'))
    execSync(`npx expo export --platform ${platform} --output-dir ${dist}`, {
      cwd: path.resolve(dist, '..'),
      stdio: 'inherit',
    });
  const metaPath = path.join(dist, 'metadata.json');
  if (!existsSync(metaPath))
    throw new Error(`No metadata.json in ${dist} — run expo export first (or pass --export)`);
  const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
  const fm = meta.fileMetadata?.[platform];
  if (!fm?.bundle) throw new Error(`metadata.json has no fileMetadata.${platform}.bundle`);

  const files = [
    { file: path.join(dist, fm.bundle as string), ext: 'bundle', launch: true },
    ...((fm.assets ?? []) as { path: string; ext: string }[]).map((a) => ({
      file: path.join(dist, a.path),
      ext: a.ext,
      launch: false,
    })),
  ].map((f) => {
    const bytes = readFileSync(f.file);
    return {
      ...f,
      bytes,
      sha256Hex: createHash('sha256').update(bytes).digest('hex'),
      hash: b64url(createHash('sha256').update(bytes).digest()),
      key: createHash('md5').update(bytes).digest('hex'),
      contentType: f.launch ? 'application/javascript' : contentTypeFor(f.ext),
    };
  });
  console.info(`▶ ${files.length} files (bundle + ${files.length - 1} assets)`);
  const presigned = await api<{
    files: {
      sha256Hex: string;
      storageKey: string;
      uploadUrl: string | null;
      headers: Record<string, string>;
    }[];
  }>('POST', '/v1/admin/ota/assets/presign', {
    files: files.map((f) => ({
      sha256Hex: f.sha256Hex,
      contentType: f.contentType,
      fileExtension: f.ext,
    })),
  });
  let uploaded = 0;
  for (const p of presigned.files) {
    if (!p.uploadUrl) continue;
    const f = files.find((x) => x.sha256Hex === p.sha256Hex)!;
    const res = await fetch(p.uploadUrl, { method: 'PUT', headers: p.headers, body: f.bytes });
    if (!res.ok) throw new Error(`upload failed for ${path.basename(f.file)}: ${res.status}`);
    uploaded++;
  }
  console.info(`▶ uploaded ${uploaded}, ${presigned.files.length - uploaded} already stored`);
  const expoConfig = path.join(dist, 'expoConfig.json');
  let gitCommit: string | undefined;
  try {
    gitCommit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    gitCommit = undefined;
  }
  const release = await api<{
    id: string;
    sequence: number;
    status: string;
    rolloutPercent: number;
  }>('POST', '/v1/admin/ota/releases', {
    channel,
    platform,
    runtimeVersion,
    kind: 'UPDATE',
    message: arg('message', '') || undefined,
    gitCommit,
    extra: existsSync(expoConfig)
      ? { expoClient: JSON.parse(readFileSync(expoConfig, 'utf8')) }
      : {},
    assets: files.map((f) => {
      const p = presigned.files.find((x) => x.sha256Hex === f.sha256Hex)!;
      return {
        storageKey: p.storageKey,
        hash: f.hash,
        key: f.key,
        contentType: f.contentType,
        fileExtension: `.${f.ext}`,
        isLaunchAsset: f.launch,
        sizeBytes: f.bytes.length,
      };
    }),
    publish,
    rolloutPercent,
  });
  console.info(
    `\n✓ ${release.status} release ${release.id} (#${release.sequence}) ${channel}/${platform}/${runtimeVersion} @ ${release.rolloutPercent}%`,
  );
  if (!publish) console.info('  → roll it out: POST /v1/admin/ota/releases/:id/rollout');
}

main().catch((e: unknown) => {
  console.error('✗ publish failed:', (e as Error).message);
  process.exit(1);
});
