import { appleAppSiteAssociation } from '@/lib/deep-links';

/** iOS Universal Links: lets https://<domain>/app/… open the DentaCarve app. Set APPLE_TEAM_ID to enable. */
export function GET() {
  const body = appleAppSiteAssociation(process.env);
  if (!body) return new Response('Not configured', { status: 404 });
  return Response.json(body, { headers: { 'Cache-Control': 'public, max-age=3600' } });
}
