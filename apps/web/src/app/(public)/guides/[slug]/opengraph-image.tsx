import { GUIDES, guideBySlug } from '@/content/guides';
import { renderOgImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/seo/og-image';
import { SITE } from '@/lib/site';

export const alt = `${SITE.name} guide`;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const guide = guideBySlug((await params).slug);
  return renderOgImage({ eyebrow: 'Guide', title: guide?.title ?? SITE.category });
}
