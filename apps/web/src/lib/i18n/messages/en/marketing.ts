import { PAGES } from '@/lib/seo/pages';
import { SITE } from '@/lib/site';

const meta = (k: keyof typeof PAGES) => ({
  title: PAGES[k].title,
  description: PAGES[k].description,
});

/**
 * Public marketing site: page metadata, home, how it works, pricing, FAQ and
 * the shared marketing blocks. English mirrors lib/seo/pages.ts (the SEO
 * source of truth for English titles and descriptions).
 */
export const marketing = {
  meta: {
    home: meta('home'),
    services: meta('services'),
    howItWorks: meta('howItWorks'),
    pricing: meta('pricing'),
    labs: meta('labs'),
    clinics: meta('clinics'),
    scanners: meta('scanners'),
    security: meta('security'),
    faq: meta('faq'),
    contact: meta('contact'),
    guides: meta('guides'),
    privacy: meta('privacy'),
    terms: meta('terms'),
    deleteAccount: meta('deleteAccount'),
  },
  blocks: {
    tierCopy: {
      STANDARD: 'Right for everyday crowns, bridges and night guards.',
      EXPRESS: 'For cases you want back the same working day.',
      RUSH: 'For the patient who is still in the chair. Limited daily slots in staffed hours.',
    },
    promisedWithin: 'Promised within {hours}.',
    tierNames: { STANDARD: 'Standard', EXPRESS: 'Express', RUSH: 'Rush' },
    hoursShort: '{hours} h',
    hoursLong: '{hours} hours',
    fromPrice: 'From {prices} {basis}',
    basis: { PER_UNIT: 'per tooth', PER_ARCH: 'per arch', PER_CASE: 'per case' },
    seePricing: 'See pricing',
    details: 'Details',
    guideMeta: 'Guide · {minutes} min read',
    offlinePrices:
      'Live prices are unavailable right now. Sign in to see your quote; the price is always shown before you submit a case.',
  },
  home: {
    eyebrow: '{category} for dental labs and clinics',
    category: 'Remote dental CAD design',
    title: 'Outsourced dental CAD design. Scan in, print-ready file out.',
    lead: 'Send an intraoral scan from any scanner. Our designers return a crown, bridge, implant, guide or appliance design that you check in a protected 3D preview, then approve, pay and download.',
    proof: [
      'Pay only after you approve the design',
      'Any scanner that exports STL, PLY or OBJ',
      'Design files for your own printer, mill or lab',
    ],
    rush: 'Rush',
    backIn: 'Back in {hours}',
    crownCard: 'Crown · tooth 16',
    previewReady: 'Preview ready',
    servicesEyebrow: 'What we design',
    servicesTitle: 'Design services for every case on your bench',
    servicesIntro:
      'Each design type has its own page with what to send and what you get back. Prices are live list prices; you always see the quote before you submit.',
    howEyebrow: 'How it works',
    howTitle: 'From scan to print-ready file in five steps',
    howMore: 'More on the review and approval flow',
    turnaroundEyebrow: 'Turnaround',
    turnaroundTitle: 'Pick how fast you need it, case by case',
    turnaroundBody:
      'The clock starts when your scans and prescription are complete. If we need something from you, it pauses until it arrives.',
    tierPrices: 'Prices for each tier',
    whoEyebrow: 'Who it is for',
    whoTitle: 'Built for labs and for clinics that print',
    labsTitle: 'Dental labs',
    labsBody:
      'Overflow and outsourced design when the queue is longer than your CAD team. Credit plans with a priority queue and named designers at volume.',
    clinicsTitle: 'Clinics with a printer or mill',
    clinicsBody:
      'Send a scan, approve the design on your phone or computer, and print it on your own machine. No CAD seat needed.',
    guidesEyebrow: 'Guides',
    guidesTitle: 'Practical guides for outsourced design',
    questions: 'Questions',
    allQuestions: 'All questions',
  },
  steps: [
    {
      id: 'upload',
      name: 'Upload your scans',
      text: 'Export the scans from your intraoral or desktop scanner as STL, PLY or OBJ (and DICOM for guides), or paste a share link. Add the prescription and choose a turnaround tier. You see the quote before you submit.',
    },
    {
      id: 'design',
      name: 'A designer builds it',
      text: 'Every scan gets an automatic quality check, then a designer skilled in that design type builds it to your prescription. If something is missing, they ask, and the clock pauses until you answer.',
    },
    {
      id: 'preview',
      name: 'Check the 3D preview',
      text: 'Open a protected, view-only 3D preview in your browser or the app. Rotate, zoom and check margins, contacts and occlusion. Pin a comment on the model to ask for a change.',
    },
    {
      id: 'approve',
      name: 'Approve and pay',
      text: 'When you are happy, approve the design. Payment happens at approval, per case or from your plan credits. Nothing is released before that.',
    },
    {
      id: 'download',
      name: 'Download and manufacture',
      text: 'Download the print- or mill-ready files and send them to your own printer, mill or lab. We deliver design files only; manufacturing stays with you.',
    },
  ],
  howItWorks: {
    howToName: 'How to get a dental CAD design made remotely',
    eyebrow: 'How it works',
    title: 'How outsourced dental design works',
    lead: 'Upload scans, a designer builds the design, you check it in a protected 3D preview, approve and pay, then download files for your own printer, mill or lab.',
    stepsTitle: 'Five steps from scan to file',
    previewEyebrow: 'The 3D preview',
    previewTitle: 'Check the design properly before you pay',
    previewIntro:
      'Many design services still send screenshots. You get an interactive 3D view of the design on your own scan, in the browser.',
    previewFacts: [
      {
        h: 'View-only until you approve',
        b: 'The preview is watermarked and the fitting surface is hidden, so the design cannot be used before it is approved and paid for.',
      },
      {
        h: 'Comment on the model',
        b: 'Drop a pin where you want a change and describe it. The designer sees exactly where you mean.',
      },
      {
        h: 'On the go',
        b: 'Previews, approvals and payment alerts also work on your phone.',
      },
    ],
    nextTitle: 'Before you send your first case',
    nextExport: 'How to export an STL from your intraoral scanner',
    nextChecklist: 'Crown and bridge prescription checklist',
    nextScanners: 'Compatible scanners and file formats',
    nextPricing: 'Prices and turnaround tiers',
  },
  pricing: {
    eyebrow: 'Pricing',
    title: 'Pricing and turnaround times',
    lead: 'Pay per case after you approve the design, or prepay with a credit plan. Prices below are live list prices in Indian rupees and US dollars.',
    comparePlans: 'Compare plans',
    perDesignTitle: 'Price per design',
    perDesignBody:
      'One price per design type and turnaround tier. You see the exact quote before you submit, and you pay only after you approve the design.',
    tableCaption: 'List price per design type and turnaround tier, in INR and USD',
    designType: 'Design type',
    planCredits: 'Plan credits',
    priceForUnits: 'Price for {units} units (minimum), {basis}',
    priceBasis: 'Price {basis}',
    notOffered: 'Not offered',
    listNote:
      'List prices before tax. The quote shown when you create a case is the price you pay; plans and account terms can change it.',
    turnaroundEyebrow: 'Turnaround',
    turnaroundTitle: 'Standard, Express or Rush, case by case',
    turnaroundIntro:
      'The clock starts when your scans and prescription are complete and pauses while we wait for an answer from you. Rush has limited daily slots in staffed hours.',
    plansEyebrow: 'Plans',
    plansTitle: 'Prepay with a credit plan',
    plansBody:
      'Plans are monthly prepaid credit bundles. Each design type uses the credits shown in the table above, and credits are only used when you approve a design.',
    audience: {
      CLINIC_STARTER: 'Printer-owning solo clinic',
      CLINIC_PRO: 'Busy clinic or small group',
      LAB_100: 'Small lab',
      LAB_300: 'Lab with steady volume',
    },
    creditsAMonth: 'credits a month',
    period: { month: 'month', year: 'year', months: '{months} months' },
    plansIndicative:
      'Live plan prices are unavailable right now; these are indicative. Your price is shown when you sign in.',
    faqTitle: 'Pricing questions',
  },
  faq: {
    files: {
      title: 'Scans and files',
      items: [
        {
          q: 'Which scanners and file types do you accept?',
          a: 'Any intraoral or desktop scanner that exports STL, PLY or OBJ, plus ZIP bundles of those, and CBCT as DICOM for surgical guides. Large files upload in parts and resume if the connection drops. You can also paste a share or download link instead of uploading.',
        },
        {
          q: 'Do you connect directly to 3Shape, Medit or iTero?',
          a: 'Not yet. Direct scanner-cloud connections need partner agreements that are still in progress. Today you export the files, or paste a share link, and upload them with the case.',
        },
        {
          q: 'What file do I get back?',
          a: 'Open-format design files, STL by default, ready for your printer, mill or CAM software. We do not manufacture anything: printing, milling and finishing stay with you or your lab.',
        },
      ],
    },
    turnaround: {
      title: 'Turnaround and revisions',
      items: [
        {
          q: 'When does the turnaround clock start?',
          a: 'When the scans and prescription are complete. If the designer needs something from you, the clock pauses until you reply.',
        },
        {
          q: 'What if the design needs changes?',
          a: 'Drop pins on the 3D preview and describe the change. A revision gets its own, shorter turnaround clock.',
        },
        {
          q: 'Is Rush available for every design type?',
          a: 'No. Rush has limited daily slots and runs in staffed hours, and longer designs such as dentures and aligner setups are offered at Standard and Express only. The case form only shows the tiers available for that design.',
        },
      ],
    },
    payment: {
      title: 'Pricing and payment',
      items: [
        {
          q: 'When do I pay?',
          a: 'After you approve the design. Until then you see a watermarked, view-only preview, and the files are not released. Plan credits are also used at approval.',
        },
        {
          q: 'How do plans work?',
          a: 'Plans are prepaid monthly credit bundles. Each design type uses a set number of credits, and credits are only used when you approve a design. You can also pay per case without a plan.',
        },
        {
          q: 'Is the price on the website the price I pay?',
          a: 'The website shows list prices. The quote you see when you create a case is the price charged for that case, and it can differ from list price with your plan or account terms.',
        },
      ],
    },
    data: {
      title: 'Patient data and responsibility',
      items: [
        {
          q: 'How is patient data protected?',
          a: 'Use your own patient reference instead of names. File names are de-identified on upload, files sit in private storage behind short-lived links, patient references are encrypted, and every access is logged.',
        },
        {
          q: 'Who is clinically responsible?',
          a: `The prescribing clinician. ${SITE.name} provides design services to your prescription; you review and approve every design before it is released.`,
        },
        {
          q: 'Where is the design team?',
          a: `Our design team works from ${SITE.basedIn}. Files move through the platform’s private storage, and staff only see the cases assigned to them.`,
        },
      ],
    },
  },
};
