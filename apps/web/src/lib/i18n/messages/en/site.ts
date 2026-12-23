/**
 * Public pages beyond home / how it works / pricing: services, audience pages,
 * scanners, security, FAQ, contact, guides, legal, account deletion, 404, errors.
 * `{link}`-style slots are filled with React nodes (components/marketing/rich-template.tsx).
 */
export const site = {
  services: {
    eyebrow: 'Services',
    title: 'Dental CAD design services',
    lead: 'Remote design for fixed, implant, removable, surgical, ortho and aesthetic cases. You send scans and a prescription; we return design files for your printer, mill or lab.',
    seeAllPrices: 'See all prices',
    chooseTitle: 'Choose a design type',
    chooseIntro:
      'Every design is checked in a protected 3D preview before you approve and pay. Not sure what to send? Start with the {link}.',
    stlGuide: 'STL export guide',
    notTitle: 'What we don’t do',
    notItems: [
      'We do not print, mill or ship physical restorations or appliances.',
      'We do not diagnose or prescribe; the treating clinician sets the plan.',
      'We cannot design from 2D x-rays alone: designs need 3D scans.',
      'Some design types are not offered in every country.',
    ],
  },
  serviceDetail: {
    eyebrow: 'Design service',
    allPrices: 'All prices',
    scopeTitle: 'What we design',
    included: 'Included',
    whatToSend: 'What to send',
    whatYouGet: 'What you get back',
    priceTitle: 'Price and turnaround',
    tableCaption: 'List prices by turnaround tier',
    design: 'Design',
    unitsMin: '{units} units (minimum)',
    notOffered: 'Not offered',
    offline:
      'Live prices are unavailable right now. You always see the quote before you submit a case.',
    listNote:
      'List prices before tax. Your quote at upload is the price you pay; plans and account terms can lower it.',
    plansLink: 'Plans and credits',
    notesTitle: 'Good to know',
    faqTitle: 'Questions about {service}',
    relatedTitle: 'Related',
    guides: 'Guides',
    scanners: 'Compatible scanners and file formats',
    otherServices: 'Other services',
    allServices: 'All services',
  },
  audience: {
    whyTitle: 'Why it works for you',
    fitTitle: 'A good fit if',
    designTypes: 'Design types',
    plansTitle: 'Plans to match your volume',
    plansIntro: 'Or pay per case with no plan. {link}.',
    compareAll: 'Compare all plans',
    creditsAMonth: '{credits} credits a month',
    questions: 'Questions',
  },
  clinics: {
    eyebrow: 'For clinics',
    title: 'Crown and appliance design for clinics that print',
    lead: 'You own a printer or mill but not a CAD designer. Send the scan from any scanner, approve the design on your computer or phone, and print it on your own machine.',
    reasons: [
      {
        h: 'No CAD seat or training',
        b: 'You check the design in a browser-based 3D preview. No design software to buy or learn.',
      },
      {
        h: 'Any scanner, any printer',
        b: 'Upload STL, PLY or OBJ from any intraoral scanner. The file you get back works on any printer or mill that reads open formats.',
      },
      {
        h: 'Pay after you approve',
        b: 'Nothing is charged and nothing is released until you approve the design.',
      },
    ],
    fit: [
      'You have an in-office 3D printer or mill.',
      'You scan intraorally and want crowns, night guards or splints back the same day or the next.',
      'You prefer to approve the design yourself before it is made.',
    ],
    faqs: [
      {
        q: 'We do not have a printer or mill. Can you still help?',
        a: 'Not on our own: we deliver design files, not restorations. You need a printer, a mill or a lab that will manufacture from your file.',
      },
      {
        q: 'Can I approve designs on my phone?',
        a: 'Yes. Previews, approvals and payment alerts work in the web portal on your phone, and the mobile apps are on the way.',
      },
      {
        q: 'Who is responsible for the restoration?',
        a: 'You are, as the prescribing clinician. You review and approve every design before it is released.',
      },
    ],
  },
  labs: {
    eyebrow: 'For dental labs',
    title: 'Outsourced CAD design for dental labs',
    lead: 'When scans arrive faster than your CAD team can design them, send the overflow to us. Files come back in open formats on the turnaround you pick, ready for your printers and mills.',
    reasons: [
      {
        h: 'Capacity without hiring',
        b: 'Use us for overflow, for night and weekend cover, or for the design types your team does not do in-house.',
      },
      {
        h: 'Your machines, your materials',
        b: 'We deliver machine-neutral files. Nesting, supports, toolpaths and finishing stay in your workflow.',
      },
      {
        h: 'Review before release',
        b: 'Check every design in the 3D preview, ask for changes with a pinned comment, and release it only when it is right.',
      },
    ],
    fit: [
      'You receive intraoral scans from clinics and design in-house today.',
      'Your design queue spikes, or you lack a designer for implants, guides or dentures.',
      'You want predictable monthly cost with prepaid credits.',
    ],
    faqs: [
      {
        q: 'Can you follow our lab’s design presets?',
        a: 'Put your preferences in the prescription for each case. On the larger lab plan, your own design presets are kept on file for your designers.',
      },
      {
        q: 'Do you ship restorations to our clinics?',
        a: 'No. We deliver design files only. You manufacture, finish and ship as you do today.',
      },
      {
        q: 'How do we send scans that arrive in our scanner portal?',
        a: 'Export them as STL, PLY or OBJ, or paste the share link, and upload them with the case. Direct portal connections are not available yet.',
      },
    ],
  },
  scanners: {
    eyebrow: 'Compatibility',
    title: 'Compatible scanners and file formats',
    lead: 'If your scanner can export an open format, it works with {brand}. Here is exactly how to send scans from common scanners today, and which direct connections are still on the way.',
    scannersTitle: 'Scanners: how to send today',
    scannersCaption: 'How to send scans from common scanners',
    colScanner: 'Scanner',
    colToday: 'How to send today',
    colDirect: 'Direct cloud connection',
    rows: [
      {
        name: '3Shape TRIOS',
        today: 'Export the scans as STL or PLY and upload them, or paste a download link.',
        direct: 'Not yet. A 3Shape cloud connection needs a partner agreement.',
      },
      {
        name: 'Medit',
        today:
          'Export STL, PLY or OBJ from Medit Link and upload, or paste a Medit Link share link.',
        direct: 'Not yet. A Medit Link connection needs Medit’s integration approval.',
      },
      {
        name: 'iTero',
        today: 'Export the order as STL or PLY from the iTero software or MyiTero and upload it.',
        direct: 'Not yet. iTero lab connections need onboarding with Align.',
      },
      {
        name: 'DEXIS and Carestream',
        today: 'Export STL or PLY and upload, or paste the cloud share download link.',
        direct: 'No public connection is available.',
      },
      {
        name: 'Any other intraoral or desktop scanner',
        today: 'If it exports STL, PLY or OBJ, we can use it. Upload the files or paste a link.',
        direct: 'Not needed.',
      },
    ],
    trademark:
      'Scanner names are trademarks of their owners. Listing them does not mean a partnership or endorsement.',
    formatsTitle: 'File formats we accept',
    formatsIntro:
      'Large files upload in parts and resume if the connection drops. Step-by-step export notes are in {link}.',
    exportGuide: 'how to export an STL from your intraoral scanner',
    formatsCaption: 'Accepted input file formats',
    colFormat: 'Format',
    colUse: 'Used for',
    colNotes: 'Notes',
    formats: [
      {
        f: 'STL',
        use: 'Prepared arch, opposing arch, bite and full-arch scans',
        note: 'Geometry only; the safe default',
      },
      {
        f: 'PLY',
        use: 'The same scans, with colour',
        note: 'Colour can make margins easier to read',
      },
      { f: 'OBJ', use: 'The same scans, with a texture', note: 'Keep texture files with the OBJ' },
      {
        f: 'ZIP',
        use: 'Several scans for one case in one file',
        note: 'Handy for exports with many files',
      },
      {
        f: 'DICOM (.dcm, folder or ZIP)',
        use: 'CBCT for surgical guides',
        note: 'De-identified before design work',
      },
      {
        f: 'JPG, PNG, HEIC',
        use: 'Photos for veneers, smile design and dentures',
        note: 'Optional for most designs',
      },
      { f: 'PDF', use: 'Prescriptions, x-rays or notes as attachments', note: 'Optional' },
    ],
    outputTitle: 'What you get back',
    outputBody:
      'Design files in open formats (STL by default; PLY, OBJ or 3MF where useful), so they work with any printer, mill or CAM software that reads them. 2D x-rays alone are not enough to design from; we need 3D scans. See {link}.',
    fileGuide: 'what a dental CAD design file contains',
  },
  security: {
    eyebrow: 'Trust',
    title: 'Security and patient data privacy',
    lead: 'Scans and prescriptions are health-related data. Here is how {brand} protects them, how long we keep them, and what is still on our list.',
    controlsTitle: 'How we protect your data',
    controls: [
      {
        h: 'Private file storage',
        b: 'Scans, previews and design files sit in private storage. Every upload and download uses a short-lived signed link, and every download is logged.',
      },
      {
        h: 'Patient references encrypted',
        b: 'We ask for your own patient reference, not a name. The reference and prescription notes are encrypted at field level, and access to them is logged.',
      },
      {
        h: 'De-identified files',
        b: 'Uploaded file names are de-identified, and CBCT (DICOM) data is de-identified before it is shared with the design team.',
      },
      {
        h: 'Least-privilege access',
        b: 'Each clinic or lab only sees its own cases, which automated tests check. Design staff only see the cases assigned to them.',
      },
      {
        h: 'Sign-in without passwords',
        b: 'Sign-in uses one-time codes by SMS or email, with rate limits and lockouts. Sessions expire and can be revoked.',
      },
      {
        h: 'Audit trail',
        b: 'Sensitive actions are written to an append-only audit log, and consent records are kept as an append-only history.',
      },
      {
        h: 'Encrypted in transit',
        b: 'All traffic uses TLS, with strict security headers on the API.',
      },
      {
        h: 'Payments',
        b: 'Card details are entered with our payment provider and never reach our servers.',
      },
    ],
    retentionTitle: 'How long we keep files',
    retentionBody:
      'By default, original scans and previews are deleted 90 days after a case is completed, and final design files after 365 days, so keep your own copy. Invoices and the audit log are kept for the periods the law requires. Retention periods may be adjusted as our policies are finalised; the {link} will state the periods that apply.',
    privacyPolicy: 'privacy policy',
    rightsTitle: 'Your rights and your patients’ data',
    rightsControl:
      'Clinics and labs stay in control of patient data; we process it on your instructions to produce the designs you order.',
    rightsExport:
      'You can export your account data yourself, and delete your account from the app, the web portal or the {link}.',
    deletionPage: 'account deletion page',
    rightsLaw:
      'We are building to India’s Digital Personal Data Protection Act and the EU and UK GDPR.',
    notYetTitle: 'What we do not offer yet',
    notYet: [
      'We hold no security certifications (such as ISO 27001 or SOC 2) at this time.',
      'We do not yet sign HIPAA business associate agreements. Please contact us before sending scans with identifiers of US patients.',
      'Our privacy policy and terms are drafts pending legal review.',
    ],
    question: 'Security or privacy question?',
  },
  faqPage: {
    eyebrow: 'FAQ',
    title: 'Frequently asked questions',
    cantFind: 'Can’t find your answer? {link}.',
    contactUs: 'Contact us',
  },
  contact: {
    eyebrow: 'Contact',
    title: 'Contact us',
    lead: 'Questions about a design type, pricing for your lab or how to send your first case? Write to us. Please do not email patient scans or patient names.',
    waysTitle: 'How to reach us',
    support: 'Sales and support',
    supportBody: 'Pricing, lab accounts, design questions.',
    privacy: 'Privacy',
    privacyBody: 'Data requests and questions. See also {link}.',
    securityLink: 'security and privacy',
    sendTitle: 'Send a case',
    sendBody:
      'The quickest way to see the quality is one real case. You only pay if you approve it.',
  },
  guides: {
    eyebrow: 'Guides',
    title: 'Guides for outsourced dental CAD design',
    lead: 'Short, practical notes for clinics and labs that send design work out: what to scan, how to export it, what to write on the prescription and how to check the file you get back.',
    allTitle: 'All guides',
    published: 'Published {date}',
    updated: 'Updated {date}',
    onThisPage: 'On this page',
    relatedServices: 'Related services',
    pricing: 'Pricing',
    moreGuides: 'More guides',
    englishOnly: 'This guide is currently available in English only.',
  },
  legal: {
    draftDated: 'Draft dated {date}',
    updated: 'Updated {date}',
    draftNote: 'DRAFT — placeholder text for review. Not legal advice and not yet in force.',
    englishReference:
      'This document is currently published in English, and the English text is the reference version.',
    privacyTitle: 'Privacy policy',
    termsTitle: 'Terms of service',
  },
  deleteAccount: {
    title: 'Delete your {brand} account',
    intro:
      'You can delete your {brand} account and the personal data linked to it at any time — in the iPhone or Android app, in the web portal, or right here on this page.',
    howTitle: 'How to delete your account',
    step1:
      'Sign in to {brand} (the app, the web portal, or the form below) with the one-time code we send to your phone or email.',
    step2: 'Open {account} and choose {delete}, or use the button below once signed in.',
    account: 'Account',
    deleteMyAccount: 'Delete my account',
    step3: 'Confirm. We sign you out on every device.',
    days: {
      zero: '{count} days',
      one: '{count} day',
      two: '{count} days',
      few: '{count} days',
      many: '{count} days',
      other: '{count} days',
    },
    graceTitle: '{days} to change your mind',
    graceBody:
      'Deletion happens {days} after you ask. Until then you can sign in again and choose {keep} to cancel. After the grace period your account is anonymised automatically and cannot be restored.',
    keepMyAccount: 'Keep my account',
    lastOwner:
      'If you are the last owner of a practice that still has teammates, you first hand the practice to one of them (we ask you during the request), so their cases and invoices are not stranded.',
    deletedTitle: 'What is deleted',
    deleted: [
      'Your name, phone numbers and email addresses (your sign-in methods).',
      'Your profile, preferences and marketing choices.',
      'Signed-in sessions and devices, push-notification tokens and your notification inbox.',
      'Personal data exports you downloaded from us.',
    ],
    keptTitle: 'What we keep, and why',
    keptInvoicesLabel: 'Invoices and payment records',
    keptInvoices:
      'tax and accounting law requires us to keep them (in India, generally up to 8 years). They keep the practice’s billing details, not your sign-in details.',
    keptLogsLabel: 'Audit and patient-data access logs, and your consent history',
    keptLogs:
      'kept for security and regulatory compliance, linked only to an anonymised account id.',
    keptCasesLabel: 'Cases your practice ordered',
    keptCases:
      'belong to the practice, not to you personally. They stay with the practice under an anonymised id. Original scans are deleted {scans} and released design files {outputs} after a case is completed.',
    keptNever: 'Kept records are never used to contact you.',
    doItTitle: 'Delete it now',
    done: 'Your deletion is scheduled and you have been signed out. Sign in again within {days} if you change your mind.',
    signInHeading: 'Sign in to delete your account',
    signInIntro: 'We send a one-time code to the phone or email on your account. No passwords.',
    questions: 'Questions about your data?',
    writeTo: 'Write to {email}.',
    seePolicy: 'See our {link}.',
    privacyPolicy: 'privacy policy',
    signedInAs: 'Signed in as {name}.',
    signedIn: 'Signed in.',
    notYou: 'Not you? Sign out',
  },
  notFound: {
    metaTitle: 'Page not found',
    home: 'Home',
    eyebrow: 'Error 404',
    title: 'We couldn’t find that page',
    body: 'It may have moved, or the link may be mistyped. These pages are a good place to start:',
    links: {
      services: 'Design services',
      pricing: 'Pricing and turnaround',
      howItWorks: 'How it works',
      scanners: 'Scanners and file formats',
      faq: 'FAQ',
      contact: 'Contact',
    },
    guides: 'Guides',
    goHome: 'Go to the home page',
  },
};
