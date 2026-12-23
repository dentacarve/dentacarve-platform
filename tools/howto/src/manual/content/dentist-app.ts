import type { CtaDoc, ManualContent } from '../types';

/** Dentist manual, phone app part (merged with the clinic website part in dentist.ts). */

const back: CtaDoc = { does: 'Goes back to the screen you came from.' };
const backToCase: CtaDoc = { does: 'Goes back to the case page.' };
const chat: CtaDoc = {
  does: 'Opens the chat for this case so you can write to the designer and send pictures or voice notes.',
  to: 'app-chat',
};
const view3d: CtaDoc = {
  does: 'Opens the designer’s 3D file of this draft inside the app so you can turn and zoom it.',
};
const saveHtml: CtaDoc = {
  does: 'Saves or shares the designer’s 3D file (an HTML file). It opens in any web browser or in exocad.',
};
const checkAgain: CtaDoc = {
  does: 'Runs the automatic scan check again, for example after a better scan was added.',
};
const closeOrder: CtaDoc = {
  does: 'Leaves the new order. It asks first; anything already uploaded is kept as a draft in Cases.',
};

/** Account rows that appear on several Account pages. */
const accountRows: Record<string, CtaDoc> = {
  'English (English)': { does: 'Shows the app in English. The app reloads in the chosen language.' },
  'العربية (Arabic)': { does: 'Shows the app in Arabic, laid out right to left.' },
  'Français (French)': { does: 'Shows the app in French.' },
  'Русский (Russian)': { does: 'Shows the app in Russian.' },
  'Connected scanners*': {
    does: 'Opens the page that brings scans in from a scanner cloud, a share link or email.',
    to: 'app-scanners',
  },
  'Plan & credits*': {
    does: 'Shows your plan and how many credits are left. Tap to see all plans and buy credits.',
    to: 'app-plan',
  },
  'Invoices & receipts*': {
    does: 'Opens the list of your tax invoices and payment receipts.',
    to: 'app-invoices',
  },
  'Monthly statements*': {
    does: 'Opens a one-page summary for each month: cases sent, money paid and credits used.',
    to: 'app-statements',
  },
  'Notification preferences*': {
    does: 'Choose how we tell you about your cases: phone alerts, email and WhatsApp.',
    to: 'app-notifications',
  },
  'Download my data*': {
    does: 'Prepares a copy of your profile, cases, invoices and consents as one ZIP file. When it is ready, tap again to save or share it.',
  },
  'Product news & offers': {
    does: 'Switch on to get occasional emails about new features. It is optional.',
  },
  'Usage analytics': {
    does: 'Switch on to share which screens you use, so we can improve the app. No patient data. Off unless you turn it on.',
  },
  'Delete account*': {
    does: 'Opens the page to delete your account. Look only: never confirm it on a real or demo account.',
    to: 'app-delete-account',
  },
  'Privacy Policy*': { does: 'Opens the DentaCarve privacy policy in the phone’s web browser.' },
  'Terms of Service*': { does: 'Opens the DentaCarve terms of service in the phone’s web browser.' },
  'Help & support*': { does: 'Opens a new email to DentaCarve support in the phone’s mail app.' },
  'Rate DentaCarve*': { does: 'Opens the App Store (or Google Play) so you can leave a review.' },
  'OTA channel*': {
    does: 'Checks for a quick app update. If one is ready, it offers to restart the app. Mostly for our own team.',
  },
  'Demo mode': {
    does: 'Only in test builds: switches between built-in sample data and the real service. It signs you out first.',
  },
  'Sign out': {
    does: 'Signs you out of the app after asking you to confirm. Sign back in any time with a code.',
    to: 'app-login',
  },
};

