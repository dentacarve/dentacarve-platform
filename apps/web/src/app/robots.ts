import type { MetadataRoute } from 'next';
import { buildRobots, deploymentIsIndexable } from '@/lib/seo/robots';
import { SITE } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return buildRobots(SITE.url, { indexable: deploymentIsIndexable() });
}
