/**
 * Public service pages, one per design family. Each maps to case types in the
 * admin catalogue (packages/shared/src/seed/case-types.ts). A page is only
 * served while at least one of its case types is enabled in the live catalogue
 * (GET /v1/public/catalog), so the site never advertises a design we don't take.
 *
 * Copy rules: we deliver design files, never physical restorations; no
 * invented numbers; prices come live from the API, never from this file.
 */
import type { Locale } from '@/lib/i18n/config';
import { services as arServices } from './services-i18n/ar';
import { services as frServices } from './services-i18n/fr';
import { services as ruServices } from './services-i18n/ru';
import type { ServiceTranslations } from './services-i18n/types';

export interface ServiceFaq {
  q: string;
  a: string;
}

export interface ServiceContent {
  slug: string;
  /** Case-type codes from the catalogue that this page sells. */
  caseTypeCodes: string[];
  /** Page H1 and Service name. */
  name: string;
  /** Short label for nav, cards and breadcrumbs. */
  shortName: string;
  /** <title> (brand is appended by the layout template). Keep under ~60 characters with the brand. */
  title: string;
  /** Meta description, 120–160 characters. */
  description: string;
  /** schema.org Service `serviceType`. */
  serviceType: string;
  intro: string;
  /** What we design, in plain words. */
  scope: string[];
  /** What to send. */
  inputs: string[];
  /** What comes back. */
  outputs: string[];
  /** Honest limits and notes (regulatory, availability). */
  notes: string[];
  faqs: ServiceFaq[];
  /** Guide slugs to cross-link. */
  guides: string[];
  /** Keyword targets (docs/SEO.md); not rendered. */
  keywords: { primary: string; secondary: string[] };
}

const COMMON_OUTPUTS = [
  'Design files in open formats (STL by default; PLY, OBJ or 3MF on request) ready for your printer, mill or CAM software',
  'A protected, view-only 3D preview to check before anything is released',
  'Files named with your case reference, tooth numbers and version',
];

