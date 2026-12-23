import { palette } from '@dd/design-tokens';
import type { Metadata, Viewport } from 'next';
import { Hind, IBM_Plex_Sans_Arabic, Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';
import { Providers } from './providers';
import { Analytics } from '@/components/analytics/analytics';
import { ConsentBanner } from '@/components/analytics/consent-banner';
import { SITE } from '@/lib/site';
import { I18nProvider } from '@/lib/i18n/client';
import { getI18n } from '@/lib/i18n/server';

const inter = Inter({
  subsets: ['latin', 'cyrillic'],
  variable: '--font-inter',
  display: 'swap',
});
/** Hind has no Cyrillic or Arabic: globals.css swaps the stacks by <html lang>. */
const hind = Hind({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-hind',
  display: 'swap',
});
/** Arabic UI and headings (only downloaded when Arabic glyphs render). */
const arabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-arabic',
  display: 'swap',
  preload: false,
});

const env = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);
const googleVerification = env(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION);
const bingVerification = env(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION);

/**
 * Site-wide metadata (SEO workstream). Noindex is the DEFAULT so every app
 * area (/app, /designer, /admin, /login…) stays out of search; public
 * marketing pages opt in per page via lib/seo/metadata.ts. Brand and origin
 * come from lib/site.ts; Search Console / Bing verification from env (empty =
 * no tag).
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.name, template: `%s · ${SITE.name}` },
  description: `${SITE.category} for dental labs and clinics.`,
  applicationName: SITE.name,
  robots: { index: false, follow: false },
  openGraph: { siteName: SITE.name, locale: SITE.locale, type: 'website' },
  twitter: { card: 'summary_large_image' },
  formatDetection: { telephone: false, email: false, address: false },
  ...(googleVerification || bingVerification
    ? {
        verification: {
          ...(googleVerification ? { google: googleVerification } : {}),
          ...(bingVerification ? { other: { 'msvalidate.01': bingVerification } } : {}),
        },
      }
    : {}),
};

export const viewport: Viewport = { themeColor: palette.ground };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { locale, dir, m } = await getI18n();
  return (
    <html
      lang={locale}
      dir={dir}
      className={`${inter.variable} ${hind.variable} ${arabic.variable}`}
    >
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-pill focus:bg-teal-600 focus:px-4 focus:py-2 focus:text-on-accent"
        >
          {m.common.skipToContent}
        </a>
        <I18nProvider locale={locale} messages={{ common: m.common }}>
          <Providers>{children}</Providers>
          <Analytics />
          <ConsentBanner />
        </I18nProvider>
      </body>
    </html>
  );
}
