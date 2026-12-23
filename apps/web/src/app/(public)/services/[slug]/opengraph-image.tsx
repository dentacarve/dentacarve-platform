import { SERVICES, serviceBySlug } from '@/content/services';
import { renderOgImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/seo/og-image';
import { SITE } from '@/lib/site';

export const alt = `${SITE.name} design service`;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export function generateStaticParams() {
  return SERVICES.map((s) => ({ slug: s.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const service = serviceBySlug((await params).slug);
  return renderOgImage({
    eyebrow: 'Design service',
    title: service?.name ?? SITE.category,
  });
}
