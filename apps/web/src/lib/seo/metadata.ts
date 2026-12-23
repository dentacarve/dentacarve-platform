import type { Metadata } from 'next';
import { DEFAULT_LOCALE, LOCALES, type Locale, localizedPath, OG_LOCALE } from '../i18n/config';
import { SITE } from '../site';
import { type PageKey, PAGES } from './pages';

export interface SeoInput {
  path: string;
  title: string;
  absoluteTitle?: boolean;
  description: string;
  type?: 'website' | 'article';
  publishedTime?: string;
  modifiedTime?: string;
  /** The route segment has its own `opengraph-image` file: don't set images here or they would win over it. */
  ownOgImage?: boolean;
  /** Language of this rendering (default English). Sets the canonical, og:locale and hreflang. */
  locale?: Locale;
}

/**
 * hreflang alternates. Languages share one URL per page and differ by
 * `?lang=xx` (the proxy honours it), English and x-default are the bare URL.
 */
export function languageAlternates(path: string): Record<string, string> {
  return {
    ...Object.fromEntries(LOCALES.map((l) => [l, localizedPath(path, l)])),
    'x-default': path,
  };
}

/** The full <title> as rendered (the root layout template appends the brand). */
export function fullTitle(input: Pick<SeoInput, 'title' | 'absoluteTitle'>): string {
  return input.absoluteTitle ? input.title : `${input.title} · ${SITE.name}`;
}

/** The site-wide generated OG image (app/opengraph-image.tsx). */
export const DEFAULT_OG_IMAGE = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: `${SITE.name}: ${SITE.category}`,
};

/**
 * Per-page metadata for an indexable public page: title, description,
 * canonical, Open Graph and Twitter card. A page-level `openGraph` object
 * replaces the parent's, so the site OG image is set explicitly; segments with
 * their own `opengraph-image` file (services, guides) pass `ownOgImage`. Paths are
 * resolved against `metadataBase` (SITE.url) in the root layout.
 */
export function buildMetadata(input: SeoInput): Metadata {
  const title = fullTitle(input);
  const locale = input.locale ?? DEFAULT_LOCALE;
  const url = localizedPath(input.path, locale);
  return {
    title: input.absoluteTitle ? { absolute: input.title } : input.title,
    description: input.description,
    alternates: { canonical: url, languages: languageAlternates(input.path) },
    robots: { index: true, follow: true },
    openGraph: {
      type: input.type ?? 'website',
      url,
      siteName: SITE.name,
      locale: OG_LOCALE[locale],
      alternateLocale: LOCALES.filter((l) => l !== locale).map((l) => OG_LOCALE[l]),
      title,
      description: input.description,
      ...(input.ownOgImage ? {} : { images: [DEFAULT_OG_IMAGE] }),
      ...(input.type === 'article'
        ? { publishedTime: input.publishedTime, modifiedTime: input.modifiedTime }
        : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: input.description,
      ...(input.ownOgImage ? {} : { images: [DEFAULT_OG_IMAGE] }),
    },
  };
}

export const metadataFor = (key: PageKey): Metadata => buildMetadata(PAGES[key]);
