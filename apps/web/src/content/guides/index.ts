import { prescriptionGuide } from './crown-and-bridge-design-prescription-checklist';
import { exportStlGuide } from './export-stl-from-intraoral-scanner';
import type { Guide } from './types';
import { designFileGuide } from './what-a-dental-cad-design-file-contains';

export type { Guide, GuideBlock } from './types';

/**
 * Every published guide. To add one: create a file next to this one that
 * exports a `Guide`, then add it here. The sitemap, the /guides index, the
 * Article JSON-LD and the OG image all pick it up. See docs/SEO.md.
 */
export const GUIDES: Guide[] = [exportStlGuide, designFileGuide, prescriptionGuide].sort((a, b) =>
  b.published.localeCompare(a.published),
);

export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
