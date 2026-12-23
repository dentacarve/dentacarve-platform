import type { Guide } from './types';

export const exportStlGuide: Guide = {
  slug: 'export-stl-from-intraoral-scanner',
  title: 'How to export an STL from your intraoral scanner for outsourced design',
  description:
    'Which scans an outsourced dental designer needs, STL vs PLY vs OBJ, where the export option usually lives in common scanner software, and a pre-send checklist.',
  summary:
    'An outsourced designer can only work with what you send. This guide covers which scans to capture, which open file format to export, where the export option usually sits in common scanner software, and what to check before you upload.',
  published: '2026-12-13',
  updated: '2026-12-13',
  minutes: 7,
  services: ['crown-and-bridge-design', 'night-guard-and-splint-design', 'surgical-guide-design'],
  keywords: {
    primary: 'export STL from intraoral scanner',
    secondary: [
      'intraoral scan STL export',
      'send scan to dental lab',
      'STL vs PLY dental scan',
      'open format export intraoral scanner',
    ],
  },
  body: [
    { type: 'h2', id: 'what-to-send', text: 'What the designer needs' },
    {
      type: 'p',
      text: 'A design is built on the surface scan, not on an x-ray. For a crown, bridge, inlay, onlay or veneer, send three scans and a prescription:',
    },
    {
      type: 'ul',
      items: [
        '**Prepared arch**: the arch with the preparation, with the whole margin visible.',
        '**Opposing arch**: so the designer can set occlusion and clearance.',
        '**Bite registration**: the buccal bite scan that relates the two arches.',
        '**Prescription**: tooth numbers, restoration type, material, shade and any notes on margins, contacts or occlusion.',
      ],
    },
    {
      type: 'p',
      text: 'Night guards, dentures and aligner setups need both full arches and a bite. Implant crowns need the arch scanned with the scan body in place. Surgical guides also need a CBCT exported as DICOM. Each [service page](/services) lists exactly what that design type needs.',
    },

    { type: 'h2', id: 'which-format', text: 'STL, PLY or OBJ: which format to export' },
    {
      type: 'p',
      text: 'All three are open mesh formats that any dental CAD software can read. The practical difference is colour.',
    },
    {
      type: 'table',
      caption: 'Common open scan formats',
      head: ['Format', 'Carries colour?', 'When to use it'],
      rows: [
        ['STL', 'No, geometry only', 'The safe default. Every CAD and CAM program reads it.'],
        [
          'PLY',
          'Yes, usually per vertex',
          'Helpful when the margin is easier to read in colour (gingiva vs tooth).',
        ],
        ['OBJ', 'Yes, with a texture file', 'Fine too; keep the texture files with the OBJ.'],
      ],
    },
    {
      type: 'p',
      text: 'If your software offers PLY with colour, it is a good choice for crown and bridge work. If in doubt, export STL. Put the files for one case in one ZIP so nothing gets separated.',
    },

    { type: 'h2', id: 'where-is-export', text: 'Where the export option usually is' },
    {
      type: 'note',
      text: 'Menu names change between software versions, and some systems need an open-format export option or licence switched on. If the steps below do not match your screen, search your scanner vendor’s help centre for “export STL”.',
    },
    { type: 'h3', text: '3Shape TRIOS' },
    {
      type: 'p',
      text: 'Completed TRIOS cases are stored in 3Shape’s own format by default. 3Shape software can export the scans in open formats such as STL or coloured PLY from the case; on some installations the open-format export has to be enabled first.',
    },
    { type: 'h3', text: 'Medit' },
    {
      type: 'p',
      text: 'In Medit Link, a completed case can be exported as STL, PLY or OBJ from the case’s export option. Medit Link can also create a share link for a case.',
    },
    { type: 'h3', text: 'iTero' },
    {
      type: 'p',
      text: 'iTero orders can be exported in open formats from the iTero software or the MyiTero portal, using the export option on the order.',
    },
    { type: 'h3', text: 'DEXIS and Carestream' },
    {
      type: 'p',
      text: 'The scanning software can export STL or PLY. The cloud services can also produce a download link for a case.',
    },
    {
      type: 'p',
      text: 'Whatever your scanner, you can upload the exported files directly, or paste a share or download link (for example from your scanner cloud, Dropbox or Google Drive). See [compatible scanners and file formats](/scanners-and-file-formats) for what is a direct integration and what is file or link import today.',
    },

    { type: 'h2', id: 'checklist', text: 'Check before you send' },
    {
      type: 'ol',
      items: [
        'The whole margin is captured and clear of blood, saliva and retraction cord.',
        'No holes on the preparation, the adjacent contacts or the opposing cusps.',
        'The bite scan was taken on both sides and the arches sit together without overlap.',
        'Each arch is its own file, named so it is clear which is which (upper, lower, prep).',
        'There is no patient name in the file names. Use your own reference instead.',
        'The prescription matches the scans: same tooth numbers, same arch.',
      ],
    },
    {
      type: 'p',
      text: 'Missing or unclear information is the most common reason a case is put on hold. A short prescription that answers the obvious questions saves a round trip; our [crown and bridge prescription checklist](/guides/crown-and-bridge-design-prescription-checklist) covers what to include.',
    },

    { type: 'h2', id: 'privacy', text: 'Patient privacy' },
    {
      type: 'p',
      text: 'Scanner exports often put the patient’s name in the file or folder name. Rename before you upload, or use your practice’s case reference. Our upload also de-identifies file names, but it is better if the name never leaves your computer. More on how we handle files on the [security and privacy](/security-and-privacy) page.',
    },
  ],
};
