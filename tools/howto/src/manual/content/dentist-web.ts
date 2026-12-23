import type { ManualContent } from '../types';

/** Dentist manual, clinic website part (merged with the phone-app part in dentist.ts). */
export const web: ManualContent = {
  intro: '',

  sections: {
    'Signing in':
      'The clinic website has no passwords. The dentist types their mobile number or email, gets a 6-digit one-time code, and types it in. The first time, a few short questions set up the practice.',
    'Getting around':
      'After signing in, the dentist lands on Home. The menu on the left is always there: New order, Cases, Connected scanners, Billing & plan, Alerts and Account. The bell at the top shows unread alerts, and the name at the top right opens a small menu with Sign out.',
    'Ordering a design':
      'A new order is made in three steps: Upload the scans, fill in the Details (case type, teeth, prescription, speed), then Review and submit. Nothing is paid when the order is sent.',
    'Your cases':
      'Every case has its own page. The box at the top of the page always says what happens next. The same page changes as the case moves on: draft, in design, info needed, changes requested, cancelled.',
    'Checking and approving':
      'When a design is ready, the dentist opens a protected 3D preview. They can turn it, zoom in, mark spots with pins, and then either approve it or ask for changes. Approving accepts that version as final.',
    Paying:
      'Clinics on a plan usually pay with credits, so there is nothing more to do. Clinics that pay per case pay online (UPI, card or net banking in India, card elsewhere) or by bank transfer. The screens in this part come from a second demo clinic that pays per case. On the demo website, payments are in test mode and no real money moves.',
    'Downloading files':
      'Once the case is paid (or covered by credits), the final print-ready or mill-ready files unlock. The dentist downloads them and sends them to their printer or milling machine.',
    Scanners:
      'The Connected scanners page brings scans in without saving them to the computer first: from a scanner cloud, a share link or a private email address. Each imported scan can be turned into an order in one click.',
    'Plan, credits and bills':
      'Billing & plan shows the current plan, how many credits are left, all plans to choose from, credit top-ups, invoices and a record of every credit used. Monthly statements give a one-page summary of each month.',
    'Alerts and account':
      'Alerts lists every update about the clinic’s cases. Account holds the dentist’s profile, sign-in phone and email, team members, notification choices, data download, account deletion and sign out.',
    Help:
      'The help centre has step-by-step guides and short videos for the website and the phone app. Anyone can open it, signed in or not.',
  },

  common: {
    'DentaCarve Clinic portal': { does: 'Takes you back to Home.', to: 'web-home' },
    'Search case ID or tooth': {
      does: 'Type a case number or a tooth number and press Enter to see matching cases.',
      to: 'web-cases',
    },
    'Alerts, *': {
      does: 'The bell. Opens your alerts; the dot means you have unread ones.',
      to: 'web-alerts',
    },
    'Account menu for*': {
      does: 'Shows your name, clinic and role, with a "Sign out" option.',
    },
    Home: { does: 'Opens Home, the page that shows what needs you today.', to: 'web-home' },
    'New order': { does: 'Starts a new order so you can send scans to a designer.', to: 'web-new-order' },
    Cases: { does: 'Opens the list of all your cases.', to: 'web-cases' },
    'Connected scanners': {
      does: 'Opens the page that brings scans in from scanners, links or email.',
      to: 'web-scanners',
    },
    'Billing & plan': { does: 'Opens your plan, credits and invoices.', to: 'web-billing' },
    Alerts: { does: 'Opens the list of all your alerts.', to: 'web-alerts' },
    Account: { does: 'Opens your profile, team and settings.', to: 'web-account' },
    'Help centre': { does: 'Opens the guides and videos for dentists.', to: 'web-help' },
    'Change language': {
      does: 'Changes the language of the website. Your choice is remembered.',
    },
    'About DentaCarve': { does: 'Opens the public DentaCarve website.' },

    // Parts of the case page that appear in most case states.
    'View 3D': {
      does: 'Opens the designer’s 3D file of this draft on top of the page so you can turn and zoom it.',
    },
    'Download HTML': {
      does: 'Saves the designer’s 3D file to your computer. It opens in a web browser or in exocad.',
    },
    'Attach image': {
      does: 'Adds a picture to your chat message (up to 10 MB).',
    },
    Message: {
      does: 'Chat box: type a message to the designer about this case. Phone numbers, emails and links are not allowed.',
    },
    'Message the design team': {
      does: 'Notes box: type a note for the design team. It is saved in the Notes list of the case. Never type patient names.',
    },
    Send: {
      does: 'Sends what you typed in the box just above it (chat or notes) to the design team.',
    },
    'Check again': {
      does: 'Runs the automatic scan check again, for example after you replaced a file.',
    },
    'Cancel this case': {
      does: 'Stops the case. Asks you to confirm and lets you give a reason. Cannot be undone.',
    },
    browse: {
      does: 'Opens your computer’s files so you can pick files to upload. You can also drag files onto the box.',
    },
    'Demo Dental Clinic*': {
      does: 'Shows your clinic name, plan and credits left. Click it to open Billing & plan.',
      to: 'web-billing',
    },
  },

  screens: {
    /* ───────────── Signing in ───────────── */
    'web-login': {
      purpose:
        'Where the dentist signs in. There is no password: they type their mobile number or email and we send a one-time code.',
      reach: 'Go to the DentaCarve website and click "Sign in".',
      ctas: {
        Phone: { does: 'Choose this to get the code by SMS on your mobile.' },
        Email: { does: 'Choose this to get the code by email.' },
        'Country code': {
          does: 'Pick your country’s calling code, for example +91 for India.',
        },
        'Mobile number': { does: 'Type the mobile number your clinic uses with DentaCarve.' },
        'Send code': {
          does: 'Sends a 6-digit one-time code to that number or email and shows the code boxes.',
          to: 'web-login-code',
        },
      },
      tips: [
        'Phone and email lead to the same account. Use whichever you gave when you joined.',
        'The first sign-in asks a few questions to set up the practice. It takes under a minute.',
      ],
    },
    'web-login-code': {
      purpose: 'The second step of signing in: type the 6-digit code we just sent.',
      reach: 'Click "Send code" on the sign-in page.',
      ctas: {
        'Resend code': { does: 'Sends a new code. It works once the timer has run out.' },
        'Digit *': {
          does: 'Type the code one digit per box. You can also paste the whole code into the first box.',
        },
        'Verify and sign in': {
          does: 'Checks the code and opens Home. It usually happens by itself after the last digit.',
          to: 'web-home',
        },
        'Use a different email': {
          does: 'Goes back so you can type another email or mobile number.',
          to: 'web-login',
        },
      },
      tips: [
        'The code arrives within a minute. If not, wait for the timer and click "Resend code".',
        'Too many wrong codes lock sign-in for a few minutes.',
      ],
    },

    /* ───────────── Getting around ───────────── */
    'web-home': {
      purpose:
        'The dashboard. It shows what needs the dentist today: designs to approve, cases waiting for files or answers, cases to pay, plus recent cases and the latest updates.',
      reach: 'It opens after signing in, or click "Home" in the left menu.',
      ctas: {
        'Draft *': { does: 'An alert about one of your cases. Click it to open that case.' },
        'Review DC-*': { does: 'Opens the 3D review of this case, where you approve or ask for changes.' },
        'Files ready to download*': { does: 'A recent alert: the files of a paid case are ready. Click to open that case.' },
        'Download DC-*': { does: 'Opens that case so you can download its final files.' },
        'New order': {
          does: 'Starts a new order so you can send scans to a designer.',
          to: 'web-new-order',
        },
        'Upload files': {
          does: 'Opens a case where the designer needs something from you, so you can answer or add files.',
          to: 'web-case-on-hold',
        },
        'Review & approve': {
          does: 'Opens the 3D preview of a design that is ready for you to check.',
          to: 'web-case-review',
        },
        'View all': { does: 'Opens the full list of cases.', to: 'web-cases' },
        'All alerts': { does: 'Opens the full list of alerts.', to: 'web-alerts' },
        'Design started*': {
          does: 'An update about one case. Click it to open that case.',
          to: 'web-case-in-design',
        },
        'Open DC-*': { does: 'Opens that case.', to: 'web-case-in-design' },
        'Start a new order': { does: 'Starts a new order.', to: 'web-new-order' },
      },
      tips: [
        'The four tiles at the top show active cases, designs waiting for approval, average turnaround and credits left.',
        'In each "Needs your attention" row, the button says exactly what to do next.',
        'When nothing needs the dentist, the page says "Nothing needs you right now".',
      ],
    },

    /* ───────────── Ordering a design ───────────── */
    'web-new-order': {
      purpose:
        'Sends a new case to the designers in three steps: Upload, Details, Review. This first step is for the scan files and any notes.',
      reach: 'Click "New order" in the left menu or at the top of Home.',
      ctas: {
        Home: { does: 'Leaves the order and goes back to Home. Uploaded files are kept as a draft.', to: 'web-home' },
        '1 Upload': {
          does: 'The steps of the order. Click a step you have already done to go back to it.',
        },
        browse: {
          does: 'Opens your computer’s files to pick scans (first box) or photos and PDFs (second box). You can also drag files onto the box.',
        },
        'Comment for the designer (optional)': {
          does: 'Type anything the designer should know: margins, contacts, shade.',
        },
        Record: { does: 'Records a spoken note with your microphone (up to 2 minutes).' },
        'Attach audio': { does: 'Adds a sound file you already have as a voice note.' },
        Back: { does: 'Goes back one step.' },
        Continue: {
          does: 'Goes to the next step (Details, then Review). It works once at least one scan is uploaded.',
        },
      },
      tips: [
        'Scans can be STL, PLY, OBJ or ZIP, up to 150 MB each, 5 files at most. Photos and PDFs up to 50 MB each.',
        'After upload, an automatic scan check looks for holes and low detail.',
        'On the last step, "Submit order" sends it. You pay nothing until you approve the design.',
      ],
    },

    /* ───────────── Your cases ───────────── */
    'web-cases': {
      purpose:
        'The list of every case the clinic has sent. Tabs, search and filters help find one quickly.',
      reach: 'Click "Cases" in the left menu.',
      ctas: {
        'Active *': { does: 'Shows cases still being worked on.' },
        'To approve *': { does: 'Shows designs waiting for your approval.' },
        'Done *': { does: 'Shows finished cases.' },
        All: { does: 'Shows every case.' },
        'Search by case ID, exact patient reference, or tooth number': {
          does: 'Type a case number, the exact patient reference, or a tooth number to find a case.',
        },
        'Case type': { does: 'Shows only one kind of case, for example crowns.' },
        Turnaround: { does: 'Shows only one speed: Standard, Express or Rush.' },
        'DC-*': {
          does: 'Opens that case’s page.',
          to: 'web-case-preview',
        },
      },
      tips: ['"Due in" shows how long until the design is due. "Overdue" means it is late.'],
    },
    'web-case-draft': {
      purpose:
        'A case that was started but never sent. The designers cannot see it yet.',
      reach: 'Open the case from Cases; drafts show the "Draft" label.',
      ctas: {
        'Continue order': {
          does: 'Opens the order again where you left off, so you can finish and submit it.',
          to: 'web-new-order',
        },
      },
      tips: [
        'A draft is also made when a scan is imported from Connected scanners.',
        'If the scan check says "Needs a rescan", a new scan is the safest choice. You can usually still send, unless your clinic is set up to stop it.',
      ],
    },
    'web-case-in-design': {
      purpose:
        'A designer is working on the case. The dentist can chat with the design team, leave notes, and see the prescription, scans, due time and every step so far.',
      reach: 'Open the case from Cases, Home or an alert.',
      ctas: {},
      tips: [
        'The "Due" line shows when the design should be ready.',
        'The chat at the top and the Notes box both reach the design team. Use the chat for quick questions.',
        'We send an alert when the design is ready to check.',
      ],
    },
    'web-case-on-hold': {
      purpose:
        'The designer needs something before they can go on: an answer, a better scan or more files. The due-time clock is paused until the dentist replies.',
      reach: 'Click "Upload files" on Home, or open a case marked "Info needed".',
      ctas: {
        'Your answer': {
          does: 'Type your answer to the question shown at the top. It goes into the case chat.',
        },
        browse: {
          does: 'Opens your computer’s files so you can add the scan or file the designer asked for. One box per kind of file.',
        },
        'Resubmit without new files': {
          does: 'Sends the case back to the designer. The button says "Send answer" once you type an answer, or "Send for checking" once you add files.',
        },
      },
      tips: [
        'The case goes back to the same designer.',
        'The due-time clock starts again when you send.',
      ],
    },
    'web-case-revision': {
      purpose:
        'The dentist asked for changes, and the designer is making a new draft. The page shows what was asked: the problems ticked, the comment, photos and voice notes.',
      reach: 'Open the case from Cases after sending a change request.',
      ctas: {
        'Attached image': { does: 'A picture sent in the chat. Click it to see it full size.' },
        'Show *': { does: 'Opens the photo you attached to the change request.' },
        'Play voice note*': { does: 'Plays the voice note you recorded with the change request.' },
      },
      tips: [
        'Revisions keep the original due time.',
        'We send an alert when the new draft is ready.',
      ],
    },
    'web-case-cancelled': {
      purpose:
        'A case that was stopped. Nothing more happens on it; the page is only for looking back.',
      reach: 'Open the case from Cases (the "All" tab).',
      ctas: {},
      tips: ['A cancelled case cannot be restarted. Send a new order if the work is needed later.'],
    },

    /* ───────────── Checking and approving ───────────── */
    'web-case-preview': {
      purpose:
        'The designer has sent a draft and it is ready to check. The box at the top leads to the 3D review page.',
      reach: 'Click "Review" on Home, an alert, or the case in Cases (the "To approve" tab).',
      ctas: {
        'View design': {
          does: 'Opens the 3D review page, where you check, approve or ask for changes.',
          to: 'web-case-review',
        },
      },
      tips: ['The printable files stay locked until the design is approved and paid.'],
    },
    'web-case-review': {
      purpose:
        'The protected 3D preview of the design. The dentist turns and zooms the model, marks spots with pins, and then approves it or asks for changes.',
      reach: 'Click "View design" on the case, or "Review & approve" on Home.',
      ctas: {
        Case: { does: 'Goes back to the case page.', to: 'web-case-preview' },
        'Reset view': { does: 'Puts the model back to the starting position.' },
        Solid: { does: 'Shows the model as a normal solid shape.' },
        Margin: { does: 'Highlights the edges, to check the margin line.' },
        Mesh: { does: 'Shows the fine triangle net the model is made of.' },
        'Add pin': {
          does: 'Then click a spot on the model to place a numbered pin and type a comment for it.',
        },
        'Approve & pay*': {
          does: 'Accepts this version as final and opens the payment page. If plan credits cover it, a credit is used and there is nothing to pay.',
          to: 'web-pay',
        },
        'Request changes': {
          does: 'Opens a form to tell the designer what to fix.',
          to: 'web-case-review-changes',
        },
      },
      tips: [
        'Drag to turn the model, scroll to zoom.',
        'The preview is watermarked and the fitting surface is hidden, so it cannot be used for printing.',
        'Clinical responsibility stays with the prescribing dentist.',
      ],
    },
    'web-case-review-changes': {
      purpose: 'The form for asking the designer to change the design. They send a new draft.',
      reach: 'Click "Request changes" on the 3D review page.',
      ctas: {
        Close: { does: 'Closes the form without sending.', to: 'web-case-review' },
        Margin: { does: 'Tick if the margin (the edge where the crown meets the tooth) needs work.' },
        Contacts: { does: 'Tick if the contact with the neighbouring teeth needs work.' },
        Occlusion: { does: 'Tick if the bite (how the teeth meet) needs work.' },
        'Minimum thickness': { does: 'Tick if the design is too thin in places.' },
        'Anatomy / aesthetics': { does: 'Tick if the shape or look needs work.' },
        'Does not match Rx': { does: 'Tick if the design does not follow your prescription.' },
        Comment: {
          does: 'Explain what should change. Required. Pins without their own text use this comment.',
        },
        'Photos (optional)': { does: 'Add photos that show the problem (up to 25 MB each).' },
        Record: { does: 'Records a spoken explanation with your microphone.' },
        'Attach audio': { does: 'Adds a sound file you already have.' },
        Cancel: { does: 'Closes the form without sending.', to: 'web-case-review' },
        'Send to designer': {
          does: 'Sends the request. The case shows "Changes requested" and the designer is told.',
          to: 'web-case-revision',
        },
      },
    },

    /* ───────────── Paying ───────────── */
    'web-case-pay': {
      purpose:
        'The design is approved but not paid yet (a clinic that pays per case). The box at the top has the pay button.',
      reach: 'Open an approved, unpaid case from Cases or Home.',
      ctas: {
        'Pay *': { does: 'Opens the payment page for this case.', to: 'web-pay' },
      },
      tips: ['The final files unlock as soon as payment clears.'],
    },
    'web-pay': {
      purpose:
        'Choose how to pay for an approved case. On the demo website this is test mode: no money moves.',
      reach: 'Click "Approve & pay" on the review page, or "Pay" on an approved case.',
      ctas: {
        'PAYGO-AWAITING-PAYMENT': {
          does: 'The case number. Goes back to the case page.',
          to: 'web-case-pay',
        },
        'Razorpay*': {
          does: 'Pay online now with UPI, card or net banking. Files unlock straight away.',
        },
        'Bank transfer*': {
          does: 'Pay from your bank with NEFT, RTGS or IMPS. Files unlock after our finance team checks it.',
        },
        'Pay *': {
          does: 'Starts the payment with the chosen method. With bank transfer it shows our bank details instead.',
          to: 'web-payment-status',
        },
      },
      tips: [
        'Outside India, online payment is by card.',
        'If a payment does not finish, no money is taken. Try again.',
        'Prices include taxes. The invoice is emailed after payment.',
      ],
    },
    'web-payment-status': {
      purpose:
        'Shows how a payment went: received, still waiting, or failed. From here the dentist saves a receipt.',
      reach: 'It opens by itself after paying, or from Billing & plan.',
      ctas: {
        'Billing & plan': { does: 'Goes back to Billing & plan.', to: 'web-billing' },
        'Payment receipt (PDF)': { does: 'Saves a receipt for this payment as a PDF file.' },
        'Back to billing': { does: 'Goes back to Billing & plan.', to: 'web-billing' },
      },
      tips: [
        '"Paid" means the money was received.',
        'For a case payment, a "Download files" button takes you back to the case.',
      ],
    },
    'web-bank-transfer': {
      purpose:
        'Our bank details for paying by bank transfer, and the form to tell us the transfer is done.',
      reach: 'Choose "Bank transfer" on the payment page.',
      ctas: {
        'Payment options': { does: 'Goes back to the payment choices.', to: 'web-billing' },
        'Copy *': { does: 'Copies that detail so you can paste it into your bank app.' },
        'Bank reference (UTR)': {
          does: 'Type the transfer reference (UTR) your bank gave you after the transfer.',
        },
        'Attach proof (optional)': {
          does: 'Adds a screenshot or PDF of the transfer (JPG, PNG or PDF, up to 10 MB).',
        },
        'Submit reference': {
          does: 'Sends the reference to our finance team and shows the payment as waiting to be checked.',
          to: 'web-payment-status',
        },
      },
      tips: [
        'Transfer the exact amount and put the payment reference in the remarks.',
        'Finance checks transfers within one business day. Do not pay twice.',
      ],
    },

    /* ───────────── Downloading files ───────────── */
    'web-case-files': {
      purpose:
        'The case is paid (or covered by credits) and the final files are unlocked, ready for the printer or milling machine.',
      reach: 'Open the case from Cases, or click "Download files" after paying.',
      ctas: {
        'Download all': { does: 'Downloads every final file of the case at once.' },
        'Download HTML': {
          does: 'Saves the designer’s 3D file to your computer. It opens in a web browser or in exocad.',
        },
        'Download *': { does: 'Downloads only this one file.' },
      },
      tips: [
        'Download links are short-lived. If one stops working, refresh the page.',
        'Every download is recorded.',
      ],
    },
    'web-case-completed': {
      purpose:
        'A finished case. The final files can still be downloaded at any time.',
      reach: 'Open the case from Cases (the "Done" tab).',
      ctas: {
        'Download all': { does: 'Downloads every final file of the case at once.' },
        'Download HTML': {
          does: 'Saves the designer’s 3D file to your computer. It opens in a web browser or in exocad.',
        },
        'Download *': { does: 'Downloads only this one file.' },
      },
    },

    /* ───────────── Scanners ───────────── */
    'web-scanners': {
      purpose:
        'Brings scans in from a scanner cloud, a share link or email, then turns them into an order in one click.',
      reach: 'Click "Connected scanners" in the left menu.',
      ctas: {
        Refresh: { does: 'Reloads the list of imported scans.' },
        'Sync now': { does: 'Checks the connected scanner cloud for new scans right now.' },
        'Simulate scan': {
          does: 'Demo only: makes the pretend scanner send a sample scan, to try the flow.',
        },
        Disconnect: {
          does: 'Stops this connection. Asks you to confirm first. Scans and orders you already have stay.',
        },
        'Open DC-*': { does: 'Opens the case made from this scan.', to: 'web-case-draft' },
        'New email address': {
          does: 'Gives you a new private email address to send scans to. It is shown once, so note it down.',
        },
        Connect: { does: 'Connects that scanner cloud to your clinic.' },
        'Download link': { does: 'Paste a download link to a scan file (STL, PLY, OBJ or ZIP).' },
        Import: { does: 'Fetches the file from the link and adds it to "Imported scans".' },
      },
      tips: [
        'For a new scan, type the tooth numbers and click "Create order". A draft order is made for you to finish.',
        'Links from Dexis or Carestream, Medit, Dropbox or Google Drive work.',
        '"Demo scanner cloud" is for trying the flow and is hidden on the live website.',
      ],
    },

    /* ───────────── Plan, credits and bills ───────────── */
    'web-billing': {
      purpose:
        'Everything about money: the current plan and credits left, other plans, buying extra credits, invoices, and a record of every credit used.',
      reach: 'Click "Billing & plan" in the left menu, or the clinic box at the bottom of the menu.',
      ctas: {
        'Cancel plan': {
          does: 'Stops the plan from renewing. Asks you to confirm first. You keep the plan and credits until the period ends.',
        },
        'Change plan': {
          does: 'Switches to this plan. Asks you to confirm first. A cheaper plan starts at the end of the current period.',
        },
        'Your plan': { does: 'Marks the plan you are on now. Nothing to click.' },
        Upgrade: {
          does: 'Moves to this bigger plan now. Asks you to confirm, then you pay only the difference for the days left and get the credits straight away.',
        },
        Buy: {
          does: 'Buys this pack of extra credits. Asks you to confirm, then opens payment. Credits are added when payment clears.',
        },
        'Monthly statements': { does: 'Opens the month-by-month summary.', to: 'web-statements' },
        'Download *': { does: 'Saves that invoice as a PDF file.' },
        'DC-*': { does: 'Opens the case this credit was used for.', to: 'web-case-files' },
      },
      tips: [
        'One credit pays for one standard case.',
        'Only the Owner and Billing roles can buy plans and credits.',
        'Saved cards and auto-pay are not available yet.',
      ],
    },
    'web-statements': {
      purpose:
        'A summary of one month: cases sent, money paid, credits used and the credit balance, with a line for each case.',
      reach: 'Click "Monthly statements" on Billing & plan.',
      ctas: {
        'Billing & plan': { does: 'Goes back to Billing & plan.', to: 'web-billing' },
        Month: { does: 'Choose which month to show.' },
        'Download PDF': { does: 'Saves this month’s statement as a PDF file.' },
        'DEMO-*': { does: 'Opens that case.', to: 'web-case-in-design' },
        'DC-*': { does: 'Opens that case.', to: 'web-case-in-design' },
      },
      tips: ['Times are in UTC, the world standard time.'],
    },

    /* ───────────── Alerts and account ───────────── */
    'web-alerts': {
      purpose:
        'Every update about the clinic’s cases in one place: designs ready, questions from the designer, payments.',
      reach: 'Click "Alerts" in the left menu or the bell at the top.',
      ctas: {
        'Draft *': { does: 'A new design draft is ready. Click the alert to open the case and check it.' },
        'Files ready to download*': { does: 'One alert. Click it to mark it read and open its case.' },
        'Mark all read': { does: 'Marks every alert as read, so the unread number goes away.' },
        All: { does: 'Shows all alerts.' },
        'Unread *': { does: 'Shows only alerts you have not read.' },
        'Design started*': {
          does: 'One alert. Click it to mark it read and open its case.',
          to: 'web-case-in-design',
        },
      },
      tips: ['The page shows the latest 100 alerts. Older updates are on each case.'],
    },
    'web-account': {
      purpose:
        'The dentist’s own settings: name, country, language, sign-in phone and email, team, notifications, data download, account deletion and sign out.',
      reach: 'Click "Account" in the left menu.',
      ctas: {
        Invite: {
          does: 'Opens a form to invite a team member by phone or email and choose their role.',
        },
        'Your name': { does: 'Your name. It is shown to the design team and on invoices.' },
        Country: { does: 'Your country. It decides currency and payment options.' },
        'Save profile': { does: 'Saves the name and country. It works once you change something.' },
        'Export my data': { does: 'Starts making a ZIP file with a copy of your personal data.' },
        'Download ZIP*': { does: 'Downloads the ready data file. It expires after about a week.' },
        'Change language': { does: 'Changes the language of the website, app and notifications.' },
        'Product news and offers by email*': {
          does: 'Tick to get news and offers by email. Case and payment alerts are always sent.',
        },
        terms: { does: 'Opens the terms you accepted.' },
        'privacy policy': { does: 'Opens the privacy policy you accepted.' },
        Change: {
          does: 'Changes your sign-in phone or email. A code goes to both the new and the current one to prove it is you.',
        },
        'Delete my account': {
          does: 'Asks to delete your account. Asks you to confirm. It happens after a 30-day grace period, and you can cancel before then.',
        },
        'Push notifications': { does: 'Turns case updates on your phone (the app) on or off.' },
        Email: { does: 'Turns case, payment and invoice emails on or off.' },
        WhatsApp: { does: 'WhatsApp updates. Coming soon on the website; turn them on in the phone app.' },
        'Sign out': { does: 'Signs you out of this browser only.', to: 'web-login' },
        'Sign out of all devices': {
          does: 'Signs you out everywhere: this browser, the phone app and other computers. Asks you to confirm first.',
          to: 'web-login',
        },
      },
      tips: [
        'Only Owners and Admins can see and manage the team.',
        'Roles: Owner does everything; Dentist orders, approves and pays; Member orders and uploads only; Billing pays and sees invoices.',
      ],
    },

    /* ───────────── Help ───────────── */
    'web-help': {
      purpose:
        'The help centre for dentists: step-by-step guides and short videos for the website and the phone app, plus a printable guide.',
      reach: 'Click "Help centre" at the bottom of the left menu.',
      ctas: {
        'DentaCarve home': { does: 'Opens the public DentaCarve website.' },
        'Services*': { does: 'Links in the top menu of the public website.' },
        'Sign in': { does: 'Opens the sign-in page.', to: 'web-login' },
        'Send a case': { does: 'Opens a new order (asks you to sign in first if needed).', to: 'web-new-order' },
        Home: { does: 'Opens the public DentaCarve website.' },
        'Printable guide (PDF)': { does: 'Opens the whole dentist guide as a PDF to print or save.' },
        'Getting started': {
          does: 'Jumps to one topic on this page (Getting started, Sending cases, and so on).',
        },
        'Website*': { does: 'Opens a guide for the website, with a short video.' },
        'Phone app*': { does: 'Opens a guide for the phone app, with a short video.' },
      },
    },
  },
};