export const app: ManualContent = {
  intro:
    'This manual explains DentaCarve for dentists, screen by screen, so you can show a dentist how to use it. The first part covers the phone app, where most dentists send scans, check designs in 3D, approve, pay and download. The second part covers the clinic website, which does the same things on a computer.',

  sections: {
    'Signing in':
      'The phone app has no passwords. The dentist types their mobile number or email, gets a 6-digit one-time code, and types it in. They can also skip sign-in and look around first.',
    'Getting around':
      'The bar at the bottom of the phone app is always there: Home, Cases, New (start an order), Alerts and Account. Home explains DentaCarve and has the quickest way to send a case.',
    'Ordering a design':
      'A new order takes three steps: add the scans, choose what to design and for which teeth, then check and send. Nothing is paid when the order is sent; payment comes only after the dentist approves the design.',
    'Your cases':
      'The Cases tab lists every case with its current state. Tapping a case opens its page, and the box at the top always says what happens next: draft, in design, info needed, changes requested or cancelled. Every case has its own chat with the designer.',
    'Checking and approving':
      'When a draft is ready, the dentist opens a protected 3D preview on the phone. They turn it and zoom in, then either approve it or ask for changes with a comment, photos or a voice note. Approving accepts that version as final.',
    Paying:
      'After approving, the case is either covered by plan credits (nothing more to do) or paid online. On a plan, credits are used the moment the design is approved.',
    'Downloading files':
      'Once the case is paid or covered by credits, the final print-ready or mill-ready files unlock on the case page. The dentist saves them or sends them on to their printer or milling machine.',
    Scanners:
      'Connected scanners brings scans into the app without exporting them first: from a scanner cloud, a share link or a private email address. Each new scan can be turned into an order in one tap.',
    'Plan, credits and bills':
      'Plan & credits shows the current plan, credits left, plans to choose from and credit packs to buy. Invoices, receipts and monthly statements open as PDFs that can be shared.',
    'Alerts and account':
      'Alerts lists every update about the clinic’s cases. Account holds the scanner, billing and notification settings, language, data download, account deletion and sign out.',
  },

  common: {},

  screens: {
    /* ───────────── Signing in ───────────── */
    'app-login': {
      purpose:
        'Where the dentist signs in on the phone. There is no password: they type their mobile number and we send a one-time code by SMS.',
      reach: 'Open the app for the first time, or tap "Sign in" on Home.',
      ctas: {
        'Language:*': { does: 'Changes the language of the app. Your choice is remembered.' },
        Close: { does: 'Closes the sign-in screen and goes back to where you were.' },
        'Country code*': {
          does: 'Pick your country’s calling code, for example +91 for India.',
        },
        'Phone number': { does: 'Type the mobile number your clinic uses with DentaCarve.' },
        'Use email instead': {
          does: 'Switches to signing in with an email address instead.',
          to: 'app-login-email',
        },
        'Send code': {
          does: 'Sends a 6-digit one-time code to that number and shows the boxes to type it in.',
        },
        Terms: { does: 'Opens the terms of service in the phone’s web browser.' },
        'Privacy Policy': { does: 'Opens the privacy policy in the phone’s web browser.' },
      },
      tips: [
        'Phone and email lead to the same account. Use whichever you gave when you joined.',
        'The first sign-in asks a few short questions to set up the practice.',
      ],
    },
    'app-login-email': {
      purpose: 'The same sign-in, but the one-time code is sent by email.',
      reach: 'Tap "Use email instead" on the sign-in screen.',
      ctas: {
        'Language:*': { does: 'Changes the language of the app. Your choice is remembered.' },
        'Skip for now': {
          does: 'Lets you look around the app without signing in. You can sign in any time.',
          to: 'app-guest-home',
        },
        '(icon)': { does: 'Type the email address your clinic uses with DentaCarve.' },
        'Use mobile number instead': {
          does: 'Switches back to signing in with a mobile number.',
          to: 'app-login',
        },
        'Send code': {
          does: 'Sends a 6-digit one-time code to that email and shows the boxes to type it in.',
        },
        Terms: { does: 'Opens the terms of service in the phone’s web browser.' },
        'Privacy Policy': { does: 'Opens the privacy policy in the phone’s web browser.' },
      },
    },
    'app-guest-home': {
      purpose:
        'What a dentist sees before signing in. They can read how DentaCarve works, the case types, speeds and common questions.',
      reach: 'Tap "Skip for now" on the sign-in screen.',
      ctas: {
        'Sign in': { does: 'Opens the sign-in screen.', to: 'app-login' },
        'Sign in to send a case': {
          does: 'Opens the sign-in screen; you must sign in before sending a case.',
          to: 'app-login',
        },
        'See how it works': { does: 'Scrolls down to the four steps from scan to finished file.' },
      },
      tips: ['Tapping Cases, New or Alerts without signing in asks you to sign in first.'],
    },

    /* ───────────── Getting around ───────────── */
    'app-home': {
      purpose:
        'The first screen after signing in. It explains DentaCarve in short and has the quickest way to send a new case. Further down are the case types, speeds and common questions.',
      reach: 'Tap Home in the bottom bar.',
      ctas: {
        'Send a case': { does: 'Starts a new order so you can send scans to a designer.', to: 'app-new-upload' },
        'Go to my cases': { does: 'Opens the list of your cases.', to: 'app-cases' },
        Home: { does: 'Bottom bar: opens Home.', to: 'app-home' },
        Cases: { does: 'Bottom bar: opens the list of all your cases.', to: 'app-cases' },
        New: { does: 'Bottom bar: starts a new order.', to: 'app-new-upload' },
        Alerts: {
          does: 'Bottom bar: opens your alerts. A dot means there are unread ones.',
          to: 'app-alerts',
        },
        Account: { does: 'Bottom bar: opens your account and settings.', to: 'app-account' },
        'Which scanners do you support?*': {
          does: 'Tap a question to open or close its answer.',
        },
        'When do I pay?*': { does: 'Tap to read the answer.' },
        'What if the design needs changes?*': { does: 'Tap to read the answer.' },
        'When does the turnaround clock start?*': { does: 'Tap to read the answer.' },
        'Is my patient data safe?*': { does: 'Tap to read the answer.' },
      },
      tips: ['The bottom bar is on every main screen, so you can always jump back to Home or Cases.'],
    },

    /* ───────────── Ordering a design ───────────── */
    'app-new-upload': {
      purpose:
        'Step 1 of a new order: add the scan files from the phone and, if you like, a note or voice message for the designer.',
      reach: 'Tap New in the bottom bar, or "Send a case" on Home.',
      ctas: {
        'Close new order': closeOrder,
        Add: {
          does: 'Picks files from the phone (Files, Drive, AirDrop). The top one is for scans (STL, PLY, OBJ or ZIP), the lower one for photos or PDFs.',
        },
        'Anything we should know*': {
          does: 'Optional note for the designer: margins, contacts, shade and so on.',
        },
        'Record a voice note': {
          does: 'Records a short voice message (up to 2 minutes) for the designer. Tap again to stop.',
        },
        Continue: {
          does: 'Goes to step 2. It only works once at least one scan has finished uploading.',
          to: 'app-new-details',
        },
      },
      tips: [
        'Scan files can be up to 150 MB each; photos and PDFs up to 50 MB.',
        'Never put the patient’s name in a file name or note.',
      ],
    },
    'app-new-upload-filled': {
      purpose: 'Step 1 again, after a scan has been added. Each file shows when it has finished uploading.',
      reach: 'Add a scan on step 1.',
      ctas: {
        'Close new order': closeOrder,
        Add: {
          does: 'Adds more files: scans in the top box, photos or PDFs in the lower one.',
        },
        'Anything we should know*': {
          does: 'Optional note for the designer: margins, contacts, shade and so on.',
        },
        Continue: { does: 'Saves the order as a draft and goes to step 2.', to: 'app-new-details' },
      },
    },
    'app-new-details': {
      purpose:
        'Step 2: choose what to design (crown, bridge, implant crown and so on), tap the teeth on the chart, fill in the prescription and pick how fast you need it. The price appears once teeth are chosen.',
      reach: 'Tap Continue on step 1.',
      ctas: {
        Crown: { does: 'Picks a single crown as the thing to design. The price shown updates.' },
        'Bridge (per unit)': { does: 'Picks a bridge; priced per tooth in the bridge.' },
        'Inlay / onlay': { does: 'Picks an inlay or onlay.' },
        Veneer: { does: 'Picks a veneer.' },
        'Implant crown*': { does: 'Picks a screw-retained crown on a stock Ti-base implant.' },
        'Custom abutment + crown': { does: 'Picks a custom implant abutment together with its crown.' },
        'Surgical guide*': { does: 'Picks a surgical guide for implant placement, planning included.' },
        'Night guard / splint': { does: 'Picks a night guard or splint.' },
        'Complete denture*': { does: 'Picks a full denture, priced per arch.' },
        'Clear aligner*': { does: 'Picks an aligner treatment setup with its stages.' },
        'Smile design / mock-up': { does: 'Picks a smile design or mock-up.' },
        'Close new order': closeOrder,
        Back: { does: 'Goes back to step 1 to change the files.', to: 'app-new-upload-filled' },
        Continue: {
          does: 'Saves the details and goes to the last step. It tells you if something is missing.',
          to: 'app-new-review',
        },
      },
      tips: [
        'Teeth use FDI numbers (11–48). Bridge teeth must be next to each other.',
        'If the plan covers the case, it says "Covered by credits" next to the speed.',
      ],
    },
    'app-new-review': {
      purpose:
        'Step 3: check everything and send. It shows the case, teeth, files, speed, the automatic scan check and the total to pay after approving.',
      reach: 'Tap Continue on step 2.',
      ctas: {
        'Close new order': closeOrder,
        'Check again': checkAgain,
        Back: { does: 'Goes back to step 2 to change the details.', to: 'app-new-details' },
        'Submit order': {
          does: 'Sends the case to the design team. A designer picks it up and you get an alert when the 3D preview is ready. Nothing is charged now.',
          to: 'app-case-in-design',
        },
      },
      tips: [
        'If the scan check says "Needs a rescan", add a better scan before sending if you can. You can usually still send, but the designer will probably ask for a new scan; some clinics are set up so the order cannot be sent until a better scan is added.',
      ],
    },

    /* ───────────── Your cases ───────────── */
    'app-cases': {
      purpose:
        'The list of all your cases. The numbers at the top count active cases, cases in design, cases that need you and finished ones. Tap a case to open it.',
      reach: 'Tap Cases in the bottom bar.',
      ctas: {
        '* ready to pay': { does: 'Reminder box: tap it to show your approved cases that still need payment.' },
        '* information from you': { does: 'Reminder box: tap it to show the cases where the designer asked you something.' },
        '* designs waiting for your approval': {
          does: 'Reminder box: tap it to show only the cases that need you, so you can check the designs waiting.',
        },
        'Plan and credits': { does: 'Shows your plan and credits left. Tap to open Plan & credits.', to: 'app-plan' },
        'DC-*': {
          does: 'One case: number, type, tooth and state. Tap to open the case page.',
          to: 'app-case-preview',
        },
      },
      tips: ['Pull the list down to refresh it.', 'Use the Active, Needs you and Done buttons to filter.'],
    },
    'app-case-draft': {
      purpose:
        'A case that was started but not sent yet. It shows the automatic scan check, the details and the scans. It is not with a designer until it is submitted.',
      reach: 'Tap a case marked Draft on the Cases list.',
      ctas: {
        Back: back,
        'Check again': checkAgain,
        'Submit order': {
          does: 'Sends the draft to a designer. You pay only after approving the design.',
          to: 'app-case-in-design',
        },
      },
      tips: ['A scan marked "Needs a rescan" should be replaced before sending; otherwise the designer will probably ask for a new one.'],
    },
    'app-case-in-design': {
      purpose:
        'A designer is working on the case. The page shows the turnaround, due time, teeth, price, your notes, the progress so far and your scans.',
      reach: 'Tap a case marked In design on the Cases list, or tap the alert "Design started".',
      ctas: { Back: back, 'Chat with designer': chat },
      tips: ['You do not need to do anything now. You get an alert when the first draft is ready.'],
    },
    'app-case-on-hold': {
      purpose:
        'The designer needs something from you before they can carry on, for example a missing detail or a better photo. Their question is shown in the box at the top.',
      reach: 'Tap the alert, or a case marked "Info needed" on the Cases list.',
      ctas: {
        Back: back,
        'Chat with designer': chat,
        'Your answer*': { does: 'Type your answer to the designer’s question here.' },
        'Send answer': {
          does: 'Sends your answer. The designer gets it and the case carries on.',
        },
        'Send back without an answer': {
          does: 'Sends the case back to the designer without typing anything, for example after you added files in chat.',
        },
        'Add files in chat': {
          does: 'Opens the case chat so you can send photos or a voice note.',
          to: 'app-chat',
        },
        'Check again': checkAgain,
      },
      tips: ['The turnaround clock waits while the case is on hold, so answer quickly.'],
    },
    'app-case-revision': {
      purpose:
        'You asked for changes and the designer is working on a new draft. The page lists your request with its photos and voice note.',
      reach: 'Send a change request from the 3D check, or tap such a case on the Cases list.',
      ctas: {
        Back: back,
        'Chat with designer': chat,
        'View 3D': view3d,
        'Save HTML': saveHtml,
        'Open *': { does: 'Opens a photo you added to your change request.' },
        'Play *': { does: 'Plays the voice note you recorded with your change request.' },
      },
    },
    'app-case-cancelled': {
      purpose:
        'A case that was stopped. Nothing more happens on it and nothing is charged. The page keeps the details for your records.',
      reach: 'Tap a cancelled case on the Cases list (filter Done).',
      ctas: { Back: back },
    },
    'app-chat': {
      purpose:
        'The chat for one case, between the dentist and the design team. Use it for questions about margins, contacts, shade or anything on this case.',
      reach: 'Tap "Chat with designer" on any case page.',
      ctas: {
        Back: backToCase,
        'Attach image': { does: 'Adds a picture from the phone to your message (up to 10 MB).' },
        'Voice note': { does: 'Records a voice message to send with your chat message.' },
        'Message*': {
          does: 'Type your message here. Phone numbers, emails and links are not allowed and are not delivered.',
        },
        Send: { does: 'Sends your message, pictures and voice note to the design team.' },
      },
      tips: ['Once a case is closed, the chat can still be read but not written to.'],
    },

    /* ───────────── Checking and approving ───────────── */
    'app-case-preview': {
      purpose:
        'A draft of the design is ready for you to check. The box at the top tells you to look at it in 3D and then approve or ask for changes.',
      reach: 'Tap a case marked "Preview ready" on the Cases list, or the alert "Draft ready to review".',
      ctas: {
        Back: back,
        'View design': {
          does: 'Opens the protected 3D check where you approve or ask for changes.',
          to: 'app-preview',
        },
        'Chat with designer': chat,
        'View 3D': view3d,
        'Save HTML': saveHtml,
      },
    },
    'app-preview': {
      purpose:
        'The protected 3D check of the draft. Swipe to turn it, pinch to zoom, and switch between Solid, Margin and Mesh views. Then approve it or ask for changes.',
      reach: 'Tap "View design" on a case that has a draft ready.',
      ctas: {
        'Comments: *': {
          does: 'The designer’s notes on this draft, pinned to spots on the model. Tap to read them.',
        },
        Back: backToCase,
        'Open 3D view (HTML)': {
          does: 'Opens the designer’s own 3D file inside the app, for a closer look.',
        },
        '1 comment*': {
          does: 'Shows the designer’s comments on this draft. Tap to open the case page and read them.',
          to: 'app-case-preview',
        },
        'Request changes': {
          does: 'Opens a form to tell the designer what to change.',
          to: 'app-request-changes',
        },
        'Approve*': {
          does: 'Asks “Approve this design?” and says what happens next: how many plan credits will be used, or the price to pay. Press Approve to accept this draft as final (credits are used now, or the payment screen opens), or Cancel to go back.',
          to: 'app-payment',
        },
      },
      tips: [
        'The preview has a "PREVIEW ONLY" watermark; the real files come after payment.',
        'Approve only when the dentist is happy: once confirmed it cannot be undone from the app.',
      ],
    },
    'app-request-changes': {
      purpose:
        'Tells the designer what to change on this draft. Add a comment, and if useful, photos or a voice note.',
      reach: 'Tap "Request changes" in the 3D check.',
      ctas: {
        Margin: { does: 'Quick pick: the edge of the restoration needs work. Tap again to unpick.' },
        Contacts: { does: 'Quick pick: the contact with the neighbouring teeth is too tight or too open.' },
        Occlusion: { does: 'Quick pick: the bite needs adjusting.' },
        'Minimum thickness': { does: 'Quick pick: the restoration is too thin somewhere.' },
        'Anatomy / aesthetics': { does: 'Quick pick: the shape or look should change.' },
        'Does not match Rx': { does: 'Quick pick: the design is not what the prescription asked for.' },
        Close: { does: 'Closes the form without sending anything.', to: 'app-preview' },
        'e.g.*': { does: 'Type what needs to change, for example "open the contact slightly".' },
        'Add photos': { does: 'Adds photos from the phone to show the problem (up to 25 MB each).' },
        'Record a voice note': { does: 'Records a short voice message for the designer. Tap again to stop.' },
        'Send to designer': {
          does: 'Sends your request. The designer gets it straight away and makes a new draft. The original due time stays the same.',
          to: 'app-case-revision',
        },
      },
    },

    /* ───────────── Paying ───────────── */
    'app-payment': {
      purpose:
        'Opens right after you approve. If the plan credits cover the case, it says so and there is nothing to pay. Otherwise (as here) it shows the amount and the ways to pay. The screenshots come from a test build, so they say "test mode"; real payments look the same without that label.',
      reach: 'Tap Approve in the 3D check.',
      ctas: {
        'Razorpay*': {
          does: 'Pay online by UPI, card or net banking. On this test build no money moves and the files unlock straight away.',
        },
        'Bank transfer*': {
          does: 'Pay by NEFT, RTGS or IMPS. The bank details appear next; the files unlock once our finance team sees the money.',
        },
        'Pay *': { does: 'Pays the amount shown with the method you picked. Files unlock as soon as it clears.' },
        Close: { does: 'Closes this screen and goes back.' },
        'View files': {
          does: 'Opens the case page, where the final files are now unlocked.',
          to: 'app-case-files',
        },
      },
      tips: ['Credits are taken from the plan at the moment of approval.'],
    },

    /* ───────────── Downloading files ───────────── */
    'app-case-files': {
      purpose:
        'The case is paid (or covered by credits) and the final files are unlocked. Download them and send them to the printer or milling machine.',
      reach: 'Tap "View files" after paying, the alert "Files ready to download", or the case on the Cases list.',
      ctas: {
        Back: back,
        'Chat with designer': chat,
        'Download *': {
          does: 'Downloads this final file to the phone and opens the share sheet to save or send it.',
        },
        'View 3D': view3d,
        'Save HTML': saveHtml,
      },
    },

    /* ───────────── Scanners ───────────── */
    'app-scanners': {
      purpose:
        'Brings scans in without exporting them first. It lists the connected scanner clouds, the share-link or email-in address, and every scan that came in.',
      reach: 'Account → Connected scanners.',
      ctas: {
        Import: { does: 'Turns this scan into a new draft order, with the scan already attached.', to: 'app-new-upload' },
        Back: back,
        'Sync now': { does: 'Checks the scanner cloud for new scans right now.' },
        'Simulate new scan': { does: 'Only in test builds: pretends a new scan arrived, for demos.' },
        'Disconnect *': {
          does: 'Stops new scans from this connection, after asking you to confirm. Scans and orders already made are kept.',
        },
        'New email address': {
          does: 'Makes a new private email address for forwarding scans. The old address stops working at once; it asks first.',
        },
        'Open case': { does: 'Opens the case made from this scan.', to: 'app-case-draft' },
        'Create order': {
          does: 'Turns this scan into a new order. It may ask which teeth first, then opens the case.',
          to: 'app-case-draft',
        },
        Ignore: { does: 'Hides this scan from the list without making an order.' },
      },
    },

    /* ───────────── Plan, credits and bills ───────────── */
    'app-plan': {
      purpose:
        'Shows the current plan, credits left and when they expire, all memberships and credit plans, credit packs to buy, and a history of credits used.',
      reach: 'Account → Plan & credits, or tap the plan card on the Cases list.',
      ctas: {
        Back: back,
        'Become a member*': {
          does: 'Joins this membership for a discount on every case. It shows the price and asks you to confirm, then opens payment.',
        },
        'Upgrade to*': {
          does: 'Moves to this bigger plan. It shows the price and asks you to confirm; the difference is charged now and credits are added straight away.',
        },
        'Switch to*': {
          does: 'Moves to this plan. It asks you to confirm; the change happens at the end of the current period.',
        },
        'Choose *': { does: 'Starts this plan. It shows the price and asks you to confirm, then opens payment.' },
        Buy: {
          does: 'Buys this pack of extra credits. It first shows the price and number of credits and asks you to confirm, then opens payment.',
        },
        'Cancel plan': {
          does: 'Stops the plan from renewing, after asking you to confirm. You keep it and its credits until the end of the period.',
        },
      },
      tips: ['Credits are used when a design is approved. Unused plan credits are not refunded.'],
    },
    'app-invoices': {
      purpose: 'Every tax invoice and payment receipt for the clinic, newest first.',
      reach: 'Account → Invoices & receipts.',
      ctas: {
        Back: back,
        'Invoice *': { does: 'Opens this invoice as a PDF.', to: 'app-pdf' },
        'Invoice PDF': { does: 'Opens the invoice as a PDF.', to: 'app-pdf' },
        Receipt: { does: 'Opens the payment receipt as a PDF.', to: 'app-pdf' },
      },
    },
    'app-pdf': {
      purpose: 'Shows an invoice, receipt or statement as a PDF inside the app.',
      reach: 'Tap an invoice, receipt or statement PDF.',
      ctas: {
        Back: back,
        'Share PDF': { does: 'Opens the share sheet to save the PDF or send it by email or WhatsApp.' },
      },
    },
    'app-statements': {
      purpose:
        'A summary of one calendar month: cases sent, money paid, credits used and the balance at month end. Pick a month at the top.',
      reach: 'Account → Monthly statements.',
      ctas: { Back: back },
      tips: ['A statement is a summary, not a tax invoice. Use "Download PDF" at the bottom to keep a copy.'],
    },

    /* ───────────── Alerts and account ───────────── */
    'app-alerts': {
      purpose:
        'Every update about your cases: received, design started, draft ready, paid, files ready. Unread ones are marked.',
      reach: 'Tap Alerts in the bottom bar, or a phone notification.',
      ctas: {
        'Mark all read': { does: 'Marks every alert as read. Nothing else changes.' },
        'Unread. Files ready*': {
          does: 'Marks it read and opens the case, where the files can be downloaded.',
          to: 'app-case-files',
        },
        'Unread. Covered by plan credits*': {
          does: 'Marks it read and opens the case, which was paid with credits.',
          to: 'app-case-files',
        },
        'Unread. Draft*': {
          does: 'Marks it read and opens the case so you can check the draft.',
          to: 'app-case-preview',
        },
        'Unread. Design started*': {
          does: 'Marks it read and opens the case that is now being designed.',
          to: 'app-case-in-design',
        },
        'Unread. Case *': {
          does: 'Marks it read and opens the case we just received.',
          to: 'app-case-in-design',
        },
        'Unread.*': { does: 'Marks it read and opens the case it is about.' },
      },
    },
    'app-account': {
      purpose:
        'Your profile and all settings: scanners, plan, invoices, statements, notifications, language, privacy, legal links and sign out.',
      reach: 'Tap Account in the bottom bar.',
      ctas: accountRows,
      tips: ['Team members and sign-in details are managed on the clinic website.'],
    },
    'app-notifications': {
      purpose: 'Choose how DentaCarve tells you about your cases. Each switch saves straight away.',
      reach: 'Account → Notification preferences.',
      ctas: {
        Back: back,
        'Push notifications': { does: 'Switch on for alerts on this phone: case updates, drafts ready, payments.' },
        Email: { does: 'Switch on for updates and invoices by email.' },
        WhatsApp: { does: 'Switch on for case updates on WhatsApp to your verified mobile number.' },
      },
      tips: ['Security messages, like sign-in codes, are always sent whatever you choose here.'],
    },
    'app-language': {
      purpose:
        'The Language list on the Account page. Tap a language (English, Arabic, French, Russian and more) to change the whole app at once.',
      reach: 'Account → scroll down to Language.',
      ctas: accountRows,
    },
    'app-delete-account': {
      purpose:
        'Explains what deleting the account means: you are signed out at once and everything is erased after a grace period, unless you sign in again before then. Invoices are kept as the law requires. Team: only look at this page, never confirm it.',
      reach: 'Account → Delete account.',
      ctas: {
        Back: { does: 'Goes back to the Account screen without deleting anything.', to: 'app-account' },
        'I no longer need DentaCarve': { does: 'Optional reason for leaving. Tap one reason; it is only used to improve DentaCarve.' },
        'Switching to another design service': { does: 'Optional reason for leaving (see above).' },
        'Privacy concerns': { does: 'Optional reason for leaving (see above).' },
        'Too expensive': { does: 'Optional reason for leaving (see above).' },
        'Something else': { does: 'Optional reason for leaving (see above).' },
        Optional: { does: 'Box to write, in your own words, what DentaCarve could do better. Optional.' },
        'I understand my account*': {
          does: 'Tick box: confirms you understand the account and data are erased for good after 30 days. "Delete my account" works only once it is ticked.',
        },
        'Delete my account': {
          does: 'Asks you to confirm, then signs you out and schedules the account to be erased after 30 days. Signing in again within 30 days cancels it. Never tap this when showing the app.',
        },
        'dentacarve.com/account/delete': { does: 'Opens the same delete-account instructions on the website, in the phone\u2019s browser.' },
      },
      tips: [
        'Never tick the box or tap "Delete my account" when showing the app, not even on the demo account.',
        'An owner of a clinic with other members must hand over ownership first.',
      ],
    },
  },
};
