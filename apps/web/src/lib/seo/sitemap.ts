import type { MetadataRoute } from 'next';
import type { Guide } from '@/content/guides';
import type { ServiceContent } from '@/content/services';
import { absoluteUrl } from '../site';
import type { PublicPage } from './pages';

/**
 * Sitemap entries (the earlier app app/sitemap.ts pattern, but derived from the registries
 * so a new page, service or guide can't be forgotten). Every URL here must be
 * allowed by robots.ts; the unit test checks both directions.
 */
export function buildSitemap(input: {
  pages: PublicPage[];
  services: ServiceContent[];
  guides: Guide[];
  servicesUpdated: string;
}): MetadataRoute.Sitemap {
  const date = (d: string) => new Date(`${d}T00:00:00Z`);
  return [
    ...input.pages.map((p) => ({
      url: absoluteUrl(p.path),
      lastModified: date(p.updated),
      changeFrequency: p.changeFrequency,
      priority: p.priority,
    })),
    ...input.services.map((s) => ({
      url: absoluteUrl(`/services/${s.slug}`),
      lastModified: date(input.servicesUpdated),
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    })),
    ...input.guides.map((g) => ({
      url: absoluteUrl(`/guides/${g.slug}`),
      lastModified: date(g.updated),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    })),
  ];
}
