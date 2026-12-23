/**
 * Signed-in areas. The page proxy only sends these to sign-in; every other
 * path (marketing pages, guides, sitemap, robots, OG images, unknown URLs that
 * should 404) renders without a session. Real permission checks stay in the
 * area layouts. Matching is per path segment, so `/app` never matches
 * `/apple-icon`.
 */
export const PRIVATE_AREAS = ['/app', '/designer', '/admin', '/onboarding', '/portal'] as const;

export function isPrivatePath(pathname: string): boolean {
  return PRIVATE_AREAS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
