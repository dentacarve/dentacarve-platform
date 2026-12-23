import { SITE } from '../site';

/**
 * Registry of the static public pages: path, title, description and sitemap
 * hints. Pages read their metadata from here (metadataFor), and the sitemap,
 * breadcrumbs and the uniqueness test all use the same list, so a new page
 * cannot ship without a title, a description and a canonical.
 *
 * Dynamic pages (/services/[slug], /guides/[slug]) take theirs from
 * src/content/services.ts and src/content/guides.
 */
export interface PublicPage {
  path: string;
  /** Title without the brand (the root template appends it) unless `absoluteTitle`. */
  title: string;
  absoluteTitle?: boolean;
  /** 120–160 characters. */
  description: string;
  /** Short label for breadcrumbs and nav. */
  label: string;
  changeFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  priority: number;
  /** Bump when the page content changes materially (sitemap lastModified). */
  updated: string;
}

export const PAGES = {
  home: {
    path: '/',
    title: `${SITE.name}: outsourced dental CAD design for labs and clinics`,
    absoluteTitle: true,
    description:
      'Remote dental CAD design for labs and clinics. Upload an intraoral scan, approve a protected 3D preview, then download a print- or mill-ready design file.',
    label: 'Home',
    changeFrequency: 'weekly',
    priority: 1,
    updated: '2026-12-13',
  },
  services: {
    path: '/services',
    title: 'Dental CAD design services',
    description:
      'Crowns, bridges, implant crowns, abutments, surgical guides, night guards, dentures, aligner setups and smile design, designed remotely from your scans.',
    label: 'Services',
    changeFrequency: 'weekly',
    priority: 0.9,
    updated: '2026-12-13',
  },
  howItWorks: {
    path: '/how-it-works',
    title: 'How outsourced dental design works',
    description:
      'Upload your scans, a designer builds the design, you check it in a protected 3D preview, approve and pay, then download print- or mill-ready files.',
    label: 'How it works',
    changeFrequency: 'monthly',
    priority: 0.8,
    updated: '2026-12-13',
  },
  pricing: {
    path: '/pricing',
    title: 'Pricing and turnaround times',
    description:
      'Live list prices per design type in rupees and US dollars, Standard, Express and Rush turnaround tiers, and prepaid credit plans for clinics and labs.',
    label: 'Pricing',
    changeFrequency: 'weekly',
    priority: 0.9,
    updated: '2026-12-13',
  },
  labs: {
    path: '/for-dental-labs',
    title: 'Outsourced CAD design for dental labs',
    description:
      'Overflow and outsourced CAD design for dental labs: send scans from any scanner, get files back on a turnaround you choose, and prepay with lab credit plans.',
    label: 'For dental labs',
    changeFrequency: 'monthly',
    priority: 0.8,
    updated: '2026-12-13',
  },
  clinics: {
    path: '/for-clinics',
    title: 'Crown and appliance design for clinics that print',
    description:
      'For clinics with an in-office printer or mill: send a scan, approve the design in a 3D preview, and download a file ready for your own machine.',
    label: 'For clinics',
    changeFrequency: 'monthly',
    priority: 0.8,
    updated: '2026-12-13',
  },
  scanners: {
    path: '/scanners-and-file-formats',
    title: 'Compatible scanners and file formats',
    description:
      'Send STL, PLY, OBJ or DICOM from 3Shape TRIOS, Medit, iTero, DEXIS and other scanners by upload or share link. What is integrated today and what is not.',
    label: 'Scanners and file formats',
    changeFrequency: 'monthly',
    priority: 0.7,
    updated: '2026-12-13',
  },
  security: {
    path: '/security-and-privacy',
    title: 'Security and patient data privacy',
    description:
      'How scans and patient-related data are protected: private storage, short-lived download links, field encryption, access logs, retention and your rights.',
    label: 'Security and privacy',
    changeFrequency: 'monthly',
    priority: 0.6,
    updated: '2026-12-13',
  },
  faq: {
    path: '/faq',
    title: 'Frequently asked questions',
    description:
      'Answers about scanners and file types, turnaround, revisions, payment after approval, patient data and clinical responsibility for outsourced dental design.',
    label: 'FAQ',
    changeFrequency: 'monthly',
    priority: 0.7,
    updated: '2026-12-13',
  },
  contact: {
    path: '/contact',
    title: 'Contact us',
    description: `Questions about outsourced dental design, pricing or a lab account? Email the ${SITE.name} team, or create an account and send your first case.`,
    label: 'Contact',
    changeFrequency: 'yearly',
    priority: 0.5,
    updated: '2026-12-13',
  },
  guides: {
    path: '/guides',
    title: 'Guides for outsourced dental CAD design',
    description:
      'Practical guides for clinics and labs: exporting scans from your intraoral scanner, writing a design prescription and checking a design file.',
    label: 'Guides',
    changeFrequency: 'weekly',
    priority: 0.7,
    updated: '2026-12-13',
  },
  privacy: {
    path: '/privacy',
    title: 'Privacy policy',
    description: `How ${SITE.name} collects, uses and keeps personal data and patient-related data, and how to exercise your rights. Draft pending legal review.`,
    label: 'Privacy',
    changeFrequency: 'yearly',
    priority: 0.3,
    updated: '2026-12-12',
  },
  terms: {
    path: '/terms',
    title: 'Terms of service',
    description: `The terms for using ${SITE.name} as a clinic, lab or practitioner, including design approval, payment and responsibilities. Draft pending legal review.`,
    label: 'Terms',
    changeFrequency: 'yearly',
    priority: 0.3,
    updated: '2026-12-12',
  },
  deleteAccount: {
    path: '/delete-account',
    title: 'Delete your account',
    description: `How to delete your ${SITE.name} account, the grace period, and which data is deleted or kept, with or without opening the app.`,
    label: 'Delete account',
    changeFrequency: 'yearly',
    priority: 0.2,
    updated: '2026-12-12',
  },
} satisfies Record<string, PublicPage>;

export type PageKey = keyof typeof PAGES;

export const PUBLIC_PAGES: PublicPage[] = Object.values(PAGES);
