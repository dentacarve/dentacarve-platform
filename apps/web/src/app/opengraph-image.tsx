import { renderOgImage, OG_CONTENT_TYPE, OG_SIZE } from '@/lib/seo/og-image';
import { SITE } from '@/lib/site';

export const alt = `${SITE.name}: ${SITE.category}`;
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return renderOgImage({
    eyebrow: `${SITE.category} for labs and clinics`,
    title: 'Send a scan. Approve the 3D preview. Download a print-ready design.',
  });
}
