import { androidAssetLinks } from '@/lib/deep-links';

/** Android App Links verification. Set ANDROID_CERT_SHA256 (comma-separated) to enable. */
export function GET() {
  const body = androidAssetLinks(process.env);
  if (!body) return new Response('Not configured', { status: 404 });
  return Response.json(body, { headers: { 'Cache-Control': 'public, max-age=3600' } });
}
