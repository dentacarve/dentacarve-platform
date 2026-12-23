import type { Metadata } from 'next';
import { getI18n } from '../i18n/server';
import { buildMetadata, type SeoInput } from './metadata';
import { type PageKey, PAGES } from './pages';

/**
 * Metadata for a registered public page in the visitor's language: localized
 * title and description (marketing.meta), per-language canonical, og:locale
 * and hreflang alternates. Use as `export const generateMetadata = () => localizedMetadata('pricing')`.
 */
export async function localizedMetadata(key: PageKey): Promise<Metadata> {
  const { locale, m } = await getI18n();
  const t = m.marketing.meta[key];
  return buildMetadata({ ...PAGES[key], title: t.title, description: t.description, locale });
}

/** Dynamic pages (services, guides): pass the already-localized text. */
export async function localizedBuildMetadata(input: Omit<SeoInput, 'locale'>): Promise<Metadata> {
  const { locale } = await getI18n();
  return buildMetadata({ ...input, locale });
}
