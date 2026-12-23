import { palette } from '@dd/design-tokens';
import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

/** Web app manifest (the earlier app app/manifest.ts pattern), in the brand theme. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITE.name}: ${SITE.category}`,
    short_name: SITE.name,
    description: `${SITE.category} for dental labs and clinics. Upload scans, approve a 3D preview, download print-ready files.`,
    start_url: '/',
    display: 'standalone',
    background_color: palette.ground,
    theme_color: palette.forest950,
    lang: 'en',
    categories: ['medical', 'business', 'productivity'],
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/logo.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/apple-icon', sizes: '180x180', type: 'image/png' },
    ],
  };
}
