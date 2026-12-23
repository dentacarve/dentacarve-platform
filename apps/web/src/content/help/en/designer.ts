/**
 * Help centre — designers (in-house and freelance) and QC reviewers, English.
 * Designers work on the website only; there is no designer phone app.
 */
import type { HelpArticle, HelpSection } from '../types';

export const sections: HelpSection[] = [
  { id: 'getting-started', audience: 'designer', title: 'Getting started', order: 1 },
  { id: 'your-queue', audience: 'designer', title: 'Your queue', order: 2 },
  { id: 'designing-a-case', audience: 'designer', title: 'Designing a case', order: 3 },
  { id: 'uploading-and-qc', audience: 'designer', title: 'Uploading and QC', order: 4 },
  { id: 'revisions-and-chat', audience: 'designer', title: 'Revisions and chat', order: 5 },
  { id: 'qc-reviewers', audience: 'designer', title: 'For QC reviewers', order: 6 },
  { id: 'earnings', audience: 'designer', title: 'Earnings', order: 7 },
];

export const articles: HelpArticle[] = [
  // ───────────────────────────── getting-started
  {
    id: 'designer-how-it-works-web',
    audience: 'designer',
    platform: 'web',
    section: 'getting-started',
    title: 'How a case works for you',
    summary:
      'This is the life of a case from your side: you take it, design it in exocad, upload it, QC checks it and the dentist approves it. You do everything on the DentaCarve website.',
    steps: [
      {
        id: 'arrive',
        say: 'A new case reaches “My queue”. It is assigned to you, or you take it yourself.',
        more: 'Cases are given out by skill and current load. You can also click “Get next case” or “Claim” a case.',
      },
      {
        id: 'open',
        say: 'Open the case. The status changes to “In design” and the deadline clock is running.',
        more: 'The deadline clock is called the SLA. It shows how much time is left for this case.',
      },
      {
        id: 'brief',
        say: 'Read the brief: the doctor’s comment, voice notes, the Rx and the tooth chart.',
        more: 'You see a case ID only. The patient’s name and the clinic’s contact details are always hidden from designers.',
      },
      {
        id: 'design',
        say: 'Download the scans and design the case in exocad on your computer.',
      },
      {
        id: 'upload',
        say: 'Upload the exocad ZIP, tick the self-check and click “Send to QC”.',
      },
      {
        id: 'qc',
        say: 'A second person checks your design. This is QC, the quality check.',
        more: 'If QC finds a problem, the case comes back to you under “QC returned”. Fix it and send it again.',
      },
      {
        id: 'doctor',
        say: 'The doctor reviews the draft. They approve it or ask for changes.',
        more: 'Changes come back to you under “Revisions waiting”. You can also chat with the doctor about the case.',
      },
      {
        id: 'paid',
        say: 'The doctor approves and pays. The final files are released and you earn for the case.',
      },
    ],
    tips: [
      'Designers use the website only. There is no designer phone app.',
      'QC reviewers see only the “QC review” page. They do not design cases.',
      'Admins set your skills, shift and case limit. You can see them but not change them.',
    ],
    video: true,
  },
  {
    id: 'designer-sign-in-web',
    audience: 'designer',
    platform: 'web',
    section: 'getting-started',
    title: 'Sign in to the designer workspace',
    summary:
      'DentaCarve has no passwords. You sign in with a one-time code sent to your mobile number or email.',
    needs: ['The mobile number or email your DentaCarve admin added for you.'],
    steps: [
      { id: 'open', say: 'Go to dentacarve.com and click “Sign in”.' },
      {
        id: 'method',
        say: 'Choose “Phone” or “Email”.',
        more: 'Use the one your admin added for you. Both lead to the same account.',
      },
      {
        id: 'identifier',
        say: 'Type your “Mobile number” or “Email”, then click “Send code”.',
        more: 'For a mobile number, first check the country code on the left.',
      },
      {
        id: 'code',
        say: 'Type the 6-digit code under “Enter the code”.',
        more: 'The code arrives by SMS or email within a minute. No code? Wait for the timer, then click “Resend code”.',
      },
      {
        id: 'verify',
        say: 'Click “Verify and sign in”. Your workspace opens.',
        more: 'Designers land on “My queue”. QC reviewers land on “QC review”.',
      },
    ],
    tips: [
      'Typed the wrong address? Click “Use a different email” or “Use a different number” and start again.',
      'Too many wrong codes lock sign-in for a few minutes. Wait, then try again.',
      'Freelancers may have an access end date. After that date, sign-in stops working. Ask your admin to extend it.',
    ],
    video: true,
  },
  {
    id: 'designer-language-and-sign-out-web',
    audience: 'designer',
    platform: 'web',
    section: 'getting-started',
    title: 'Change the language and sign out',
    summary:
      'You can use the workspace in English, Arabic, French or Russian. Sign out when you finish.',
    steps: [
      {
        id: 'language',
        say: 'At the bottom of the left menu, open “Language”.',
      },
      {
        id: 'pick',
        say: 'Pick your language. The page changes to that language right away.',
      },
      {
        id: 'avatar',
        say: 'To sign out, click your name chip at the top right.',
      },
      { id: 'signout', say: 'Click “Sign out”.' },
    ],
    tips: [
      'The language changes the screens only. Case files and doctor messages stay in the language they were written in.',
      'On a shared computer, always sign out when you finish.',
    ],
    video: true,
  },

  // ───────────────────────────── your-queue
  {
    id: 'designer-queue-overview-web',
    audience: 'designer',
    platform: 'web',
    section: 'your-queue',
    title: 'Understand “My queue”',
    summary:
      '“My queue” shows the cases you are working on and the cases you can take. The most urgent case is always at the top.',
    steps: [
      {
        id: 'shift',
        say: 'Look at the shift pill at the top. It says “On shift” or “Off shift”.',
        more: 'Your shift times are set by admins. Off shift, you cannot take new cases.',
      },
      {
        id: 'cards',
        say: 'Read the three cards: “Capacity now”, “In my queue” and “At risk”.',
        more: '“Capacity now” shows your active cases against your limit, for example 2 / 3 cases. “At risk” counts cases with under 25% of their time left.',
      },
      {
        id: 'filters',
        say: 'Use the “Tier”, “Case type” and “Status” filters above the “Queue” table.',
        more: 'Status can be “Mine + unclaimed”, “Assigned to me” or “Unclaimed (matches my skills)”.',
      },
      {
        id: 'columns',
        say: 'Read each row: Case ID, type, units, tier, “Due in” and status.',
        more: 'The tier is the speed the doctor paid for. “Due in” is the time left on the SLA, the deadline clock.',
      },
      {
        id: 'open',
        say: 'Click “Open” to work on your case, or “Claim” to take an unclaimed one.',
      },
      {
        id: 'lists',
        say: 'Scroll down to see “Revisions waiting” and “QC returned”.',
        more: '“Revisions waiting” are changes the doctor asked for. “QC returned” is internal rework from the quality check.',
      },
    ],
    tips: [
      'The queue is sorted by time left on the clock. Rush cases come first when two are tied.',
      'The page refreshes by itself every 30 seconds.',
      'Your default limit is 3 active cases at a time. Admins can change it.',
      'SLA chips: “On track”, “At risk”, “Breached” (late) and “Paused” (waiting for information).',
    ],
    video: true,
  },
  {
    id: 'designer-get-next-case-web',
    audience: 'designer',
    platform: 'web',
    section: 'your-queue',
    title: 'Get the next case',
    summary: 'One click gives you the most urgent case that matches your skills.',
    needs: ['You are “On shift” and below your case limit.'],
    steps: [
      { id: 'queue', say: 'Open “My queue”.' },
      { id: 'next', say: 'Click “Get next case”.' },
      {
        id: 'assigned',
        say: 'You see “Next case assigned to you”, and the case opens.',
        more: 'The case is now yours and its status changes to “In design”.',
      },
    ],
    tips: [
      '“No case available” means nothing in the queue matches your skills right now. Try again later.',
      '“You cannot take another case now” means you are at your case limit or off shift.',
      '“Self-assignment is switched off” means ops gives out cases. Ask ops to assign you one.',
    ],
    video: true,
  },
  {
    id: 'designer-claim-case-web',
    audience: 'designer',
    platform: 'web',
    section: 'your-queue',
    title: 'Claim a case from the queue',
    summary: 'You can pick a specific unclaimed case that matches your skills.',
    needs: ['You are “On shift” and below your case limit.'],
    steps: [
      { id: 'queue', say: 'Open “My queue”.' },
      {
        id: 'filter',
        say: 'In the “Status” filter, choose “Unclaimed (matches my skills)”.',
      },
      { id: 'claim', say: 'Click “Claim” on the case you want.' },
      {
        id: 'done',
        say: 'The case opens by itself. It is now yours.',
      },
    ],
    tips: [
      'Cases also reach you without a click: auto-assignment by skill and load, or ops assigns you. You get a “New case” notification.',
      '“Taken” means another designer claimed it first.',
      '“Not your skill / capacity” means the case needs a skill you don’t have, or you are full.',
    ],
    video: true,
  },

  // ───────────────────────────── designing-a-case
  {
    id: 'designer-workbench-web',
    audience: 'designer',
    platform: 'web',
    section: 'designing-a-case',
    title: 'The case workbench',
    summary:
      'The workbench is the page for one case. Everything you need to design, upload and send the case is here.',
    steps: [
      {
        id: 'open',
        say: 'In “My queue”, click “Open” on a case.',
        more: 'Opening an assigned case starts the design. The status changes to “In design”.',
      },
      {
        id: 'privacy',
        say: 'Read the green banner. The patient identity is hidden and file access is logged.',
        more: 'You only see the case ID. Never try to find out who the patient or the clinic is.',
      },
      {
        id: 'sla',
        say: 'Check the SLA chip at the top. It shows how much time is left.',
      },
      {
        id: 'timer',
        say: 'Use “Pause” and “Resume” on the “Work timer” when you take a break.',
        more: 'The work timer counts your own working minutes. It does not stop the SLA clock.',
      },
      {
        id: 'columns',
        say: 'Find the brief on the left, the 3D viewer and notes in the middle, and the upload on the right.',
      },
      {
        id: 'bottom',
        say: 'Scroll down for “Draft history” and “Chat with the doctor”.',
      },
    ],
    tips: [
      'Only the SLA chip counts toward your deadline. Pausing the work timer does not give you more time.',
    ],
    video: true,
  },
  {
    id: 'designer-read-brief-web',
    audience: 'designer',
    platform: 'web',
    section: 'designing-a-case',
    title: 'Read the case brief',
    summary:
      'The brief tells you what the doctor wants. Read all of it before you start designing.',
    steps: [
      {
        id: 'assignment',
        say: 'Look at the assignment card. It shows “Due in” and “Your load”.',
      },
      {
        id: 'comment',
        say: 'Under “From the doctor”, read the “Doctor’s comment”.',
      },
      {
        id: 'voice',
        say: 'Under “Voice notes”, click “Play” to listen to each note.',
      },
      {
        id: 'scans',
        say: 'Under “Scans”, click the download button next to each scan file.',
        more: 'Open the scans in exocad on your computer. “Other attachments” may hold photos or X-rays.',
      },
      {
        id: 'rx',
        say: 'Read the “Rx” card. It lists material, shade and other choices.',
        more: 'Rx means the prescription: the doctor’s instructions for this restoration.',
      },
      {
        id: 'teeth',
        say: 'Check the “Tooth chart”. The selected teeth use FDI numbers.',
        more: 'FDI numbers are two-digit tooth numbers, for example 11 is the upper right central incisor and 36 is the lower left first molar.',
      },
      {
        id: 'ai',
        say: 'Read the “AI pre-check” card. It is built for you. Click “Rebuild” only if the scans changed.',
        more: 'It shows the estimated design time and warns if the scans do not look like the case type ordered.',
      },
    ],
    tips: [
      'The patient’s name and the clinic’s details are never shown to designers.',
      'Something unclear? Ask in “Chat with the doctor” before you start, not after.',
    ],
    video: true,
  },
  {
    id: 'designer-scan-viewer-web',
    audience: 'designer',
    platform: 'web',
    section: 'designing-a-case',
    title: 'Look at the scans in the 3D viewer',
    summary: 'You can check the scans in the browser before you open exocad.',
    steps: [
      {
        id: 'layers',
        say: 'Under the “3D viewer”, switch on “Prepared arch”, “Opposing arch” or “Bite registration”.',
      },
      {
        id: 'views',
        say: 'Click “Occlusal”, “Buccal” or “Lingual” to change the camera view.',
      },
      {
        id: 'move',
        say: 'Drag to turn the model. Scroll to zoom in and out.',
      },
      {
        id: 'pins',
        say: 'Read the numbered pins. Each one is a note the doctor placed on the model.',
      },
      {
        id: 'ai-switch',
        say: 'If you started from the AI draft, switch on “I used the AI draft as the starting point”.',
        more: 'This is saved with your draft. Be honest; it helps us improve the AI.',
      },
    ],
    tips: [
      'The viewer shows STL scans. Other formats are for download only.',
      'After you upload a draft, the design also appears as a layer, for example “Design v1”.',
    ],
    video: true,
  },
  {
    id: 'designer-notes-web',
    audience: 'designer',
    platform: 'web',
    section: 'designing-a-case',
    title: 'Add notes to a case',
    summary:
      'Notes keep a record on the case. Internal notes stay with the design team. Customer notes go to the clinic through ops.',
    steps: [
      { id: 'find', say: 'Find the “Notes” card under the 3D viewer.' },
      { id: 'write', say: 'Click in “Write a note…” and type your note.' },
      {
        id: 'visibility',
        say: 'Choose “Internal (staff only)” or “Customer-visible”.',
      },
      { id: 'add', say: 'Click “Add note”.' },
      {
        id: 'tabs',
        say: 'Use the “Internal” and “Customer” tabs to read earlier notes.',
      },
    ],
    tips: [
      'For a quick question to the doctor, use “Chat with the doctor” instead.',
      'Never put contact details in a customer note.',
    ],
    video: true,
  },
  {
    id: 'designer-self-check-web',
    audience: 'designer',
    platform: 'web',
    section: 'designing-a-case',
    title: 'Do the self-check',
    summary:
      'The self-check is your own quality list for this case type. You must tick every required item before you can send to QC.',
    steps: [
      {
        id: 'find',
        say: 'Find the “Self-check” card on the right. It shows how many items are done.',
      },
      {
        id: 'check',
        say: 'Check your design in exocad against each item.',
        more: 'For example: the margin line follows the prep, proximal contacts are present, occlusion is checked against the opposing arch, minimum thickness is respected, and the output files are named and complete.',
      },
      {
        id: 'tick',
        say: 'Tick each item only when it is really done.',
        more: 'Items marked “(optional)” are not required to send.',
      },
    ],
    tips: [
      'QC uses a similar checklist. If you tick an item that is not done, QC will fail the draft.',
      'Your ticks are sent with the draft so QC can see them.',
    ],
    video: true,
  },

  // ───────────────────────────── uploading-and-qc
  {
    id: 'designer-exocad-file-names-web',
    audience: 'designer',
    platform: 'web',
    section: 'uploading-and-qc',
    title: 'Name and export exocad files',
    summary:
      'The upload reads exocad file names to know which file is the crown, the die or the model base. The simplest way is to upload the ZIP straight from exocad.',
    steps: [
      {
        id: 'zip',
        say: 'In exocad, export the finished case as one ZIP. Don’t rename the files inside.',
        more: 'The upload opens the ZIP in your browser and finds each part for you.',
      },
      {
        id: 'crown',
        say: 'Keep “crown_cad” in the crown file name, for example “case -21-crown_cad.stl”.',
        more: 'The two-digit number is the FDI tooth number. Names with crown, coping, bridge, inlay, onlay or veneer count as the restoration.',
      },
      {
        id: 'die',
        say: 'Keep “modeldie” in the die file name, for example “case -21-modeldie.stl”.',
      },
      {
        id: 'base',
        say: 'Keep “modelbase” in the model base name, for example “case -11-21-modelbase.stl”.',
      },
      {
        id: 'extras',
        say: 'Include the “.constructionInfo” file and the exocad “.html” preview.',
        more: 'The constructionInfo tells us the teeth. The HTML lets the doctor look at the design in a browser.',
      },
      {
        id: 'check',
        say: 'After upload, check the labels: “Crown”, “Die”, “Model base”, “exocad HTML preview”, “constructionInfo”.',
      },
    ],
    tips: [
      'Accepted types: ZIP, STL, PLY, OBJ, 3MF, HTML, constructionInfo and XML.',
      'Files are renamed for you on upload to case ID, teeth and part, for example DC-10020_21_crown.stl. A later draft adds _2, _3.',
      'The teeth in the crown file names and constructionInfo are compared with the case. If they don’t match, you see a warning.',
      'Every draft needs at least one crown or restoration file.',
      'Limits: 1 GB per file and 3 GB per case.',
    ],
    video: true,
  },
  {
    id: 'designer-upload-design-bundle-web',
    audience: 'designer',
    platform: 'web',
    section: 'uploading-and-qc',
    title: 'Upload your design',
    summary:
      'Upload your exocad output as one ZIP or as separate files. Each part is labelled and uploaded on its own.',
    needs: ['Your finished exocad design, best as the ZIP exported from exocad.'],
    steps: [
      {
        id: 'find',
        say: 'Find the “Upload this draft” card on the right side of the workbench.',
      },
      {
        id: 'drop',
        say: 'Drag the exocad ZIP onto the box, or click “Choose files”.',
      },
      {
        id: 'labels',
        say: 'Check that each file got the right label, like “Crown” or “Model base”.',
        more: 'A ZIP is opened in your browser. The ZIP itself is also kept as the “Design ZIP”.',
      },
      {
        id: 'progress',
        say: 'Wait until every row shows a green tick.',
        more: 'A failed row has a “Retry” button. Use “Remove” to take out a wrong file.',
      },
      {
        id: 'teeth',
        say: 'Read the tooth check. It should say the teeth match the case.',
        more: 'If teeth are missing or extra, check your export before you send.',
      },
      {
        id: 'note',
        say: 'If you want, type a “Note for this draft”. The doctor will see it.',
      },
    ],
    tips: [
      'Add the exocad HTML, so the doctor can review the design in a browser.',
      'Manufacturing files stay locked for the doctor until they approve and pay.',
      'Limits: 1 GB per file and 3 GB per case.',
    ],
    video: true,
  },
  {
    id: 'designer-send-to-qc-web',
    audience: 'designer',
    platform: 'web',
    section: 'uploading-and-qc',
    title: 'Send your design to QC',
    summary:
      'When the design is uploaded and checked, send it to QC. A second person checks every design before the doctor sees it.',
    needs: [
      'Every required self-check item is ticked.',
      'At least one crown or restoration file is uploaded.',
      'All uploads have finished.',
    ],
    steps: [
      {
        id: 'read',
        say: 'Read the line under “Send to QC”. It lists anything still missing.',
        more: 'For example: tick every required self-check item, upload a crown file, or wait for uploads to finish.',
      },
      {
        id: 'ready',
        say: 'When it says “Ready: QC reviews it next”, click “Send to QC”.',
      },
      {
        id: 'sent',
        say: 'You see “Sent to QC”. The case moves to quality check.',
      },
    ],
    tips: [
      'Four-eyes rule: a different person always does QC. You never QC your own design.',
      'If QC passes, a preview is built and the doctor gets the draft.',
      'If QC fails, the case comes back to you under “QC returned”.',
    ],
    video: true,
  },
  {
    id: 'designer-approval-and-release-web',
    audience: 'designer',
    platform: 'web',
    section: 'uploading-and-qc',
    title: 'Follow the doctor’s approval',
    summary:
      'After QC, the doctor reviews your draft. The workbench shows where the draft is and when the final files are released.',
    steps: [
      {
        id: 'open',
        say: 'Open the case from your notification or from “My queue”.',
        more: 'Approved and paid cases leave “My queue”. You can still open them from the notification or the case link.',
      },
      {
        id: 'approval',
        say: 'Read the “Doctor approval” card.',
        more: 'It says “Not sent to the doctor yet”, “With the doctor for review”, “Doctor asked for changes” or “Approved by the doctor”.',
      },
      {
        id: 'final',
        say: 'Read the “Final files” card. It shows if the files are locked or released.',
        more: '“Locked until payment” means the doctor approved but has not paid. “Released to the doctor” means they can download the files.',
      },
      {
        id: 'history',
        say: 'Open “Draft history” to see every draft and the doctor’s answer.',
      },
    ],
    tips: ['You earn for a case when the doctor approves it. See “My earnings”.'],
    video: true,
  },

  // ───────────────────────────── revisions-and-chat
  {
    id: 'designer-ask-clarification-web',
    audience: 'designer',
    platform: 'web',
    section: 'revisions-and-chat',
    title: 'Ask for clarification',
    summary:
      'If you can’t design the case without more information, ask the dentist a question. The case goes on hold, the clock pauses, and it comes back to you when they answer.',
    steps: [
      {
        id: 'open',
        say: 'On the workbench, click “Ask for clarification”.',
      },
      {
        id: 'type',
        say: 'Under “What do you need from the customer?”, write your question clearly.',
        more: 'For example: the opposing scan is missing, or the margin on tooth 21 is not visible.',
      },
      {
        id: 'send',
        say: 'Click “Send question”. The case is now “On hold” and the SLA clock is paused.',
      },
      {
        id: 'hold',
        say: 'You see “Waiting for the dentist” at the top. The case stays in your queue.',
        more: 'When the dentist answers, the case comes back to you in design and the clock runs again. Their answer is in the chat.',
      },
      {
        id: 'resume',
        say: 'Already have the answer, for example in the chat? Click “Back to design”.',
      },
    ],
    tips: [
      'The case always comes back to you, not to another designer.',
      'For small questions, use “Chat with the doctor”. It is faster, but the clock keeps running.',
    ],
    video: true,
  },
  {
    id: 'designer-chat-with-doctor-web',
    audience: 'designer',
    platform: 'web',
    section: 'revisions-and-chat',
    title: 'Chat with the doctor',
    summary:
      'Each case has a chat with the doctor. Use it for questions about this case only. Names and contact details are never shared.',
    steps: [
      {
        id: 'find',
        say: 'Scroll to “Chat with the doctor” at the bottom of the workbench.',
      },
      {
        id: 'write',
        say: 'Click in “Write about the case…” and type your message.',
      },
      {
        id: 'image',
        say: 'To add a picture, click “Attach image”.',
        more: 'You can add up to 4 images, each 10 MB or smaller.',
      },
      { id: 'send', say: 'Click “Send”, or press Enter.' },
      {
        id: 'ai',
        say: 'Under a doctor’s message, click “Clarify” or “Translate” if you need help.',
        more: '“Clarify” turns the message into a checklist. “Translate” shows it in your language. They appear only when admins switch them on.',
      },
    ],
    tips: [
      'Phone numbers, emails and links are hidden automatically.',
      'A message with contact details is not delivered. It shows a red warning before you send.',
      'Each message with contact details adds a strike to your account. 3 strikes flag you to the admins.',
      'Admins can read every message. Messages cannot be deleted.',
      'When a case is closed, the chat is read-only.',
    ],
    video: true,
  },
  {
    id: 'designer-handle-revision-web',
    audience: 'designer',
    platform: 'web',
    section: 'revisions-and-chat',
    title: 'Make the changes the doctor asked for',
    summary:
      'When the doctor asks for changes, the case comes back to you as a revision. You make a new draft and send it to QC again.',
    steps: [
      {
        id: 'list',
        say: 'In “My queue”, find the case under “Revisions waiting” and click “Open”.',
      },
      {
        id: 'approval',
        say: 'The “Doctor approval” card says “Doctor asked for changes”.',
      },
      {
        id: 'requests',
        say: 'Read the “Change requests” card: the comment, attachments and pins.',
        more: 'Pins also show as numbers on the model in the 3D viewer. The card shows when the revision is due.',
      },
      {
        id: 'fix',
        say: 'Change the design in exocad.',
      },
      {
        id: 'upload',
        say: 'Upload the new files under “Upload this draft”.',
      },
      {
        id: 'check',
        say: 'Tick the self-check again.',
      },
      {
        id: 'send',
        say: 'Click “Send to QC”. The new draft goes through QC before the doctor sees it.',
      },
    ],
    tips: [
      'Each revision runs its own clock: half of the tier time.',
      'Older drafts stay in “Draft history”. The doctor always sees the newest one.',
      'If a change is not clear, ask in “Chat with the doctor” before you start.',
    ],
    video: true,
  },
  {
    id: 'designer-fix-qc-return-web',
    audience: 'designer',
    platform: 'web',
    section: 'revisions-and-chat',
    title: 'Fix a design that QC returned',
    summary:
      'If QC fails your draft, the case comes back to you. This is internal rework. The doctor does not see it as a revision.',
    steps: [
      {
        id: 'list',
        say: 'In “My queue”, find the case under “QC returned” and click “Fix”.',
      },
      {
        id: 'reasons',
        say: 'Read the internal note that starts with “QC failed”. It lists the reviewer’s reasons and note.',
        more: 'Reasons can be margin, thickness, contacts, occlusion, mesh error, Rx mismatch or file naming.',
      },
      { id: 'fix', say: 'Correct the design in exocad.' },
      {
        id: 'upload',
        say: 'Upload the corrected files under “Upload this draft”.',
      },
      {
        id: 'send',
        say: 'Tick the self-check and click “Send to QC” again.',
      },
    ],
    tips: [
      'You must upload new files. The failed draft cannot be sent again.',
      'The SLA clock keeps running during rework, so fix it quickly.',
    ],
    video: true,
  },

  // ───────────────────────────── qc-reviewers
  {
    id: 'designer-qc-queue-web',
    audience: 'designer',
    platform: 'web',
    section: 'qc-reviewers',
    title: 'The QC queue',
    summary:
      'QC reviewers check designs before the doctor sees them. Your queue lists every draft waiting for a check.',
    steps: [
      {
        id: 'open',
        say: 'Sign in. The “QC review” page opens.',
      },
      {
        id: 'list',
        say: 'Look at the “Waiting for QC” list.',
      },
      {
        id: 'review',
        say: 'Click “Review” on a case to start.',
      },
    ],
    tips: [
      'Four-eyes rule: you never QC a case you designed. If you designed it, leave it for another reviewer.',
      'Patient identity is hidden. You see the case ID only.',
      'If another reviewer already took a case, you cannot review it.',
    ],
    video: true,
  },
  {
    id: 'designer-qc-review-web',
    audience: 'designer',
    platform: 'web',
    section: 'qc-reviewers',
    title: 'Pass or fail a design',
    summary:
      'Check the draft against the checklist and the Rx. Pass it to send it to the doctor, or fail it with clear reasons for the designer.',
    steps: [
      {
        id: 'rx',
        say: 'Read the “Rx” card so you know what the doctor ordered.',
      },
      {
        id: 'history',
        say: 'Read “Previous reviews” to see earlier QC results on this case.',
      },
      {
        id: 'checklist',
        say: 'Read the Rx and the designer’s self-check. In the “Checklist”, tick each item that passes.',
        more: 'Required items you leave unticked become fail reasons.',
      },
      {
        id: 'pass',
        say: 'If every required item passes, click “Pass”.',
        more: 'You see “QC passed — preview is being built”. The doctor gets the draft next.',
      },
      {
        id: 'reasons',
        say: 'To fail, look under “Decision”. Required items you left unticked are already chosen as reasons. Click any other reason that applies.',
        more: 'Reasons: Margin, Thickness, Contacts, Occlusion, Mesh error, Rx mismatch, File naming.',
      },
      {
        id: 'note',
        say: 'Write a clear “Note for the designer”, then click “Fail”.',
        more: 'You see “Returned to the designer”. The note is internal; the doctor never sees it.',
      },
    ],
    tips: [
      'A fail needs at least one reason and a note of 5 characters or more.',
      'You can pass only when every required checklist item is ticked.',
      'Be specific: say which tooth and what to change.',
    ],
    video: true,
  },

  // ───────────────────────────── earnings
  {
    id: 'designer-earnings-web',
    audience: 'designer',
    platform: 'web',
    section: 'earnings',
    title: 'See your earnings',
    summary:
      '“My earnings” shows what you earned per case, what is waiting for payout and what is already paid.',
    steps: [
      { id: 'open', say: 'In the left menu, click “My earnings”.' },
      {
        id: 'cards',
        say: 'Read the cards: “Pending”, “Approved” and “Paid”.',
        more: '“Pending” is added when the doctor approves your design. “Approved” goes out in the next payout. “Paid” is already in your account.',
      },
      {
        id: 'ledger',
        say: 'In the “Ledger”, use the “Status” filter to see one kind of entry.',
        more: 'Each row shows the date, case, credits and amount. Adjustments and reversals also appear here.',
      },
      {
        id: 'month',
        say: 'Under “Monthly statement”, pick a month.',
      },
      {
        id: 'pdf',
        say: 'Click “PDF” to download the statement.',
      },
    ],
    tips: [
      'Admins mark payouts as paid. Ask your admin if a payout is missing.',
      'Statements use calendar months in UTC time.',
      'QC reviewers do not have an earnings page.',
    ],
    video: true,
  },
];
