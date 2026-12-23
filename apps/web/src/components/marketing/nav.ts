import type { Messages } from '@/lib/i18n/messages';
import { PAGES } from '@/lib/seo/pages';

type NavKey = keyof Messages['common']['nav'];

/** Primary marketing navigation (header and footer). Labels are common.nav keys. */
export const PRIMARY_NAV = [
  { href: PAGES.services.path, key: 'services' },
  { href: PAGES.howItWorks.path, key: 'howItWorks' },
  { href: PAGES.pricing.path, key: 'pricing' },
  { href: PAGES.labs.path, key: 'forLabs' },
  { href: PAGES.clinics.path, key: 'forClinics' },
  { href: PAGES.guides.path, key: 'guides' },
  { href: '/help', key: 'help' },
] as const satisfies readonly { href: string; key: NavKey }[];

export const COMPANY_NAV = [
  { href: PAGES.labs.path, key: 'forDentalLabs' },
  { href: PAGES.clinics.path, key: 'forClinics' },
  { href: PAGES.howItWorks.path, key: 'howItWorks' },
  { href: PAGES.pricing.path, key: 'pricing' },
  { href: PAGES.scanners.path, key: 'scanners' },
  { href: PAGES.security.path, key: 'security' },
  { href: PAGES.faq.path, key: 'faq' },
  { href: PAGES.guides.path, key: 'guides' },
  { href: '/help', key: 'help' },
  { href: PAGES.contact.path, key: 'contact' },
] as const satisfies readonly { href: string; key: NavKey }[];

export const LEGAL_NAV = [
  { href: PAGES.privacy.path, key: 'privacy' },
  { href: PAGES.terms.path, key: 'terms' },
  { href: PAGES.deleteAccount.path, key: 'deleteAccount' },
] as const satisfies readonly { href: string; key: NavKey }[];