export const SERVICES: ServiceContent[] = [
  {
    slug: 'crown-and-bridge-design',
    caseTypeCodes: ['CROWN', 'BRIDGE_UNIT'],
    name: 'Crown and bridge design',
    shortName: 'Crowns and bridges',
    title: 'Crown and bridge design service (outsourced CAD)',
    description:
      'Outsourced crown and bridge CAD design from your intraoral scan. Check a 3D preview, approve, then download a print- or mill-ready STL.',
    serviceType: 'Dental crown and bridge CAD design',
    intro:
      'Send the prepared arch, the opposing arch and a bite scan with your prescription. A designer builds anatomic or full-contour crowns and bridges to your margins, contacts and occlusion, and you approve the result in a 3D preview before you pay.',
    scope: [
      'Single crowns, anterior and posterior, full-contour or anatomic',
      'Bridges of three units or more on consecutive teeth',
      'Cement gap, contact and occlusal settings taken from your prescription',
    ],
    inputs: [
      'Prepared arch scan (STL, PLY or OBJ, or a ZIP of them)',
      'Opposing arch scan',
      'Bite registration scan',
      'Prescription: tooth numbers, material, shade and any margin or contact notes',
    ],
    outputs: COMMON_OUTPUTS,
    notes: [
      'We deliver design files only. Printing, milling, finishing and fitting stay with your clinic or lab.',
      'The prescribing clinician remains clinically responsible and approves every design before release.',
    ],
    faqs: [
      {
        q: 'Can you design to my material and cement gap?',
        a: 'Yes. Put the material and any cement-gap or minimum-thickness preference in the prescription. If something is missing or unclear, the designer asks before starting, and the turnaround clock pauses until you answer.',
      },
      {
        q: 'How is a bridge priced?',
        a: 'Bridges are priced per unit, with a minimum of three consecutive units. The pricing page shows the live list price for a three-unit bridge at each turnaround tier.',
      },
    ],
    guides: [
      'export-stl-from-intraoral-scanner',
      'crown-and-bridge-design-prescription-checklist',
      'what-a-dental-cad-design-file-contains',
    ],
    keywords: {
      primary: 'crown and bridge design service',
      secondary: [
        'outsourced crown design',
        'dental crown CAD design',
        'remote crown design',
        'crown design STL',
      ],
    },
  },
  {
    slug: 'inlay-onlay-and-veneer-design',
    caseTypeCodes: ['INLAY_ONLAY', 'VENEER'],
    name: 'Inlay, onlay and veneer design',
    shortName: 'Inlays, onlays and veneers',
    title: 'Inlay, onlay and veneer design service',
    description:
      'Remote CAD design of inlays, onlays and veneers from your intraoral scans and photos. Approve a 3D preview, then download print- or mill-ready files.',
    serviceType: 'Dental inlay, onlay and veneer CAD design',
    intro:
      'Partial-coverage and aesthetic restorations need careful margins and, for veneers, attention to the smile. Send the scans with your prescription, add photos for veneers, and approve the design in a 3D preview.',
    scope: [
      'Inlays and onlays on prepared teeth',
      'Veneers, single or in sets, guided by your photos and shade notes',
    ],
    inputs: [
      'Prepared arch, opposing arch and bite scans',
      'Prescription with tooth numbers, material and shade',
      'For veneers: smile photos are optional but help',
    ],
    outputs: COMMON_OUTPUTS,
    notes: [
      'We deliver design files only; you or your lab manufacture and fit the restoration.',
      'The prescribing clinician approves every design before release.',
    ],
    faqs: [
      {
        q: 'Do you need photos for veneers?',
        a: 'They are optional, but a full-smile photo and a retracted photo make it much easier to match the midline, length and shape you want.',
      },
    ],
    guides: ['export-stl-from-intraoral-scanner', 'what-a-dental-cad-design-file-contains'],
    keywords: {
      primary: 'veneer design service',
      secondary: ['inlay onlay design', 'dental veneer CAD design', 'outsourced veneer design'],
    },
  },
  {
    slug: 'implant-crown-and-custom-abutment-design',
    caseTypeCodes: ['IMPLANT_CROWN', 'CUSTOM_ABUTMENT'],
    name: 'Implant crown and custom abutment design',
    shortName: 'Implant crowns and abutments',
    title: 'Implant crown and custom abutment design service',
    description:
      'Screw-retained implant crown design on stock Ti-bases, and custom abutment plus crown design, from scans with a scan body. Approve, then download.',
    serviceType: 'Dental implant crown and custom abutment CAD design',
    intro:
      'Scan the arch with the scan body in place and tell us the implant system and Ti-base. We design a screw-retained crown on a stock Ti-base, or a custom abutment with its crown, and you approve both in a 3D preview.',
    scope: ['Screw-retained implant crowns on stock titanium bases', 'Custom abutment plus crown'],
    inputs: [
      'Arch scan with the scan body in place',
      'Opposing arch and bite scans',
      'Prescription naming the implant system, platform and Ti-base',
    ],
    outputs: COMMON_OUTPUTS,
    notes: [
      'Custom abutments may be regulated medical devices in some countries. Availability depends on where your practice is; the case form only offers what is available to you.',
      'We deliver design files only. Manufacturing and component sourcing stay with you or your lab.',
    ],
    faqs: [
      {
        q: 'Which implant systems do you support?',
        a: 'Tell us the system, platform and Ti-base in the prescription. If we do not have a matching library, we tell you before any work starts.',
      },
    ],
    guides: ['export-stl-from-intraoral-scanner', 'what-a-dental-cad-design-file-contains'],
    keywords: {
      primary: 'implant crown design service',
      secondary: ['custom abutment design', 'Ti-base crown design', 'screw-retained crown design'],
    },
  },
  {
    slug: 'surgical-guide-design',
    caseTypeCodes: ['SURGICAL_GUIDE'],
    name: 'Surgical guide design and implant planning',
    shortName: 'Surgical guides',
    title: 'Surgical guide design and implant planning service',
    description:
      'Implant surgical guide design, including planning, from your CBCT (DICOM) and arch scans. Review the plan and the guide in 3D, then download the file.',
    serviceType: 'Dental implant surgical guide design and planning',
    intro:
      'Send the CBCT as a DICOM folder or ZIP with the arch scans. We merge them, propose implant positions for your review, and design a printable guide once you agree the plan.',
    scope: [
      'Implant position planning from CBCT and surface scans, for your approval',
      'Tooth-supported printable surgical guide design',
    ],
    inputs: [
      'CBCT as a DICOM folder or ZIP',
      'Arch scan(s)',
      'Prescription with implant sites, the planned system and sleeve or drill-kit details',
    ],
    outputs: COMMON_OUTPUTS,
    notes: [
      'DICOM data is de-identified before it is shared with the design team.',
      'The surgeon reviews and is responsible for the plan. We deliver design files only.',
    ],
    faqs: [
      {
        q: 'Do you include planning?',
        a: 'Yes. Surgical guide design includes a proposed implant plan that you review and approve before the guide is finalised.',
      },
    ],
    guides: ['export-stl-from-intraoral-scanner', 'what-a-dental-cad-design-file-contains'],
    keywords: {
      primary: 'surgical guide design service',
      secondary: [
        'implant planning service',
        'dental surgical guide design',
        'guided surgery design outsourcing',
      ],
    },
  },
  {
    slug: 'night-guard-and-splint-design',
    caseTypeCodes: ['NIGHT_GUARD'],
    name: 'Night guard and occlusal splint design',
    shortName: 'Night guards and splints',
    title: 'Night guard and occlusal splint design service',
    description:
      'Outsourced night guard and occlusal splint design from arch and bite scans, priced per arch. Preview in 3D, approve, download a printable file.',
    serviceType: 'Dental night guard and occlusal splint CAD design',
    intro:
      'Night guards and splints are some of the most printed appliances in clinics. Send both arches and a bite scan, tell us the thickness and coverage you want, and download a printable file once you approve it.',
    scope: [
      'Hard night guards and occlusal splints, upper or lower',
      'Thickness, coverage and contact preferences from your prescription',
    ],
    inputs: [
      'Arch scans (upper and lower)',
      'Bite scan, ideally at the opening you want',
      'Prescription with arch, thickness and design preferences',
    ],
    outputs: COMMON_OUTPUTS,
    notes: ['We deliver the design file; printing and finishing stay with you.'],
    faqs: [
      {
        q: 'Is a night guard priced per arch?',
        a: 'Yes. Night guards and splints are priced per arch. See the pricing page for the live list price at each turnaround tier.',
      },
    ],
    guides: ['export-stl-from-intraoral-scanner', 'what-a-dental-cad-design-file-contains'],
    keywords: {
      primary: 'night guard design service',
      secondary: ['occlusal splint design', 'bite splint design', 'night guard STL'],
    },
  },
  {
    slug: 'denture-design',
    caseTypeCodes: ['DENTURE_ARCH'],
    name: 'Digital complete denture design',
    shortName: 'Dentures',
    title: 'Digital complete denture design service',
    description:
      'Digital complete denture design per arch from your scans and bite records. Review the setup in 3D, approve, and download files for printing or milling.',
    serviceType: 'Digital complete denture CAD design',
    intro:
      'Send the edentulous arch scans with a bite record and any photos. We design the base and tooth setup per arch, and you review the setup in 3D before release.',
    scope: ['Complete dentures, designed per arch'],
    inputs: [
      'Arch scans',
      'Bite record scan',
      'Photos (optional) and a prescription with tooth mould and shade preferences',
    ],
    outputs: COMMON_OUTPUTS,
    notes: [
      'Denture design is offered at Standard and Express turnaround only.',
      'We deliver design files only.',
    ],
    faqs: [
      {
        q: 'Can I get a denture design on Rush?',
        a: 'No. Dentures need more design time, so they are offered at Standard and Express turnaround only.',
      },
    ],
    guides: ['export-stl-from-intraoral-scanner', 'what-a-dental-cad-design-file-contains'],
    keywords: {
      primary: 'digital denture design service',
      secondary: ['denture CAD design', 'outsourced denture design', 'printed denture design'],
    },
  },
  {
    slug: 'clear-aligner-setup',
    caseTypeCodes: ['ALIGNER_CASE'],
    name: 'Clear aligner setup and staging',
    shortName: 'Clear aligner setups',
    title: 'Clear aligner setup and staging service',
    description:
      'Clear aligner treatment setup and staging from your arch scans, priced per case. Review the planned movement in 3D, approve, and download the models.',
    serviceType: 'Clear aligner treatment setup and staging',
    intro:
      'Send both arches, a bite scan and photos with your treatment goals. We produce a setup and staged models for your review. You approve the plan before anything is released.',
    scope: ['Tooth movement setup and staging into printable models'],
    inputs: [
      'Upper and lower arch scans and a bite scan',
      'Photos (optional) and a prescription describing the treatment goals',
    ],
    outputs: [
      'Staged models as files for printing aligner moulds',
      'A protected, view-only 3D preview of the plan',
    ],
    notes: [
      'The treating clinician sets the goals and approves the plan; we do not diagnose.',
      'Offered at Standard and Express turnaround only.',
    ],
    faqs: [
      {
        q: 'Do you diagnose or prescribe treatment?',
        a: 'No. You set the treatment goals; we design a setup to them for your review and approval.',
      },
    ],
    guides: ['export-stl-from-intraoral-scanner', 'what-a-dental-cad-design-file-contains'],
    keywords: {
      primary: 'clear aligner setup service',
      secondary: ['aligner staging service', 'outsourced aligner design', 'ortho setup service'],
    },
  },
  {
    slug: 'smile-design',
    caseTypeCodes: ['SMILE_DESIGN'],
    name: 'Digital smile design and mock-up',
    shortName: 'Smile design',
    title: 'Digital smile design and mock-up service',
    description:
      'Digital smile design and printable mock-up from your arch scan and smile photos. Review it in 3D with your patient plan, then download the files.',
    serviceType: 'Digital smile design and mock-up',
    intro:
      'Send an arch scan and smile photos. We design a wax-up style mock-up you can print for a try-in or use to plan veneers and crowns.',
    scope: ['Diagnostic wax-up style smile design for a printable mock-up'],
    inputs: [
      'Arch scan(s)',
      'Smile photos (required)',
      'Prescription with the goals for the smile',
    ],
    outputs: COMMON_OUTPUTS,
    notes: ['We deliver design files only.'],
    faqs: [
      {
        q: 'Which photos do you need?',
        a: 'At least a full-face smile and a retracted front view. More angles help match the face.',
      },
    ],
    guides: ['export-stl-from-intraoral-scanner', 'what-a-dental-cad-design-file-contains'],
    keywords: {
      primary: 'digital smile design service',
      secondary: ['smile design mock-up', 'digital wax-up service'],
    },
  },
];

export const serviceBySlug = (slug: string) => SERVICES.find((s) => s.slug === slug);

/** The service page for a catalogue case type, if any. */
export const serviceForCaseType = (code: string) =>
  SERVICES.find((s) => s.caseTypeCodes.includes(code));

/**
 * Service pages in the visitor's language. English is the source above;
 * other languages overlay the translatable fields per slug
 * (content/services-i18n/<locale>.ts), falling back to English per service.
 */
const SERVICE_TRANSLATIONS: Record<Exclude<Locale, 'en'>, ServiceTranslations> = {
  ar: arServices,
  fr: frServices,
  ru: ruServices,
};

export function servicesFor(locale: Locale): ServiceContent[] {
  if (locale === 'en') return SERVICES;
  const t = SERVICE_TRANSLATIONS[locale];
  return SERVICES.map((s) => (t[s.slug] ? { ...s, ...t[s.slug] } : s));
}

export const serviceBySlugIn = (locale: Locale, slug: string) =>
  servicesFor(locale).find((s) => s.slug === slug);
