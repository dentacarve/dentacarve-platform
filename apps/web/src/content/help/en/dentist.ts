/**
 * Help centre (English) for dentists and clinics: the phone app and the website.
 * Labels match apps/mobile/src/i18n/locales/en and apps/web/src/lib/i18n/messages/en.
 * Other languages copy these ids and step ids exactly.
 */
import type { HelpArticle, HelpSection } from '../types';

export const sections: HelpSection[] = [
  { id: 'getting-started', audience: 'dentist', title: 'Getting started', order: 1 },
  { id: 'sending-cases', audience: 'dentist', title: 'Sending cases', order: 2 },
  {
    id: 'working-with-designer',
    audience: 'dentist',
    title: 'Working with your designer',
    order: 3,
  },
  {
    id: 'approve-pay-download',
    audience: 'dentist',
    title: 'Check, approve, pay and download',
    order: 4,
  },
  { id: 'billing-plans', audience: 'dentist', title: 'Billing, plans and credits', order: 5 },
  { id: 'account-team', audience: 'dentist', title: 'Your account and team', order: 6 },
  {
    id: 'scanners-whatsapp',
    audience: 'dentist',
    title: 'Scanners and WhatsApp',
    order: 7,
  },
];

export const articles: HelpArticle[] = [
  /* ───────────────────────────── Getting started ───────────────────────────── */
  {
    id: 'dentist-how-it-works-web',
    audience: 'dentist',
    platform: 'web',
    section: 'getting-started',
    title: 'How DentaCarve works',
    summary:
      'DentaCarve turns your intraoral scan into a ready-to-print or ready-to-mill design file. You see the design first and pay only after you approve it.',
    steps: [
      {
        id: 'upload',
        say: 'Upload the scans from your scanner and say what you need, for example a crown on tooth 36.',
        more: 'A scan is the 3D file your intraoral scanner exports, usually STL, PLY or OBJ. You can also send a ZIP.',
      },
      {
        id: 'design',
        say: 'A designer starts on your case and makes the design, usually in 2 to 10 hours.',
        more: 'A traditional lab often takes 2 to 3 days. You choose the speed: Standard, Express or Rush.',
      },
      {
        id: 'chat',
        say: 'Chat with your designer about the case at any time, day or night.',
        more: 'The chat is inside each case, so every message stays with the right patient file.',
      },
      {
        id: 'preview',
        say: 'When we alert you, open the protected 3D preview and check the design.',
        more: 'You can turn it, zoom in and look at the margins and contacts. The preview is watermarked and cannot be printed.',
      },
      {
        id: 'decide',
        say: 'Approve the design, or ask for changes and the designer sends a new draft.',
      },
      {
        id: 'pay',
        say: 'Pay for the case online or by bank transfer, or use the credits from your plan.',
        more: 'In India you can pay with UPI, card or net banking. In other countries you pay by card. Bank transfer works everywhere.',
      },
      {
        id: 'download',
        say: 'Download the final files and send them to your printer or milling machine.',
        more: 'The final files are the full STL files your printer or mill can make. They unlock as soon as payment clears.',
      },
    ],
    tips: [
      'You use one account on the phone app and on the website. Your cases are the same in both.',
      'You never pay before you see the design.',
      'Clinical responsibility for the restoration stays with you, the prescribing dentist.',
    ],
    video: true,
  },
  {
    id: 'dentist-sign-in-web',
    audience: 'dentist',
    platform: 'web',
    section: 'getting-started',
    title: 'Sign in on the website',
    summary:
      'DentaCarve has no passwords. You sign in with a one-time code sent to your mobile number or email.',
    needs: ['The mobile number or email your clinic uses with DentaCarve.'],
    steps: [
      {
        id: 'open',
        say: 'Go to dentacarve.com and click “Sign in”.',
      },
      {
        id: 'method',
        say: 'Choose “Phone” or “Email”.',
        more: 'Use whichever you gave when you joined. Both lead to the same account.',
      },
      {
        id: 'identifier',
        say: 'Type your mobile number or email, then click “Send code”.',
        more: 'For a mobile number, first check the country code on the left (for example +91 for India).',
      },
      {
        id: 'code',
        say: 'Type the 6-digit code we sent you.',
        more: 'The code arrives by SMS or email within a minute. No code? Wait for the timer, then click “Resend code”.',
      },
      {
        id: 'verify',
        say: 'The code is checked as soon as you type the last digit, and your dashboard opens.',
        more: 'If it does not open by itself, click “Verify and sign in”.',
      },
    ],
    tips: [
      'The first time you sign in, we ask a few questions to set up your practice. It takes under a minute.',
      'Typed the wrong number? Click “Use a different number” and start again.',
      'Too many wrong codes lock sign-in for a few minutes. Wait, then try again.',
    ],
    video: true,
  },
  {
    id: 'dentist-sign-in-app',
    audience: 'dentist',
    platform: 'app',
    section: 'getting-started',
    title: 'Sign in on the phone app',
    summary:
      'The app has no passwords. You sign in with a 6-digit code sent to your mobile number or email.',
    needs: [
      'The DentaCarve app installed on your phone.',
      'The mobile number or email your clinic uses with DentaCarve.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Open the DentaCarve app. You see “Sign in to approve cases on the go”.',
      },
      {
        id: 'country',
        say: 'Tap the country code next to “Mobile number” and pick your country.',
        more: 'Want to use email instead? Tap “Use email instead” and type your email.',
      },
      {
        id: 'number',
        say: 'Type your mobile number and tap “Send code”.',
      },
      {
        id: 'code',
        say: 'Type the 6-digit code from the SMS or email into the boxes under “Enter the code”.',
        more: 'No code after the timer? Tap “Resend”. Wrong number? Tap “Change”.',
      },
      {
        id: 'verify',
        say: 'Tap “Verify and sign in”. Your cases open.',
      },
    ],
    tips: [
      'New to DentaCarve? Sign in with your number and the app helps you set up your practice.',
      'Joining an existing clinic? Ask the clinic owner or admin to invite you first. Then you skip the setup.',
      'Too many wrong codes lock sign-in for a few minutes. Wait, then try again.',
      'You can change the app language from the language button on the sign-in screen.',
    ],
    video: true,
  },
  {
    id: 'dentist-skip-login-app',
    audience: 'dentist',
    platform: 'app',
    section: 'getting-started',
    title: 'Look around the app before you sign in',
    summary:
      'You can open the app and read how DentaCarve works before you sign in. Sign in when you are ready to send a case.',
    steps: [
      {
        id: 'skip',
        say: 'On the sign-in screen, tap “Skip for now”.',
      },
      {
        id: 'home',
        say: 'Scroll the Home tab to read how it works, the case types, prices and common questions.',
      },
      {
        id: 'tabs',
        say: 'Tap another tab, such as “Cases”, to see what it does.',
        more: 'Without signing in, these tabs only show a short message, for example “Your cases live here”.',
      },
      {
        id: 'sign-in',
        say: 'When you are ready, tap “Sign in”.',
      },
    ],
    tips: [
      'Only the Home tab works fully before you sign in.',
      'You need to sign in to send a case, approve a design or pay.',
    ],
    video: true,
  },
  {
    id: 'dentist-set-up-practice-app',
    audience: 'dentist',
    platform: 'app',
    section: 'getting-started',
    title: 'Set up your practice in the app',
    summary:
      'The first time you sign in, you tell us your name and your practice. This sets your invoices and your billing currency.',
    needs: ['You signed in for the first time and were not invited by a clinic.'],
    steps: [
      {
        id: 'name',
        say: 'Under “Set up your practice”, type your name in “Your name”.',
      },
      {
        id: 'type',
        say: 'Under “You are a”, tap “Clinic”, “Lab” or “Individual”.',
      },
      {
        id: 'practice',
        say: 'Type your clinic, lab or practice name.',
        more: 'This name is printed on your invoices.',
      },
      {
        id: 'country',
        say: 'Check the “Country”. It sets the currency you pay in.',
        more: 'For example, India bills in rupees. Choose carefully: the currency is used for all your cases.',
      },
      {
        id: 'terms',
        say: 'Tick the box to accept the Terms of Service and Privacy Policy.',
        more: 'In the app, this box also confirms you have your patients’ consent to share their scans for design.',
      },
      {
        id: 'start',
        say: 'Tap “Start ordering”. You are ready to send your first case.',
      },
    ],
    tips: [
      'Product news by email is optional. You can leave that box empty.',
      'If a clinic invited you, you skip this screen and join their practice.',
    ],
    video: true,
  },
  {
    id: 'dentist-set-up-practice-web',
    audience: 'dentist',
    platform: 'web',
    section: 'getting-started',
    title: 'Set up your practice on the website',
    summary:
      'The first time you sign in, you tell us your name and your practice. This sets your invoices and your billing currency.',
    needs: ['You signed in for the first time and were not invited by a clinic.'],
    steps: [
      {
        id: 'name',
        say: 'Under “Set up your practice”, type your name in “Your name”.',
      },
      {
        id: 'type',
        say: 'Under “You are a”, click “Clinic”, “Lab” or “Individual”.',
      },
      {
        id: 'practice',
        say: 'Type your practice name.',
        more: 'This name is shown on your invoices.',
      },
      {
        id: 'country',
        say: 'Choose your “Country”. It sets the currency you pay in.',
      },
      {
        id: 'terms',
        say: 'Tick “I accept the terms of service and privacy policy”.',
      },
      {
        id: 'start',
        say: 'Click “Start ordering”. Your dashboard opens.',
      },
    ],
    tips: [
      'Product news by email is optional.',
      'Invited by a clinic? You skip this page and join their practice.',
    ],
    video: true,
  },
  {
    id: 'dentist-language-app',
    audience: 'dentist',
    platform: 'app',
    section: 'getting-started',
    title: 'Change the app language',
    summary:
      'The app works in English, Arabic, French and Russian. Pick the language you read best.',
    steps: [
      {
        id: 'account',
        say: 'Tap the “Account” tab.',
      },
      {
        id: 'language',
        say: 'Scroll down to “Language”.',
      },
      {
        id: 'pick',
        say: 'Choose English, العربية, Français or Русский. The words change straight away.',
      },
      {
        id: 'restart',
        say: 'If you switched to or from Arabic, tap “OK”, then close the app completely and open it again.',
        more: 'Arabic reads right to left. The screens turn around the next time the app opens.',
      },
    ],
    tips: [
      'You can also change the language from the language button on the sign-in screen.',
      'Case types and status words change language too. Your own notes stay as you wrote them.',
    ],
    video: true,
  },
  {
    id: 'dentist-language-web',
    audience: 'dentist',
    platform: 'web',
    section: 'getting-started',
    title: 'Change the website language',
    summary:
      'The website works in English, Arabic, French and Russian. Your choice is also used for the app and your notifications.',
    steps: [
      {
        id: 'account',
        say: 'Click “Account” in the menu on the left.',
      },
      {
        id: 'language',
        say: 'Find “Language” in the “Profile” box.',
        more: 'The language menu is also in the side menu, so you can change it from any page.',
      },
      {
        id: 'pick',
        say: 'Choose your language. You see “Language updated”.',
      },
    ],
    tips: [
      'When you are signed in, the language you choose is also used for the app and for your emails and messages.',
      'Arabic pages read from right to left.',
    ],
    video: true,
  },
  {
    id: 'dentist-home-app',
    audience: 'dentist',
    platform: 'app',
    section: 'getting-started',
    title: 'The Home tab in the app',
    summary:
      'The Home tab is your starting point. It shows the main buttons and explains how DentaCarve works.',
    steps: [
      {
        id: 'tabs',
        say: 'Look at the tabs at the bottom: Home, Cases, New, Alerts and Account.',
      },
      {
        id: 'send',
        say: 'Tap “Send a case” to start a new order.',
      },
      {
        id: 'cases',
        say: 'Tap “Go to my cases” to see your cases.',
      },
      {
        id: 'how',
        say: 'Scroll down to “How it works” to see the four steps from scan to print-ready file.',
      },
      {
        id: 'scroll',
        say: 'Scroll down to see case types, turnaround speeds and prices, and common questions.',
      },
    ],
    tips: [
      'A red number on the Alerts tab shows how many new alerts you have.',
      'Prices are shown in your billing currency.',
    ],
    video: true,
  },
  {
    id: 'dentist-home-web',
    audience: 'dentist',
    platform: 'web',
    section: 'getting-started',
    title: 'Your dashboard on the website',
    summary:
      'The dashboard shows what needs you today: designs to approve, files to upload and cases to pay.',
    steps: [
      {
        id: 'tiles',
        say: 'Look at the four tiles at the top: “Active cases”, “Awaiting your approval”, turnaround and credits.',
        more: '“Avg turnaround this month” is the average time from scan to preview. “Credits left” shows your plan credits.',
      },
      {
        id: 'attention',
        say: 'Under “Needs your attention”, click the button on any case that waits for you.',
        more: 'The button says what to do: “Review & approve”, “Upload files”, “Pay & unlock” or “View status”.',
      },
      {
        id: 'recent',
        say: 'Check “Recent cases” and click “View all” to see every case.',
      },
      {
        id: 'activity',
        say: 'Check “Recent activity” for the latest updates, or click “All alerts”.',
      },
    ],
    tips: [
      'Nothing to do? You see “Nothing needs you right now”. We alert you when a preview is ready.',
      'Use the menu on the left to reach New order, Cases, Connected scanners, Billing & plan, Alerts and Account.',
    ],
    video: true,
  },

  /* ───────────────────────────── Sending cases ───────────────────────────── */
  {
    id: 'dentist-new-order-app',
    audience: 'dentist',
    platform: 'app',
    section: 'sending-cases',
    title: 'Send a new case from the app',
    summary:
      'Send your scans and prescription to a designer in three short steps: upload, case details, review.',
    needs: [
      'The scan files exported from your scanner, saved on your phone or in Files, Drive or AirDrop.',
      'Any role except Billing can send a case.',
    ],
    steps: [
      {
        id: 'new',
        say: 'Tap the “New” tab.',
      },
      {
        id: 'add-scan',
        say: 'Under “Scan file”, tap “Add” and pick your scan files.',
        more: 'Scans can be STL, PLY, OBJ or ZIP, up to 150 MB each, up to 5 files. STL is the 3D file most scanners export.',
      },
      {
        id: 'add-other',
        say: 'If you have photos or a PDF, add them under “Other attachments”.',
        more: 'PDF, JPG or PNG, up to 50 MB each, up to 10 files. This is optional.',
      },
      {
        id: 'comment',
        say: 'Type anything the designer should know in “Comment for the designer”.',
        more: 'For example margins, contacts or shade notes. This is optional.',
      },
      {
        id: 'voice',
        say: 'Or tap “Record a voice note”, speak, then tap “Stop recording”.',
        more: 'A voice note can be up to 2 minutes. This is optional.',
      },
      {
        id: 'continue-1',
        say: 'Wait for the “Scan check” result, then tap “Continue”.',
      },
      {
        id: 'type',
        say: 'Under “What are we designing?”, tap the case type, for example Crown.',
      },
      {
        id: 'teeth',
        say: 'Under “Teeth”, tap each tooth on the chart.',
        more: 'The chart uses FDI numbering, the two-digit tooth numbers, for example 36. Tap “Clear” to start again. Bridge teeth must be next to each other.',
      },
      {
        id: 'rx',
        say: 'Fill in the “Prescription”, such as shade, material and how it will be made.',
        more: 'Fields marked with a star are required. Implant cases also ask for the implant system and scan body.',
      },
      {
        id: 'ref',
        say: 'Type your chart number in “Patient reference”. Never type the patient’s name.',
      },
      {
        id: 'turnaround',
        say: 'Under “Turnaround”, choose Standard, Express or Rush, then tap “Continue”.',
        more: 'Standard is about 24 hours, Express about 8 hours and Rush 2 to 3 hours. Each shows its price and due time.',
      },
      {
        id: 'review',
        say: 'Check the summary on “Review & submit”.',
        more: 'You see “Your plan pays for this case” if credits cover it, or the total you pay after you approve the design.',
      },
      {
        id: 'submit',
        say: 'Tap “Submit order”. You see “Order sent”.',
      },
      {
        id: 'track',
        say: 'Tap “Track case” to follow it.',
      },
    ],
    tips: [
      'You pay nothing now. You pay only after you approve the design.',
      'Closed the order by mistake? Your draft and files are kept. Open the case from the Cases tab to finish it.',
      'Rush has limited slots. If it is full, choose Express.',
      'Clear aligner setups and smile designs do not need teeth chosen.',
    ],
    video: true,
  },
  {
    id: 'dentist-new-order-web',
    audience: 'dentist',
    platform: 'web',
    section: 'sending-cases',
    title: 'Send a new case from the website',
    summary:
      'Send your scans and prescription to a designer in three steps: Upload, Details and Review. You can send several cases in one order.',
    needs: [
      'The scan files exported from your scanner, saved on your computer.',
      'Any role except Billing can send a case.',
    ],
    steps: [
      {
        id: 'new',
        say: 'Click “New order” in the menu on the left.',
      },
      {
        id: 'drag',
        say: 'Drag your scan files into the box that says “Drag scans here or browse”.',
        more: 'Scans can be STL, PLY, OBJ or ZIP, up to 150 MB each, up to 5 files. Big files upload in parts and continue if your internet drops.',
      },
      {
        id: 'other',
        say: 'Add photos or a PDF under “Other attachments” if you have them.',
        more: 'PDF, JPG or PNG, up to 50 MB each, up to 10 files. Optional.',
      },
      {
        id: 'comment',
        say: 'Type any notes in “Comment for the designer”.',
      },
      {
        id: 'voice',
        say: 'To speak your notes, click “Record”, or click “Attach audio” to add a sound file.',
        more: 'Up to 2 minutes and 20 MB. Optional.',
      },
      {
        id: 'continue-1',
        say: 'Wait for the scan check, then click “Continue”.',
      },
      {
        id: 'type',
        say: 'Under “What are we designing?”, choose the case type.',
      },
      {
        id: 'teeth',
        say: 'Click each tooth on the chart under “Select the teeth”.',
        more: 'The chart uses FDI numbering, the two-digit tooth numbers, for example 36.',
      },
      {
        id: 'rx',
        say: 'Fill in the “Prescription”: shade, material, manufacturing method and notes.',
      },
      {
        id: 'ref',
        say: 'Type your chart number in “Patient reference”. Never type the patient’s name.',
      },
      {
        id: 'turnaround',
        say: 'Choose the turnaround: Standard, Express or Rush. Then click “Continue”.',
        more: 'The order summary on the right shows the price and the due date if you submit now.',
      },
      {
        id: 'another',
        say: 'To send another patient in the same order, click “Add another case to this order”.',
        more: 'Optional. Each case gets its own scans, details and price.',
      },
      {
        id: 'submit',
        say: 'Check everything under “Review & submit”, then click “Submit order”.',
      },
      {
        id: 'done',
        say: 'You see “Order sent”. Click “Track this case” to follow it.',
      },
    ],
    tips: [
      'You pay nothing now. You pay only after you approve the design.',
      'File names are de-identified when they upload, so patient names in file names are removed.',
      'You can pause, resume, retry or remove a file while it uploads.',
      'Prices are locked when you submit.',
      'Left the page? Your draft is kept. Open it from Cases and click “Continue order”.',
    ],
    video: true,
  },
  {
    id: 'dentist-scan-check-app',
    audience: 'dentist',
    platform: 'app',
    section: 'sending-cases',
    title: 'Understand the scan check in the app',
    summary:
      'After you upload a scan, we check it for holes, missing areas and low detail. This stops delays later.',
    needs: ['At least one scan file added to a new order.'],
    steps: [
      {
        id: 'wait',
        say: 'After the upload, wait a few seconds while you see “Checking your scans…”.',
      },
      {
        id: 'read',
        say: 'Read the result on the “Scan check” card.',
        more: '“Looks good” means all is fine. “Check warnings” means you can send, but the designer may ask for a rescan. “Needs a rescan” means the designer will very likely need a new scan. You can usually still send; if your clinic’s settings require it, you can send only after uploading a better scan.',
      },
      {
        id: 'time',
        say: 'See the “Estimated design time” for your case.',
      },
      {
        id: 'again',
        say: 'If you replaced a file, tap “Check again”.',
      },
    ],
    tips: [
      'If the result is “Needs a rescan”, scan the patient again or export a better file, then upload it.',
      'Some file types, such as ZIP, are checked by our team instead.',
    ],
    video: true,
  },
  {
    id: 'dentist-scan-check-web',
    audience: 'dentist',
    platform: 'web',
    section: 'sending-cases',
    title: 'Understand the scan check on the website',
    summary:
      'After you upload a scan, we check it for holes, missing areas and low detail before a designer starts.',
    needs: ['At least one scan file added to a new order.'],
    steps: [
      {
        id: 'wait',
        say: 'After the upload, wait a few seconds for the “Scan check” box.',
      },
      {
        id: 'read',
        say: 'Read the result: “Scans look good”, “Check these scans” or “Needs a rescan”.',
        more: '“Check these scans” means you can still send, but a rescan may be asked for. “Needs a rescan” means a new scan is strongly advised. You can usually still send, unless your clinic’s settings stop it until you upload a better scan.',
      },
      {
        id: 'issues',
        say: 'Read the problems listed under each file.',
      },
      {
        id: 'again',
        say: 'After you fix or replace a file, click “Check again”.',
      },
    ],
    tips: [
      'The box also shows the estimated design time.',
      'A file we cannot check automatically is checked by our team instead.',
    ],
    video: true,
  },
  {
    id: 'dentist-case-list-app',
    audience: 'dentist',
    platform: 'app',
    section: 'sending-cases',
    title: 'See all your cases in the app',
    summary: 'The Cases tab shows every case and tells you which ones need you.',
    steps: [
      {
        id: 'open',
        say: 'Tap the “Cases” tab.',
      },
      {
        id: 'stats',
        say: 'Look at the numbers at the top: Active, In design, Needs you and Done.',
      },
      {
        id: 'filter',
        say: 'Tap “Active”, “Needs you” or “Done” to filter the list.',
      },
      {
        id: 'callout',
        say: 'Cases waiting for you show “Review now” on their card. Tap it to check the design.',
      },
      {
        id: 'open-case',
        say: 'Tap any case to open it.',
      },
      {
        id: 'refresh',
        say: 'Pull the list down to refresh it.',
      },
    ],
    tips: [
      'Each case shows its status, such as “In design” or “Preview ready”, and a “Due in” timer.',
      '“Clock paused” means we are waiting for something from you.',
      'The plan chip at the top shows your credits left, or “Pay per case”.',
    ],
    video: true,
  },
  {
    id: 'dentist-case-list-web',
    audience: 'dentist',
    platform: 'web',
    section: 'sending-cases',
    title: 'Find a case on the website',
    summary: 'The Cases page lists every case. Use tabs, search and filters to find one fast.',
    steps: [
      {
        id: 'open',
        say: 'Click “Cases” in the menu on the left.',
      },
      {
        id: 'tabs',
        say: 'Click a tab: “Active”, “To approve”, “Done” or “All”.',
      },
      {
        id: 'search',
        say: 'Type a case ID, a patient reference or a tooth number in the search box.',
        more: 'The patient reference must match exactly. A tooth number uses FDI, for example 16.',
      },
      {
        id: 'filter',
        say: 'Use the filters to show one case type or one turnaround.',
      },
      {
        id: 'open-case',
        say: 'Click a case to open it.',
      },
    ],
    tips: [
      'The “Due in” column shows how long until the design is due. “Overdue” means it is late.',
    ],
    video: true,
  },
  {
    id: 'dentist-case-detail-app',
    audience: 'dentist',
    platform: 'app',
    section: 'sending-cases',
    title: 'Open a case in the app',
    summary:
      'The case page shows everything about one case: its status, details, scans, designs and files.',
    needs: ['A case you sent.'],
    steps: [
      {
        id: 'open',
        say: 'In the “Cases” tab, tap the case.',
      },
      {
        id: 'banner',
        say: 'Read the coloured box at the top. It tells you what to do next.',
        more: 'For example “Draft 1 is ready” with “View design”, or “Approved — pay to unlock files” with a pay button.',
      },
      {
        id: 'facts',
        say: 'Check the details: Turnaround, Due, Teeth, Price, Files and Patient ref.',
      },
      {
        id: 'status',
        say: 'Scroll to “Status” to see each step of the case with its time.',
      },
      {
        id: 'drafts',
        say: 'Under “Design drafts”, tap “View 3D” to open any draft the designer sent.',
      },
      {
        id: 'chat',
        say: 'Tap “Chat with designer” to send a message about this case.',
      },
    ],
    tips: [
      'A draft order that was not sent shows “Draft — not sent yet”. Tap “Submit order” to send it.',
      '“Your scans” lists the files you uploaded.',
      'Cancelling a case is done on the website.',
    ],
    video: true,
  },
  {
    id: 'dentist-case-detail-web',
    audience: 'dentist',
    platform: 'web',
    section: 'sending-cases',
    title: 'Open a case on the website',
    summary:
      'The case page shows everything about one case: status, prescription, scans, designs, notes, chat and final files.',
    needs: ['A case you sent.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Cases”, then click the case.',
      },
      {
        id: 'banner',
        say: 'Read the box at the top. It tells you what to do next.',
        more: 'For example “Draft 1 is ready” with “View design”, or “Approved — pay to unlock files” with a pay button.',
      },
      {
        id: 'summary',
        say: 'Check the “Summary”: turnaround, due time, teeth, price and files.',
      },
      {
        id: 'drafts',
        say: 'Under “Design drafts”, click “View 3D” or “Download HTML” to see a draft.',
      },
      {
        id: 'notes',
        say: 'In “Notes”, type a message to the design team and click “Send”.',
      },
      {
        id: 'chat',
        say: 'Use “Chat with your designer” on the same page to talk about the case.',
      },
    ],
    tips: [
      'A draft order that was not sent shows “Continue order”. Click it to finish and submit.',
      'Never write patient names. Use the case ID.',
    ],
    video: true,
  },
  {
    id: 'dentist-info-needed-web',
    audience: 'dentist',
    platform: 'web',
    section: 'sending-cases',
    title: 'Answer a question or send files when a case says “Info needed”',
    summary:
      'Sometimes the designer has a question, or the team needs a better scan. The timer pauses until you reply, and the case goes back to the same designer.',
    needs: ['A case with the status “Info needed”.'],
    steps: [
      {
        id: 'open',
        say: 'On your dashboard, click “Upload files” next to the case.',
        more: 'Or open the case from Cases. You see the “Info needed” box.',
      },
      {
        id: 'read',
        say: 'Read the question at the top of the “Info needed” box.',
      },
      {
        id: 'answer',
        say: 'Type your answer under “Your answer”.',
        more: 'Your answer goes into the case chat, so the designer sees it right away.',
      },
      {
        id: 'upload',
        say: 'If they asked for files, add them in the boxes below.',
      },
      {
        id: 'send',
        say: 'Click “Send answer”.',
        more: 'With only new files, the button says “Send for checking”. With neither, it says “Resubmit without new files”.',
      },
    ],
    tips: [
      'The due-time clock is paused while the case says “Info needed”. It starts again when you send.',
      'You can do this in the phone app too: open the case and use the “Info needed” card.',
    ],
    video: true,
  },
  {
    id: 'dentist-cancel-case-web',
    audience: 'dentist',
    platform: 'web',
    section: 'sending-cases',
    title: 'Cancel a case',
    summary: 'Stop a case you no longer need. The design team stops work on it.',
    needs: ['The Owner, Admin or Dentist role.'],
    steps: [
      {
        id: 'open',
        say: 'Open the case on the website.',
      },
      {
        id: 'cancel',
        say: 'Click “Cancel this case”.',
      },
      {
        id: 'reason',
        say: 'Type why you are cancelling, if you want to.',
      },
      {
        id: 'confirm',
        say: 'Click “Cancel case” to confirm.',
      },
    ],
    tips: [
      'A case already in design may still be charged under your plan terms.',
      'Cancelling cannot be undone. Send a new order if you need the work later.',
    ],
    video: true,
  },

  /* ─────────────────────── Working with your designer ─────────────────────── */
  {
    id: 'dentist-chat-app',
    audience: 'dentist',
    platform: 'app',
    section: 'working-with-designer',
    title: 'Chat with your designer in the app',
    summary:
      'Each case has its own chat with the design team. Ask questions or explain what you want, at any time.',
    needs: ['A case you sent.'],
    steps: [
      {
        id: 'open',
        say: 'Open the case and tap “Chat with designer”.',
      },
      {
        id: 'type',
        say: 'Type your message in “Write about the case…”.',
      },
      {
        id: 'image',
        say: 'To show something, tap “Attach image” and pick a photo.',
        more: 'Images can be up to 10 MB.',
      },
      {
        id: 'voice',
        say: 'Or record a voice note instead of typing.',
      },
      {
        id: 'send',
        say: 'Tap “Send”.',
      },
    ],
    tips: [
      'You can write before a designer joins. They read it when the case is assigned.',
      'Phone numbers, emails and links are not allowed. A message with contact details is not delivered.',
      'When a case is closed, the chat becomes read-only.',
      'If a message is rude or wrong, tap “Report” under it. The DentaCarve team reviews it.',
    ],
    video: true,
  },
  {
    id: 'dentist-chat-web',
    audience: 'dentist',
    platform: 'web',
    section: 'working-with-designer',
    title: 'Chat with your designer on the website',
    summary:
      'Each case has its own chat with the design team. Ask questions or explain what you want, at any time.',
    needs: ['A case you sent.'],
    steps: [
      {
        id: 'open',
        say: 'Open the case and find “Chat with your designer”.',
      },
      {
        id: 'type',
        say: 'Type your message in “Write about the case…”.',
      },
      {
        id: 'image',
        say: 'To show something, click “Attach image” and choose a picture.',
        more: 'Images can be up to 10 MB.',
      },
      {
        id: 'send',
        say: 'Click “Send”.',
      },
    ],
    tips: [
      'Phone numbers, emails and links are hidden. A message with contact details is not delivered.',
      'Keep each chat about its own case. It is saved with the case.',
      'Voice notes in chat are available in the phone app.',
      'If a message is rude or wrong, click “Report” under it. The DentaCarve team reviews it.',
    ],
    video: true,
  },
  {
    id: 'dentist-alerts-app',
    audience: 'dentist',
    platform: 'app',
    section: 'working-with-designer',
    title: 'Read your alerts in the app',
    summary:
      'Alerts tell you when a preview is ready, when we need something, and when a payment clears.',
    steps: [
      {
        id: 'open',
        say: 'Tap the “Alerts” tab. The number on it shows unread alerts.',
      },
      {
        id: 'tap',
        say: 'Tap an alert to open its case.',
      },
      {
        id: 'read-all',
        say: 'Tap “Mark all read” to clear the unread number.',
      },
    ],
    tips: [
      'Tapping a push notification on your phone also opens the right case.',
      'Turn push alerts on or off under Account, “Notification preferences”.',
    ],
    video: true,
  },
  {
    id: 'dentist-alerts-web',
    audience: 'dentist',
    platform: 'web',
    section: 'working-with-designer',
    title: 'Read your alerts on the website',
    summary:
      'Alerts list previews, payment updates and requests from the design team in one place.',
    steps: [
      {
        id: 'open',
        say: 'Click “Alerts” in the menu on the left.',
      },
      {
        id: 'filter',
        say: 'Click “All” or “Unread”.',
      },
      {
        id: 'open-alert',
        say: 'Click an alert to open its case.',
      },
      {
        id: 'read-all',
        say: 'Click “Mark all read” when you are done.',
      },
    ],
    tips: ['The page shows the latest 100 alerts. Older updates are on each case.'],
    video: true,
  },
  {
    id: 'dentist-notification-settings-app',
    audience: 'dentist',
    platform: 'app',
    section: 'working-with-designer',
    title: 'Choose how we notify you (app)',
    summary: 'Pick push, email or WhatsApp for case updates.',
    steps: [
      {
        id: 'account',
        say: 'Tap the “Account” tab.',
      },
      {
        id: 'prefs',
        say: 'Tap “Notification preferences”.',
      },
      {
        id: 'toggle',
        say: 'Turn “Push notifications”, “Email” or WhatsApp on or off.',
        more: 'WhatsApp messages go to your verified mobile number.',
      },
    ],
    tips: [
      'Security messages, such as sign-in codes, are always sent.',
      'Keep push on so you know the moment a design is ready.',
    ],
    video: true,
  },
  {
    id: 'dentist-notification-settings-web',
    audience: 'dentist',
    platform: 'web',
    section: 'working-with-designer',
    title: 'Choose how we notify you (website)',
    summary: 'Pick push, email or WhatsApp for case updates.',
    steps: [
      {
        id: 'account',
        say: 'Click “Account” in the menu on the left.',
      },
      {
        id: 'section',
        say: 'Scroll to “Notifications”.',
      },
      {
        id: 'toggle',
        say: 'Turn “Push notifications” or “Email” on or off. WhatsApp shows “coming soon” on the website for now.',
      },
    ],
    tips: [
      'To get WhatsApp messages now, turn them on in the phone app.',
      'Account and legal notices are always sent by email.',
      'The Alerts page always gets every update.',
    ],
    video: true,
  },

  /* ─────────────────── Check, approve, pay and download ─────────────────── */
  {
    id: 'dentist-review-3d-app',
    audience: 'dentist',
    platform: 'app',
    section: 'approve-pay-download',
    title: 'Check the 3D design in the app',
    summary:
      'Look at the design from every side before you approve it. The preview is protected and cannot be printed.',
    needs: ['A case with the status “Preview ready”.'],
    steps: [
      {
        id: 'open',
        say: 'Open the case and tap “View design”.',
      },
      {
        id: 'rotate',
        say: 'Swipe to turn the model. Pinch to zoom in and out.',
      },
      {
        id: 'mode',
        say: 'Tap “Solid”, “Margin” or “Mesh” to change the view.',
        more: '“Margin” makes the edges easy to see. “Mesh” shows the surface as a net of small triangles.',
      },
      {
        id: 'html',
        say: 'To see the designer’s own 3D view, tap “Open 3D view (HTML)”.',
        more: 'This is the 3D file from the designer’s software (exocad). You can save or share it.',
      },
      {
        id: 'decide',
        say: 'When you are done, tap “Approve” or “Request changes” at the bottom.',
      },
    ],
    tips: [
      'The preview says “PREVIEW ONLY”. The printable files unlock after you approve and pay.',
      'Check margins, contacts with the next teeth, and the bite.',
    ],
    video: true,
  },
  {
    id: 'dentist-review-3d-web',
    audience: 'dentist',
    platform: 'web',
    section: 'approve-pay-download',
    title: 'Check the 3D design on the website',
    summary:
      'Look at the design from every side on a big screen before you approve it. The preview is protected and cannot be printed.',
    needs: ['A case with the status “Preview ready”.'],
    steps: [
      {
        id: 'open',
        say: 'Open the case and click “View design”.',
        more: 'Or click “Review & approve” on your dashboard.',
      },
      {
        id: 'rotate',
        say: 'Drag the model to turn it. Scroll to zoom.',
      },
      {
        id: 'mode',
        say: 'Under “Display mode”, choose “Solid”, “Margin” or “Mesh”.',
      },
      {
        id: 'reset',
        say: 'Click “Reset view” to bring the model back to the start.',
      },
      {
        id: 'version',
        say: 'Use “Design version” to compare an older draft.',
      },
      {
        id: 'html',
        say: 'Click “View 3D” to open the designer’s full 3D file, or “Download HTML” to save it.',
        more: 'The HTML file opens in your browser or in exocad.',
      },
    ],
    tips: [
      'The preview is watermarked and the fitting surface is hidden. Printable STL files unlock after approval and payment.',
      'The panel on the side shows the material, shade and margin from your prescription.',
    ],
    video: true,
  },
  {
    id: 'dentist-request-changes-app',
    audience: 'dentist',
    platform: 'app',
    section: 'approve-pay-download',
    title: 'Ask for changes in the app',
    summary:
      'Not happy with the design? Tell the designer what to fix. They send a new draft for you to check.',
    needs: ['A case with the status “Preview ready”.', 'The Owner, Admin or Dentist role.'],
    steps: [
      {
        id: 'open',
        say: 'In the 3D preview, tap “Request changes”.',
      },
      {
        id: 'what',
        say: 'Under “What needs work”, tap each problem, such as “Margin” or “Contacts”.',
        more: 'Choices: Margin, Contacts, Occlusion, Minimum thickness, Anatomy / aesthetics, Does not match Rx.',
      },
      {
        id: 'comment',
        say: 'Explain what to change in “Comment”.',
      },
      {
        id: 'photos',
        say: 'Tap “Add photos” to show the problem, if it helps.',
        more: 'Photos can be up to 25 MB each.',
      },
      {
        id: 'voice',
        say: 'You can also record a voice note.',
      },
      {
        id: 'send',
        say: 'Tap “Send to designer”.',
      },
    ],
    tips: [
      'The designer gets your request straight away.',
      'Revisions keep the original due time.',
      'Each request and new draft is listed under “Design drafts” on the case.',
    ],
    video: true,
  },
  {
    id: 'dentist-request-changes-web',
    audience: 'dentist',
    platform: 'web',
    section: 'approve-pay-download',
    title: 'Ask for changes on the website',
    summary:
      'Mark the exact spot on the model with a pin and tell the designer what to fix. They send a new draft.',
    needs: ['A case with the status “Preview ready”.', 'The Owner, Admin or Dentist role.'],
    steps: [
      {
        id: 'pin',
        say: 'On the review page, click “Add pin”, then click the spot on the model.',
        more: 'Optional. You can add several pins.',
      },
      {
        id: 'pin-text',
        say: 'Type what should change in “Comment for pin 1”.',
      },
      {
        id: 'request',
        say: 'Click “Request changes”.',
      },
      {
        id: 'what',
        say: 'Under “What needs work”, tick each problem, such as “Margin” or “Occlusion”.',
      },
      {
        id: 'comment',
        say: 'Explain the change in “Comment”.',
        more: 'Pins without text use this comment.',
      },
      {
        id: 'extras',
        say: 'Add photos or a voice note if they help.',
        more: 'Photos can be up to 25 MB each.',
      },
      {
        id: 'send',
        say: 'Click “Send to designer”.',
      },
    ],
    tips: [
      'Occlusion means how the teeth meet when the patient bites.',
      'Revisions keep the original due time.',
    ],
    video: true,
  },
  {
    id: 'dentist-approve-pay-app',
    audience: 'dentist',
    platform: 'app',
    section: 'approve-pay-download',
    title: 'Approve the design and pay in the app',
    summary:
      'Approve the design you like, then pay to unlock the final files. If your plan covers the case, there is nothing to pay.',
    needs: [
      'A case with the status “Preview ready”.',
      'The Owner or Dentist role to approve. Owner, Dentist or Billing to pay.',
    ],
    steps: [
      {
        id: 'approve',
        say: 'In the 3D preview, tap the approve button, for example “Approve” with the price.',
        more: 'If your plan pays, the button shows “Approve · credits” with the number of credits.',
      },
      {
        id: 'credits',
        say: 'If you see “Covered by credits”, you are done. Tap “View files”.',
      },
      {
        id: 'method',
        say: 'Otherwise, under “Pay with”, choose “Pay online” or “Bank transfer”.',
        more: 'Pay online: UPI, card or net banking in India through Razorpay, or card through Stripe in other countries.',
      },
      {
        id: 'pay',
        say: 'Tap the pay button and finish the payment on the secure page.',
        more: 'DentaCarve never sees your card details.',
      },
      {
        id: 'done',
        say: 'Wait for “Payment received”. Your files are now unlocked.',
      },
    ],
    tips: [
      'Approving accepts this draft as final. Clinical responsibility stays with the prescribing dentist.',
      'A payment failed? No money was taken. Try again or choose another method.',
      'Tap “Payment receipt (PDF)” to save your receipt.',
      'Bank transfer has its own guide.',
    ],
    video: true,
  },
  {
    id: 'dentist-approve-pay-web',
    audience: 'dentist',
    platform: 'web',
    section: 'approve-pay-download',
    title: 'Approve the design and pay on the website',
    summary:
      'Approve the design you like, then pay to unlock the final files. If your plan covers the case, there is nothing to pay.',
    needs: [
      'A case with the status “Preview ready”.',
      'The Owner or Dentist role to approve. Owner, Dentist or Billing to pay.',
    ],
    steps: [
      {
        id: 'approve',
        say: 'On the review page, click “Approve & pay”, or “Approve design” if your plan covers it.',
      },
      {
        id: 'credits',
        say: 'If you see “Covered by your plan credits”, you are done. Click “View files”.',
      },
      {
        id: 'method',
        say: 'Otherwise, under “Pay with”, choose “Pay online” or “Bank transfer”.',
        more: 'In India, Razorpay takes UPI, cards and net banking. In other countries, Stripe takes cards.',
      },
      {
        id: 'pay',
        say: 'Click the pay button and finish on the secure payment page.',
      },
      {
        id: 'done',
        say: 'You see “Payment received”. Click “Download files”.',
      },
      {
        id: 'receipt',
        say: 'Click “Payment receipt (PDF)” to save your receipt.',
      },
    ],
    tips: [
      'Approving accepts this version as final. Clinical responsibility stays with the prescribing dentist.',
      'Prices include taxes. Your invoice is emailed after payment.',
      'If a payment did not finish, no money was taken. Click “Try again”.',
      'Already approved? Open the case and click the “Pay” button in the top box.',
    ],
    video: true,
  },
  {
    id: 'dentist-bank-transfer-app',
    audience: 'dentist',
    platform: 'app',
    section: 'approve-pay-download',
    title: 'Pay by bank transfer in the app',
    summary:
      'Pay from your bank account with NEFT, RTGS or IMPS. Your files unlock after our finance team matches the transfer.',
    needs: ['An approved case waiting for payment.', 'Access to your bank app.'],
    steps: [
      {
        id: 'choose',
        say: 'On the payment screen, choose “Bank transfer” and tap “Show bank details”.',
      },
      {
        id: 'copy',
        say: 'Copy the account name, account number and bank, or the UPI ID.',
      },
      {
        id: 'transfer',
        say: 'In your bank app, transfer the exact amount shown under “Transfer exactly”.',
      },
      {
        id: 'remarks',
        say: 'Put the payment reference in the transfer remarks.',
        more: 'This helps finance match your money to the right case.',
      },
      {
        id: 'utr',
        say: 'Back in DentaCarve, type the “Bank reference (UTR)” from your bank app.',
        more: 'The UTR is the transfer number your bank gives you: 12 digits for IMPS or UPI, 16 or more characters for NEFT or RTGS.',
      },
      {
        id: 'proof',
        say: 'Tap “Attach proof” to add a screenshot of the transfer, if you have one.',
        more: 'JPG, PNG or PDF, up to 10 MB. Optional.',
      },
      {
        id: 'submit',
        say: 'Tap “Submit reference”. You see “Verifying your transfer”.',
      },
    ],
    tips: [
      'Finance checks transfers within one business day. We alert you when the files unlock.',
      'Do not pay twice while the transfer is being checked.',
      'Each UTR can be used only once.',
    ],
    video: false,
  },
  {
    id: 'dentist-bank-transfer-web',
    audience: 'dentist',
    platform: 'web',
    section: 'approve-pay-download',
    title: 'Pay by bank transfer on the website',
    summary:
      'Pay from your bank account with NEFT, RTGS or IMPS. Your files unlock after our finance team matches the transfer.',
    needs: ['An approved case waiting for payment.', 'Access to your bank account.'],
    steps: [
      {
        id: 'choose',
        say: 'On the payment page, choose “Bank transfer” and click “Show bank details”.',
      },
      {
        id: 'copy',
        say: 'Copy the bank details with the copy buttons.',
      },
      {
        id: 'transfer',
        say: 'In your bank, transfer the exact amount and put the payment reference in the remarks.',
      },
      {
        id: 'utr',
        say: 'Type the “Bank reference (UTR)” your bank gave you.',
      },
      {
        id: 'proof',
        say: 'Click “Attach proof (optional)” to add a screenshot or PDF of the transfer.',
        more: 'JPG, PNG or PDF, up to 10 MB.',
      },
      {
        id: 'submit',
        say: 'Click “Submit reference”.',
      },
    ],
    tips: [
      'Finance checks transfers within one business day. Please do not pay again.',
      'Find the UTR in your bank app under the transfer details.',
      'The case shows “Verifying payment” until the money is matched.',
    ],
    video: false,
  },
  {
    id: 'dentist-download-files-app',
    audience: 'dentist',
    platform: 'app',
    section: 'approve-pay-download',
    title: 'Download the final files in the app',
    summary:
      'After payment, download the print-ready or mill-ready files and send them to your printer, mill or lab.',
    needs: ['A paid case, or one covered by plan credits.', 'Any role except Member and Billing.'],
    steps: [
      {
        id: 'open',
        say: 'Open the case.',
      },
      {
        id: 'card',
        say: 'Scroll to the “Final files” card.',
      },
      {
        id: 'tap',
        say: 'Tap a file to download it.',
      },
      {
        id: 'share',
        say: 'Choose where to send it from the share menu, such as Files, email or your printer app.',
      },
    ],
    tips: [
      'Download links last only a short time. If one stops working, open the case again.',
      'Every download is recorded for safety.',
    ],
    video: true,
  },
  {
    id: 'dentist-download-files-web',
    audience: 'dentist',
    platform: 'web',
    section: 'approve-pay-download',
    title: 'Download the final files on the website',
    summary:
      'After payment, download the print-ready or mill-ready files for your printer or mill.',
    needs: ['A paid case, or one covered by plan credits.', 'Any role except Member and Billing.'],
    steps: [
      {
        id: 'open',
        say: 'Open the case and scroll to “Final files”.',
      },
      {
        id: 'all',
        say: 'Click “Download all” to get every file.',
      },
      {
        id: 'one',
        say: 'Or click one file to download only that file.',
      },
      {
        id: 'open-cam',
        say: 'Open the files in your printer or milling software.',
      },
    ],
    tips: [
      'Download links are short-lived. If one expires, refresh the page.',
      'Every download is recorded.',
    ],
    video: true,
  },

  /* ─────────────────────── Billing, plans and credits ─────────────────────── */
  {
    id: 'dentist-invoices-statements-app',
    audience: 'dentist',
    platform: 'app',
    section: 'billing-plans',
    title: 'Get invoices and monthly statements in the app',
    summary:
      'Every paid case and plan has an invoice. A monthly statement sums up your cases, spending and credits.',
    steps: [
      {
        id: 'account',
        say: 'Tap the “Account” tab.',
      },
      {
        id: 'invoices',
        say: 'Tap “Invoices & receipts”.',
      },
      {
        id: 'open-invoice',
        say: 'Tap an invoice to open it as a PDF, then tap “Share PDF”.',
      },
      {
        id: 'statements',
        say: 'Go back and tap “Monthly statements”.',
      },
      {
        id: 'month',
        say: 'Choose a month and tap “Download PDF”.',
      },
    ],
    tips: [
      'An invoice is issued as soon as a payment clears.',
      'A statement is a summary, not a tax invoice.',
    ],
    video: true,
  },
  {
    id: 'dentist-invoices-statements-web',
    audience: 'dentist',
    platform: 'web',
    section: 'billing-plans',
    title: 'Get invoices and monthly statements on the website',
    summary:
      'Download an invoice for every payment, and a monthly statement of your cases, spending and credits.',
    steps: [
      {
        id: 'billing',
        say: 'Click “Billing & plan” in the menu on the left.',
      },
      {
        id: 'invoices',
        say: 'Scroll to “Invoices” and click “PDF” next to an invoice.',
      },
      {
        id: 'statements',
        say: 'Click “Monthly statements”.',
      },
      {
        id: 'month',
        say: 'Choose a month and click “Download PDF”.',
      },
    ],
    tips: [
      'Statement times are in UTC, the world standard time.',
      'Owner and Billing roles see billing.',
    ],
    video: true,
  },
  {
    id: 'dentist-plans-credits-app',
    audience: 'dentist',
    platform: 'app',
    section: 'billing-plans',
    title: 'Plans and credits in the app',
    summary:
      'Pay per case, or save with a plan. A membership gives a discount on every case. A credit plan gives you prepaid design credits every month.',
    needs: ['The Owner or Billing role.'],
    steps: [
      {
        id: 'open',
        say: 'Tap the “Account” tab, then tap “Plan & credits”.',
      },
      {
        id: 'balance',
        say: 'Check your “Credits balance” at the top.',
      },
      {
        id: 'membership',
        say: 'Under “Memberships”, see the percent off every case.',
      },
      {
        id: 'plans',
        say: 'Under “Credit plans”, compare the plans and tap “Upgrade to …” on the one you want.',
        more: 'Plans include Clinic Starter, Clinic Pro, Lab 100 and Lab 300. Prices are in your currency.',
      },
      {
        id: 'confirm',
        say: 'Confirm, then finish the payment.',
      },
      {
        id: 'buy',
        say: 'To top up, tap “Buy” under “Buy credits”.',
      },
      {
        id: 'history',
        say: 'Scroll to “Credit history” to see credits added and used.',
      },
    ],
    tips: [
      'Credits are used when you approve a design. A case fully covered by credits needs no payment.',
      'An upgrade starts now. You pay the prorated difference, which means only for the days left.',
      'A downgrade starts at the end of your current period.',
      'Tap “Cancel plan” to stop renewal. You keep the plan and credits until the period ends.',
    ],
    video: true,
  },
  {
    id: 'dentist-plans-credits-web',
    audience: 'dentist',
    platform: 'web',
    section: 'billing-plans',
    title: 'Plans and credits on the website',
    summary:
      'Pay per case, or prepay monthly credits at a lower price per case. Manage it all on the Billing & plan page.',
    needs: ['The Owner or Billing role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Billing & plan” in the menu on the left.',
      },
      {
        id: 'current',
        say: 'Check “Current plan” to see your credits used and when they renew.',
      },
      {
        id: 'plans',
        say: 'Under “Plans”, click “Choose plan” or “Upgrade” on the plan you want.',
      },
      {
        id: 'confirm',
        say: 'Read the price and credits, then click “Subscribe” or “Upgrade” to confirm.',
      },
      {
        id: 'buy',
        say: 'To top up, click “Buy” under “Buy credits”.',
        more: 'You can buy credits with or without a plan. They are added as soon as payment clears.',
      },
      {
        id: 'ledger',
        say: 'Scroll to “Credits ledger” to see every credit added, used or expired.',
      },
    ],
    tips: [
      'Upgrades start now (you pay only for the days left). Downgrades start at the end of the period.',
      'Click “Cancel plan” to stop renewal. You keep the plan until the period ends.',
      'Saved cards and auto-pay are not available yet.',
    ],
    video: true,
  },

  /* ───────────────────────── Your account and team ───────────────────────── */
  {
    id: 'dentist-account-app',
    audience: 'dentist',
    platform: 'app',
    section: 'account-team',
    title: 'Your account in the app',
    summary:
      'The Account tab holds your clinic, scanners, billing, notifications, language, privacy and help.',
    steps: [
      {
        id: 'open',
        say: 'Tap the “Account” tab.',
      },
      {
        id: 'org',
        say: 'Check “Organisation” for your clinic name and billing currency.',
      },
      {
        id: 'signin',
        say: 'Check “Sign-in methods” to see the phone and email you sign in with.',
        more: 'To change them, use Account on the website.',
      },
      {
        id: 'help',
        say: 'Under “Legal & support”, tap “Help & support” if you need us.',
      },
      {
        id: 'signout',
        say: 'Scroll to the bottom and tap “Sign out” when you want to leave.',
      },
    ],
    tips: [
      'The bottom of the page shows the app “Version”. Tell support this number if something goes wrong.',
      'You can sign back in with a new code at any time.',
    ],
    video: true,
  },
  {
    id: 'dentist-account-web',
    audience: 'dentist',
    platform: 'web',
    section: 'account-team',
    title: 'Update your profile on the website',
    summary: 'Change your name, country and language. Your name appears on invoices.',
    steps: [
      {
        id: 'open',
        say: 'Click “Account” in the menu on the left.',
      },
      {
        id: 'name',
        say: 'In “Profile”, edit “Your name”.',
      },
      {
        id: 'country',
        say: 'Check your “Country”.',
      },
      {
        id: 'save',
        say: 'Click “Save profile”. You see “Profile saved”.',
      },
    ],
    tips: ['Your name is shown to the design team and on invoices.'],
    video: true,
  },
  {
    id: 'dentist-sign-in-methods-web',
    audience: 'dentist',
    platform: 'web',
    section: 'account-team',
    title: 'Change your phone or email, and sign out everywhere',
    summary:
      'Change the phone number or email you sign in with. Sign out of every device if a phone is lost.',
    steps: [
      {
        id: 'open',
        say: 'Click “Account”, then find “Sign-in methods”.',
      },
      {
        id: 'change',
        say: 'Click “Change” next to your phone or email, or “Add” if one is missing.',
      },
      {
        id: 'new',
        say: 'Type the new number or email and click “Send codes”.',
      },
      {
        id: 'codes',
        say: 'Type both codes, then click “Verify & save”.',
        more: 'One code goes to the new number or email, and one to your current sign-in. This proves it is you.',
      },
      {
        id: 'signout-all',
        say: 'To sign out on every device, click “Sign out of all devices”, then “Sign out everywhere”.',
        more: 'This signs you out of this browser, the phone app and every other device.',
      },
    ],
    tips: ['A number or email already used by another account cannot be added.'],
    video: true,
  },
  {
    id: 'dentist-team-web',
    audience: 'dentist',
    platform: 'web',
    section: 'account-team',
    title: 'Invite your team and set roles',
    summary:
      'Add dentists, assistants and billing staff to your practice. Each role allows different things.',
    needs: ['The Owner or Admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Account” and scroll to “Team”.',
      },
      {
        id: 'invite',
        say: 'Click “Invite”.',
      },
      {
        id: 'contact',
        say: 'Under “Invite by”, choose phone or email and type it.',
      },
      {
        id: 'role',
        say: 'Choose a “Role” for this person.',
        more: 'Owner: everything. Admin: manages the team and orders, but cannot approve or pay. Dentist / approver: orders, approves and pays. Member: orders and uploads only. Billing: pays and sees invoices.',
      },
      {
        id: 'send',
        say: 'Click “Send invite”.',
      },
      {
        id: 'change-role',
        say: 'To change a role later, pick a new one in the menu next to the person.',
      },
      {
        id: 'pending',
        say: 'Under “Pending invitations”, click “Revoke” to cancel an invite.',
      },
    ],
    tips: [
      'The person signs in with that phone or email and joins your practice.',
      'Click the bin icon to remove someone. They lose access at once. Their past cases stay.',
      'Only Owners and Admins can see the team list.',
      'Only Owner and Billing roles can buy plans.',
    ],
    video: true,
  },
  {
    id: 'dentist-export-data-app',
    audience: 'dentist',
    platform: 'app',
    section: 'account-team',
    title: 'Download a copy of your data (app)',
    summary: 'Get a ZIP file with your profile, cases, invoices and consents.',
    steps: [
      {
        id: 'open',
        say: 'Tap “Account”, then find “Privacy & data”.',
      },
      {
        id: 'download',
        say: 'Tap “Download my data”.',
      },
      {
        id: 'wait',
        say: 'Wait while you see “Preparing your export…”.',
        more: 'This usually takes a few minutes. You can leave the screen.',
      },
      {
        id: 'ready',
        say: 'When it says “Your export is ready”, tap it to download.',
      },
    ],
    tips: [
      'In “Privacy & data” you can also turn “Usage analytics” and “Product news & offers” on or off.',
    ],
    video: true,
  },
  {
    id: 'dentist-export-data-web',
    audience: 'dentist',
    platform: 'web',
    section: 'account-team',
    title: 'Download a copy of your data (website)',
    summary: 'Get a ZIP file with a copy of your personal data.',
    steps: [
      {
        id: 'open',
        say: 'Click “Account” and scroll to “Your data”.',
      },
      {
        id: 'export',
        say: 'Click “Export my data”.',
      },
      {
        id: 'wait',
        say: 'Wait for the export. It usually takes under a minute.',
      },
      {
        id: 'download',
        say: 'Click “Download ZIP”.',
      },
    ],
    tips: ['The download expires after a while. If it has expired, start a new export.'],
    video: true,
  },
  {
    id: 'dentist-delete-account-app',
    audience: 'dentist',
    platform: 'app',
    section: 'account-team',
    title: 'Delete your account (app)',
    summary:
      'Ask us to erase your account and personal data. You have a grace period to change your mind.',
    needs: [
      'If you are the last owner of a clinic with other members or open cases, make someone else the owner first, on the website.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Tap “Account”, then “Privacy & data”, then “Delete account”.',
      },
      {
        id: 'read',
        say: 'Read “What happens”.',
      },
      {
        id: 'reason',
        say: 'Choose why you are leaving, if you want to.',
      },
      {
        id: 'tick',
        say: 'Tick the box that starts “I understand”.',
      },
      {
        id: 'delete',
        say: 'Tap “Delete my account”, then confirm.',
      },
    ],
    tips: [
      'You are signed out straight away. Your account is erased after the grace period.',
      'Changed your mind? Sign in before then and tap “Cancel deletion request”.',
      'Tax invoices and payment records are kept as long as the law requires.',
      'Unused plan credits are not refunded.',
      'You can also ask for deletion on the website, at dentacarve.com/delete-account.',
    ],
    video: false,
  },
  {
    id: 'dentist-delete-account-web',
    audience: 'dentist',
    platform: 'web',
    section: 'account-team',
    title: 'Delete your account (website)',
    summary:
      'Ask us to erase your sign-in and personal details. You have a grace period to change your mind.',
    steps: [
      {
        id: 'open',
        say: 'Click “Account” and scroll to “Delete my account”.',
      },
      {
        id: 'owner',
        say: 'If asked, choose a teammate under “Make this person the owner”.',
        more: 'This is needed when you are the last owner of a practice with other members.',
      },
      {
        id: 'delete',
        say: 'Click “Delete account”.',
      },
      {
        id: 'confirm',
        say: 'Type a reason if you want, then confirm.',
      },
    ],
    tips: [
      'Deletion happens after a grace period. Sign in before then and click “Keep my account” to cancel.',
      'Case records your practice must keep by law are made anonymous, not deleted.',
    ],
    video: false,
  },

  /* ─────────────────────────── Scanners and WhatsApp ─────────────────────────── */
  {
    id: 'dentist-scanners-app',
    audience: 'dentist',
    platform: 'app',
    section: 'scanners-whatsapp',
    title: 'Bring scans in from a link (app)',
    summary:
      'Import scans straight from a download link, instead of saving files to your phone first.',
    steps: [
      {
        id: 'open',
        say: 'Tap “Account”, then tap “Connected scanners”.',
      },
      {
        id: 'paste',
        say: 'Under “Paste a download link”, paste the link to your scan and tap “Import”.',
        more: 'The link must start with https:// and point to an STL, PLY, OBJ or ZIP file, for example from Dropbox, Drive or your scanner portal.',
      },
      {
        id: 'imported',
        say: 'Find the scan under “Imported scans”.',
      },
      {
        id: 'teeth',
        say: 'Type the tooth numbers, for example 16, or 11, 21.',
      },
      {
        id: 'order',
        say: 'Tap “Create order”. A draft case opens for you to finish.',
      },
    ],
    tips: [
      'Direct connections to scanner brands such as 3Shape, Medit, iTero and Dexis show “Coming soon” until they are switched on for DentaCarve.',
      'Tap “Ignore” to hide a scan you do not need.',
      'Tap “Sync now” on a connected scanner to look for new scans.',
    ],
    video: true,
  },
  {
    id: 'dentist-scanners-web',
    audience: 'dentist',
    platform: 'web',
    section: 'scanners-whatsapp',
    title: 'Bring scans in from a link (website)',
    summary: 'Import scans from a share link and turn them into an order in one click.',
    steps: [
      {
        id: 'open',
        say: 'Click “Connected scanners” in the menu on the left.',
      },
      {
        id: 'link',
        say: 'Under “Import from a link”, paste the download link and click “Import”.',
        more: 'Links from Dexis or Carestream, Medit share pages, Dropbox or Google Drive work. The file must be STL, PLY, OBJ or ZIP.',
      },
      {
        id: 'imported',
        say: 'Find the scan under “Imported scans”.',
      },
      {
        id: 'teeth',
        say: 'Type the tooth numbers in “Teeth (FDI)”, for example 36.',
      },
      {
        id: 'order',
        say: 'Click “Create order”. A draft order is made for you to finish.',
      },
    ],
    tips: [
      'Direct scanner connections under “Add a scanner” show “Coming soon” until they are switched on for DentaCarve.',
      'When a scanner is connected, click “Sync now” to fetch new scans, or “Disconnect” to stop.',
      'Disconnecting keeps scans and orders you already have.',
    ],
    video: true,
  },
  {
    id: 'dentist-whatsapp',
    audience: 'dentist',
    platform: 'app',
    section: 'scanners-whatsapp',
    title: 'Send a case by WhatsApp',
    summary:
      'Send your scans to the DentaCarve WhatsApp number. We start a draft case for you to finish in the app or on the website.',
    needs: [
      'A DentaCarve account with a verified mobile number.',
      'WhatsApp on that same phone number.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Open WhatsApp and start a chat with the DentaCarve WhatsApp number.',
      },
      {
        id: 'files',
        say: 'Send your scan files as documents, not as photos.',
        more: 'Sending as a document keeps the 3D file complete.',
      },
      {
        id: 'note',
        say: 'Add a short note, for example “crown 36”.',
      },
      {
        id: 'clinic',
        say: 'If you belong to more than one clinic, reply with the clinic to use.',
      },
      {
        id: 'reply',
        say: 'Wait for the reply with your draft case number and a link.',
      },
      {
        id: 'finish',
        say: 'Open the link to check the details and submit the order.',
      },
    ],
    tips: [
      'The case shows “Came in via WhatsApp” in your case list.',
      'The draft is not sent to a designer until you submit it.',
    ],
    video: false,
  },
];
