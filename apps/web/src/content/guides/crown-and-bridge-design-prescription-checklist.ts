import type { Guide } from './types';

export const prescriptionGuide: Guide = {
  slug: 'crown-and-bridge-design-prescription-checklist',
  title: 'Crown and bridge prescription checklist for outsourced design',
  description:
    'What to write on a crown or bridge prescription for an outsourced designer: numbering, material, margins, contacts, occlusion, pontics and connectors.',
  summary:
    'A designer works from your scans and your prescription, nothing else. This checklist lists what to include for crowns and bridges so the first design matches what you had in mind.',
  published: '2026-12-13',
  updated: '2026-12-13',
  minutes: 5,
  services: ['crown-and-bridge-design', 'inlay-onlay-and-veneer-design'],
  keywords: {
    primary: 'crown and bridge prescription',
    secondary: ['dental lab prescription checklist', 'crown design instructions', 'Rx for crown'],
  },
  body: [
    { type: 'h2', id: 'basics', text: 'The basics' },
    {
      type: 'ul',
      items: [
        '**Tooth numbers, and which system.** FDI (11–48) or Universal (1–32). Saying which avoids a wrong-tooth design.',
        '**Restoration type:** full-contour crown, coping, inlay, onlay, veneer or bridge.',
        '**Material,** because it sets minimum thickness and connector size: for example zirconia, lithium disilicate, a printable permanent resin or PMMA.',
        '**Manufacturing method:** printing or milling, and the machine or resin if you know it.',
        '**Shade,** if the design should take it into account.',
      ],
    },

    { type: 'h2', id: 'fit', text: 'Fit and margins' },
    {
      type: 'ul',
      items: [
        '**Cement gap** if you have a preferred value for your material and cement.',
        '**Margin notes,** for example where the margin is subgingival or hard to read on the scan.',
      ],
    },

    { type: 'h2', id: 'contacts-occlusion', text: 'Contacts and occlusion' },
    {
      type: 'ul',
      items: [
        '**Proximal contacts:** normal, light or heavy.',
        '**Occlusion:** in contact, light contact or out of occlusion, and any clearance you want.',
        '**Anatomy:** match the contralateral tooth, or follow a particular style.',
      ],
    },

    { type: 'h2', id: 'bridges', text: 'For bridges' },
    {
      type: 'ul',
      items: [
        '**Abutments and pontics:** which teeth are which.',
        '**Pontic design:** for example ovate, modified ridge lap or sanitary.',
        '**Connector size,** if you need a minimum for your material.',
      ],
    },

    { type: 'h2', id: 'tips', text: 'Tips that save a round trip' },
    {
      type: 'ol',
      items: [
        'If the scan has a problem you already know about, say so. The designer can work around it or ask for a rescan straight away.',
        'Use your own case reference, not the patient’s name.',
        'Choose the turnaround you actually need. The clock starts when the scans and prescription are complete, and pauses while the designer waits for an answer.',
      ],
    },
    {
      type: 'p',
      text: 'Ready to send one? See the [crown and bridge design](/services/crown-and-bridge-design) service, the scan export steps in our [STL export guide](/guides/export-stl-from-intraoral-scanner), and live prices on the [pricing page](/pricing).',
    },
  ],
};
