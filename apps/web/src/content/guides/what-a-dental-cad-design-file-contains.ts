import type { Guide } from './types';

export const designFileGuide: Guide = {
  slug: 'what-a-dental-cad-design-file-contains',
  title: 'What a dental CAD design file contains (and what it leaves to you)',
  description:
    'What is inside a finished crown or appliance design file, why STL has no units or colour, what 3MF adds, and which steps stay with your printer or mill.',
  summary:
    'When you buy a design, you receive a file, not a restoration. Knowing what that file holds, and what it deliberately leaves to your printer or mill software, makes it easier to check a design and avoid surprises at the machine.',
  published: '2026-12-13',
  updated: '2026-12-13',
  minutes: 6,
  services: ['crown-and-bridge-design', 'implant-crown-and-custom-abutment-design'],
  keywords: {
    primary: 'dental CAD design file',
    secondary: [
      'crown design STL file',
      'what is in a dental STL',
      'dental 3MF file',
      'print-ready crown file',
    ],
  },
  body: [
    { type: 'h2', id: 'a-mesh', text: 'A design is a closed surface mesh' },
    {
      type: 'p',
      text: 'A finished crown, splint or guide is delivered as a mesh: a closed surface made of many small triangles. The mesh describes the outer anatomy and the inner fitting surface (the intaglio). Settings you asked for, such as cement gap, minimum thickness and contact strength, are already built into that geometry. There are no editable “settings” left in the file.',
    },
    {
      type: 'ul',
      items: [
        '**One object per restoration or part.** A bridge is one connected object; a custom abutment and its crown are separate objects.',
        '**Watertight.** A printable file has no holes or loose triangles. If your slicer reports errors, tell the designer rather than repairing it yourself.',
        '**Positioned in the patient’s scan coordinates,** so it lines up with the arch scans you sent.',
      ],
    },

    { type: 'h2', id: 'formats', text: 'File formats and what they carry' },
    {
      type: 'table',
      caption: 'Design file formats',
      head: ['Format', 'Units', 'Notes'],
      rows: [
        [
          'STL',
          'Not stored; dental software assumes millimetres',
          'Universal. Geometry only, no colour.',
        ],
        ['3MF', 'Stored in the file', 'Can hold several objects and colour in one file.'],
        [
          'PLY / OBJ',
          'Not reliably stored',
          'Mostly used for scans with colour, less for designs.',
        ],
      ],
    },
    {
      type: 'p',
      text: 'Because STL does not record units, a crown that opens tiny or huge in your printer software has usually been read in the wrong unit. Dental files are in millimetres.',
    },

    { type: 'h2', id: 'left-to-you', text: 'What the design file leaves to you' },
    {
      type: 'p',
      text: 'A design file is machine-neutral. The steps that depend on your machine and material happen afterwards, in your printer or mill software:',
    },
    {
      type: 'ul',
      items: [
        '**Printing:** orientation on the build plate, supports, nesting and resin-specific settings.',
        '**Milling:** placing the design in the blank, sprues or connectors, and toolpaths.',
        '**Finishing:** removing supports, curing or sintering, staining, glazing and polishing.',
      ],
    },
    {
      type: 'p',
      text: 'This is why one design can go to any printer or mill, and why we deliver design files only. Manufacturing, finishing and fitting stay with your clinic or lab.',
    },

    { type: 'h2', id: 'checking', text: 'How to check a design before you approve it' },
    {
      type: 'ol',
      items: [
        'Look at the margin all the way round: the design should meet the prepared margin with no gap or overhang.',
        'Check contacts and occlusion against the opposing scan.',
        'Check minimum thickness for your material.',
        'For implant work, check the screw channel position and emergence.',
      ],
    },
    {
      type: 'p',
      text: 'Our 3D preview lets you do these checks in a browser, and you can pin a comment on the model to ask for a change. The preview is view-only and the files are released only after you approve. See [how it works](/how-it-works).',
    },

    { type: 'h2', id: 'naming', text: 'File names' },
    {
      type: 'p',
      text: 'Delivered files are named with your case reference, tooth numbers, design type and version, so a revised design never overwrites the one you already printed.',
    },
  ],
};
