import type { MetadataRoute } from 'next';

/**
 * Crawl rules (the earlier app app/robots.ts pattern). Signed-in areas, auth and API
 * routes are disallowed here AND kept noindex via metadata (the root layout
 * defaults to noindex; only public pages opt in).
 *
 * `/app` is listed as `/app/` + `/app$` on purpose: a bare `/app` prefix would
 * also block `/apple-icon`.
 */
export const DISALLOWED_PATHS = [
  '/app$',
  '/app/',
  '/designer',
  '/admin',
  '/api/',
  '/login',
  '/onboarding',
  '/portal',
] as const;

export function buildRobots(siteUrl: string, opts: { indexable: boolean }): MetadataRoute.Robots {
  if (!opts.indexable) {
    // Preview / staging deployments: nothing should be indexed.
    return { rules: [{ userAgent: '*', disallow: '/' }] };
  }
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: [...DISALLOWED_PATHS] }],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}

/** True when a robots.txt rule set (as built above) blocks `path`. Google-style prefix + `$` matching. */
export function isDisallowed(path: string, rules: readonly string[] = DISALLOWED_PATHS): boolean {
  return rules.some((r) =>
    r.endsWith('$') ? path === r.slice(0, -1) : path === r || path.startsWith(r),
  );
}

/**
 * Whether this deployment should be indexed: production on Vercel, or any
 * non-Vercel production build (self-hosted). Preview deployments are not.
 */
export function deploymentIsIndexable(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.NEXT_PUBLIC_SITE_NOINDEX === 'true') return false;
  if (env.VERCEL_ENV) return env.VERCEL_ENV === 'production';
  return true;
}
