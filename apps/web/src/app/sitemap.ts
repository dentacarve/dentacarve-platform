import type { MetadataRoute } from 'next';
import { GUIDES } from '@/content/guides';
import { getMarketingData, offeredServices } from '@/lib/marketing/catalog';
import { PUBLIC_PAGES } from '@/lib/seo/pages';
import { buildSitemap } from '@/lib/seo/sitemap';

/** Rebuilt with the catalogue so a switched-off service drops out of the sitemap. */
export const revalidate = 3600;

/** Date the service pages' copy last changed (bump with content edits). */
const SERVICES_UPDATED = '2026-12-13';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const data = await getMarketingData();
  return buildSitemap({
    pages: PUBLIC_PAGES,
    services: offeredServices(data),
    guides: GUIDES,
    servicesUpdated: SERVICES_UPDATED,
  });
}
