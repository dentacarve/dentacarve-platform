/**
 * Help centre: admin console guide (English). The console lives on the website
 * at /admin and is English only. Same ids and step ids in every language.
 */
import type { HelpArticle, HelpSection } from '../types';

export const sections: HelpSection[] = [
  { id: 'getting-started', audience: 'admin', title: 'Getting started', order: 1 },
  { id: 'cases-and-designers', audience: 'admin', title: 'Cases and designers', order: 2 },
  { id: 'payments-and-finance', audience: 'admin', title: 'Payments and finance', order: 3 },
  { id: 'catalogue-and-pricing', audience: 'admin', title: 'Catalogue and pricing', order: 4 },
  { id: 'workflow-and-settings', audience: 'admin', title: 'Workflow and settings', order: 5 },
  { id: 'notifications-and-app', audience: 'admin', title: 'Notifications and the app', order: 6 },
  { id: 'people-and-security', audience: 'admin', title: 'People and security', order: 7 },
  { id: 'reports-and-audit', audience: 'admin', title: 'Reports and audit', order: 8 },
];

export const articles: HelpArticle[] = [
  // ── Getting started ────────────────────────────────────────────────
  {
    id: 'admin-getting-around-web',
    audience: 'admin',
    platform: 'web',
    section: 'getting-started',
    title: 'Sign in and find your way around the admin console',
    summary:
      'The admin console is where the DentaCarve team runs the platform. You see only the pages your role allows, and every change you make is recorded with your reason.',
    needs: ['A DentaCarve staff role: Super admin, Admin, Operations or Finance.'],
    steps: [
      {
        id: 'sign-in',
        say: 'Go to dentacarve.com, click “Sign in” and sign in with the one-time code we send you.',
        more: 'There are no passwords. Staff sign in the same way as customers, with a code sent to their mobile number or email.',
      },
      {
        id: 'open',
        say: 'Open dentacarve.com/admin. The “Overview” page opens.',
        more: 'If you do not have a staff role, you are sent back to your normal home page.',
      },
      {
        id: 'sidebar',
        say: 'Look at the sidebar. Pages are grouped into Operations, Finance, Configuration, People and Governance.',
        more: 'Operations: Overview, Monitoring, Cases, Designers, Chats. Finance: Payments, Invoices, Payment routing, Credit packs, Reports, Expenses, Analytics. Configuration: Config centre, Case types, Turnaround tiers, Pricing, Workflow, Plans & credits, Notification templates, WhatsApp, Scanner integrations, AI & scan checks, App releases, Push notifications. People: Customers, Users, Roles & permissions. Governance: Audit log.',
      },
      {
        id: 'roles',
        say: 'Check which pages you can see. Your role decides this.',
        more: 'Super admin sees everything, including module switches, roles and sensitive settings. Admin sees everything else. Operations handles cases, assignment, designers, chats, customers, scanner integrations, monitoring and reports. Finance handles payments, refunds, invoices, credits, reports and expenses. A QC reviewer does not use the admin console; QC reviewers work in the designer area.',
      },
      {
        id: 'reason',
        say: 'When you save a change, type why in “Reason (saved to the audit log)”, then confirm.',
        more: 'The reason must be at least 5 characters. Every change, who made it and why goes into the “Audit log”.',
      },
    ],
    tips: [
      'A page that says “Forbidden” is outside your role. Ask a super admin if you need access.',
      'The admin console is always in English, whatever language you picked elsewhere.',
      'Write reasons a colleague will understand later, for example “Customer asked by phone to cancel”.',
    ],
    video: true,
  },
  {
    id: 'admin-overview-web',
    audience: 'admin',
    platform: 'web',
    section: 'getting-started',
    title: 'Read the Overview dashboard',
    summary:
      'The Overview shows how the business is doing right now: open cases, deadlines at risk, revenue and the bank transfers waiting for you.',
    needs: ['Any staff role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Overview” in the sidebar.',
      },
      {
        id: 'window',
        say: 'Pick a “Window” of 7, 14 or 30 days.',
        more: 'The window changes the revenue card and the charts.',
      },
      {
        id: 'cards',
        say: 'Read the cards: “Open cases”, “SLA at risk”, “Revenue” and “Bank transfers to verify”.',
        more: 'SLA means the deadline clock for a case. “SLA at risk” counts cases close to their deadline, and also shows how many are already late or paused.',
      },
      {
        id: 'queue',
        say: 'Click “Open queue” on the bank transfers card to check waiting payments.',
      },
      {
        id: 'charts',
        say: 'Scroll down to see “Revenue per day”, “Cases by status”, “SLA health” and “Designer utilisation”.',
        more: 'Revenue is shown per currency and never added across currencies. Designer utilisation shows active cases against each designer’s limit. Click “Manage” there to open the Designers page.',
      },
    ],
    tips: ['The page refreshes by itself every 60 seconds.'],
    video: true,
  },
  {
    id: 'admin-monitoring-web',
    audience: 'admin',
    platform: 'web',
    section: 'getting-started',
    title: 'Check system health in Monitoring',
    summary:
      'Monitoring shows whether DentaCarve is healthy: the API, the database, errors and background jobs. Use it when something feels slow or broken.',
    needs: ['Operations, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Monitoring” in the sidebar.',
      },
      {
        id: 'health',
        say: 'Read the top cards: “API”, “Database”, “Errors · 24 h” and “Job queue”.',
      },
      {
        id: 'errors',
        say: 'In “Errors, grouped”, pick a “Source” to see errors from the api, web, mobile or worker.',
        more: 'The same error in the same place is one group, so you see how often it happens.',
      },
      {
        id: 'jobs',
        say: 'In “Background jobs”, find a failed job and click its retry button.',
        more: 'Background jobs are tasks that run behind the scenes, like making previews or sending emails.',
      },
      {
        id: 'retry',
        say: 'In “Retry this job”, type a reason and click “Retry”.',
        more: 'The job runs again with the same input.',
      },
      {
        id: 'latency',
        say: 'Scroll to “Latency by route” to see which pages or calls are slow.',
      },
    ],
    video: true,
  },

  // ── Cases and designers ────────────────────────────────────────────
  {
    id: 'admin-find-case-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Find a case',
    summary:
      'The Cases page lists every case from every clinic. Use the filters to find one quickly.',
    needs: ['Operations, Finance, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Cases” in the sidebar. The “All cases” list opens.',
      },
      {
        id: 'search',
        say: 'Type the case ID in “Search”, for example DC-24790.',
      },
      {
        id: 'filters',
        say: 'Narrow the list with “Status”, “Case type”, “Tier” and “SLA”.',
        more: 'Tier is the turnaround speed the customer chose. The page remembers your filters next time.',
      },
      {
        id: 'open-case',
        say: 'Click “Open” on a row to see the full case.',
      },
    ],
    tips: ['No results? Clear one filter at a time to see more cases.'],
    video: true,
  },
  {
    id: 'admin-read-case-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Read a case page',
    summary:
      'The case page shows everything about one case: its status, the prescription, the teeth, design versions, files and history.',
    needs: ['Operations, Finance, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Open a case from the “Cases” list.',
      },
      {
        id: 'badges',
        say: 'Read the badges at the top: status, tier, credits, price and the SLA due time.',
      },
      {
        id: 'payment',
        say: 'If you see an unfinished payment banner, click “Open payments” to follow it up.',
      },
      {
        id: 'rx',
        say: 'Check “Rx” and “Teeth” to see what the dentist ordered.',
        more: 'Rx means the prescription: the dentist’s instructions for the design.',
      },
      {
        id: 'versions',
        say: 'Look at “Design versions”, “Files” and “Activity” to follow the work.',
        more: '“Activity” is the status history, with the time of every change.',
      },
    ],
    video: true,
  },
  {
    id: 'admin-reassign-case-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Give a case to another designer',
    summary:
      'Move a case to a different designer, for example when someone is off sick or overloaded.',
    needs: ['Operations, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Open the case from the “Cases” list.',
      },
      {
        id: 'reassign',
        say: 'Click “Reassign” at the top of the page.',
      },
      {
        id: 'designer',
        say: 'Choose the new person in “Designer”.',
        more: 'Each name shows their active cases against their limit, and “off shift” if they are not working now.',
      },
      {
        id: 'reason',
        say: 'Type a reason, then click “Reassign”.',
        more: 'The new designer is notified. The old designer loses access to the case.',
      },
    ],
    tips: [
      'Only people with the Designer or Freelancer role appear in the list.',
      'Pick someone on shift with free capacity so the deadline is not missed.',
    ],
    video: true,
  },
  {
    id: 'admin-force-transition-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Move a case to another status by hand',
    summary:
      'Force transition moves a case to its next status yourself, when the normal flow is stuck. Use it with care.',
    needs: ['Operations, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Open the case from the “Cases” list.',
      },
      {
        id: 'force',
        say: 'Click “Force transition” at the top of the page.',
      },
      {
        id: 'move-to',
        say: 'Choose the new status in “Move to”.',
        more: 'You only see statuses the workflow allows from the current one.',
      },
      {
        id: 'confirm',
        say: 'Type a clear reason, then click “Force transition”.',
        more: 'The new status shows at once in the badges and in “Activity”.',
      },
    ],
    tips: [
      'The workflow still says no to moves that are not defined, even for admins.',
      'Some moves need a specific permission. If you see an error, ask someone with the right role.',
    ],
    video: true,
  },
  {
    id: 'admin-release-case-from-intake-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Release a case from intake review',
    summary:
      'A case in “Intake review” is waiting for a person to check it. Release it so designers can pick it up.',
    needs: ['Operations, Admin or Super admin role.'],
    steps: [
      {
        id: 'filter',
        say: 'Open “Cases” and set “Status” to “Intake review”.',
      },
      {
        id: 'open',
        say: 'Click “Open” on the case you want to release.',
      },
      {
        id: 'check',
        say: 'Check the “Rx”, “Teeth” and “Files” to make sure the order is complete.',
      },
      {
        id: 'force',
        say: 'Click “Force transition”.',
      },
      {
        id: 'move-to',
        say: 'In “Move to”, choose “Ready for assignment”.',
        more: 'You can also choose “On hold” if something is missing, or “Cancelled”.',
      },
      {
        id: 'confirm',
        say: 'Type a reason, then click “Force transition”. Designers can now take the case.',
      },
    ],
    tips: [
      'Human intake review is switched off by default under “Workflow”, so new cases go straight to designers. You only see this status if someone switched it on.',
    ],
    video: true,
  },
  {
    id: 'admin-designer-settings-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Set a designer’s skills, shift and capacity',
    summary:
      'Skills decide which cases a designer can take. Shift and capacity decide when and how many.',
    needs: ['Operations, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Designers” in the sidebar. The “Design team” list opens.',
      },
      {
        id: 'edit',
        say: 'Click “Edit” on the designer’s row.',
      },
      {
        id: 'skills',
        say: 'In “Skills”, type the case types they can design, separated by commas, for example CROWN_BRIDGE, IMPLANT.',
      },
      {
        id: 'shift',
        say: 'Set “Shift start”, “Shift end” and “Time zone”.',
      },
      {
        id: 'capacity',
        say: 'Set “Max active cases” and “Cases per day”.',
        more: 'These limits stop one person getting too many cases at once.',
      },
      {
        id: 'pay',
        say: 'Set “Rate per credit”, and tick “Freelancer” if they are not in-house.',
      },
      {
        id: 'active',
        say: 'Keep “Active (receives cases)” ticked, unless they should get no new cases.',
      },
      {
        id: 'save',
        say: 'Type a reason, then click “Save”.',
      },
    ],
    tips: [
      'Changes apply to new assignments. Cases already assigned stay with the designer.',
      'Untick “Active (receives cases)” when someone goes on leave, instead of removing their role.',
    ],
    video: true,
  },
  {
    id: 'admin-add-designer-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Add a new designer',
    summary:
      'A person becomes a designer when they get the Designer or Freelancer role. Then you set their skills and shift.',
    needs: [
      'Admin or Super admin role.',
      'The person has signed in to DentaCarve at least once and already belongs to the DentaCarve Platform team.',
    ],
    steps: [
      {
        id: 'users',
        say: 'Click “Users” in the sidebar.',
      },
      {
        id: 'search',
        say: 'Type the person’s name in “Search”.',
      },
      {
        id: 'badge',
        say: 'Under “Memberships”, click the role badge next to “DentaCarve Platform”.',
      },
      {
        id: 'role',
        say: 'In “Role”, choose “Designer” or “Freelance designer”.',
      },
      {
        id: 'save-role',
        say: 'Type a reason, then click “Save role”.',
        more: 'The new role works from the person’s next action. They do not need to sign in again.',
      },
      {
        id: 'designers',
        say: 'Now click “Designers” in the sidebar and find the new person.',
      },
      {
        id: 'edit',
        say: 'Click “Edit” and set their skills, shift and capacity, then click “Save”.',
        more: 'See “Set a designer’s skills, shift and capacity” for each field.',
      },
    ],
    tips: [
      'There is no invite button yet. The person must sign in once first.',
      'Staff roles can only be given on the DentaCarve Platform team, not on a clinic. If the person only shows a clinic under “Memberships”, the console cannot add them to the team yet.',
      'You give the QC reviewer role the same way.',
    ],
    video: true,
  },
  {
    id: 'admin-chats-web',
    audience: 'admin',
    platform: 'web',
    section: 'cases-and-designers',
    title: 'Review designer and dentist chats',
    summary:
      'Every chat between a designer and a dentist is kept. DentaCarve flags messages that share contact details or offer work outside the platform.',
    needs: ['Operations, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Chats” in the sidebar.',
      },
      {
        id: 'filter',
        say: 'Pick a “Filter”: “Breach (red)”, “Warnings”, “Reported”, “Unreviewed” or “All”.',
        more: 'A breach means contact details or an off-platform offer. A warning is something that might be one. Reported means a dentist or designer reported a message.',
      },
      {
        id: 'search',
        say: 'To find one case, type its reference in the search box.',
      },
      {
        id: 'thread',
        say: 'Click a chat to open it.',
      },
      {
        id: 'compare',
        say: 'Compare the original text with “Recipient saw”, and read the AI verdict.',
        more: 'Contact details are hidden from the other person, so “Recipient saw” shows the masked version.',
      },
      {
        id: 'mark',
        say: 'Click “Mark reviewed” on a message, or “Mark all reviewed” for the whole chat.',
      },
    ],
    tips: [
      'Each breach adds a strike to the designer automatically. You can see their strikes in the chat summary.',
      'This page is for review only. You cannot send or delete messages here.',
      'Resetting strikes is not available yet.',
    ],
    video: true,
  },

  // ── Payments and finance ───────────────────────────────────────────
  {
    id: 'admin-verify-bank-transfer-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Verify a bank transfer',
    summary:
      'When a customer pays by bank transfer, you check the money arrived before their files unlock.',
    needs: ['Finance, Admin or Super admin role.', 'Your company bank statement.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Payments” in the sidebar and choose “Bank transfers to verify”.',
      },
      {
        id: 'review',
        say: 'Click “Review” on a transfer.',
      },
      {
        id: 'compare',
        say: 'Compare the “Expected” amount and the UTR with your bank statement.',
        more: 'The UTR is the bank’s reference number for the transfer. Also look at the proof of payment if the customer uploaded one.',
      },
      {
        id: 'amount',
        say: 'Type the amount you really got in “Amount received”.',
      },
      {
        id: 'verify',
        say: 'If it matches, click “Verify”, type a reason and click “Verify payment”.',
        more: 'This marks the payment as received, releases the files to the customer and issues the invoice.',
      },
      {
        id: 'reject',
        say: 'If the money did not arrive, click “Reject” and write a reason the customer will read.',
        more: 'The customer sees your reason and can submit the transfer again.',
      },
    ],
    tips: [
      'If the amount differs, “Verify” stays locked. Tick “Verify anyway (audited)” only when you are sure, for example after a bank fee.',
      'No proof uploaded? Check the UTR on the statement before you verify.',
    ],
    video: true,
  },
  {
    id: 'admin-refund-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Refund a payment',
    summary:
      'Give money back for a paid order, in full or in part. A credit note is issued for every refund.',
    needs: ['Finance, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Payments” in the sidebar and choose “All payments”.',
      },
      {
        id: 'refund',
        say: 'Find the payment and click “Refund”.',
      },
      {
        id: 'amount',
        say: 'Type the amount to refund in “Amount”.',
        more: 'You can refund up to what is left on the payment. The full remaining amount is filled in for you.',
      },
      {
        id: 'cancel',
        say: 'Tick “Also cancel the paid cases” if the cases should stop too.',
      },
      {
        id: 'confirm',
        say: 'Type a reason, then click “Issue refund”.',
      },
    ],
    tips: [
      'Admin and Finance can refund up to their role’s limit, which is 100 in the payment’s currency by default. A bigger refund must be issued by a super admin.',
      'Only payments already received can be refunded.',
      'Refunds from the case page are not available yet. Always use “Payments”.',
    ],
    video: false,
  },
  {
    id: 'admin-invoices-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Find and download invoices',
    summary:
      'Invoices and credit notes are created automatically when a payment is received or refunded. Here you find and download them.',
    needs: ['Finance, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Invoices” in the sidebar.',
      },
      {
        id: 'status',
        say: 'Pick a “Status” to show issued, paid or void invoices.',
      },
      {
        id: 'download',
        say: 'Click the PDF button on a row to download it.',
      },
    ],
    tips: [
      'Invoices are numbered per financial year.',
      'Export invoices carry the LUT text instead of IGST.',
    ],
    video: true,
  },
  {
    id: 'admin-payment-routing-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Choose which payment provider customers use',
    summary:
      'Payment routing decides whether a customer pays with Razorpay, Stripe or bank transfer, based on currency and country.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Payment routing” in the sidebar.',
      },
      {
        id: 'add',
        say: 'Click “Add rule”.',
      },
      {
        id: 'rule',
        say: 'Set the “Currency”, “Country” and “Provider” for the rule.',
        more: 'Leave currency or country empty to match any.',
      },
      {
        id: 'order',
        say: 'Use the up and down arrows to put the most important rule at the top.',
        more: 'Rules are checked from top to bottom. The first rule that matches wins.',
      },
      {
        id: 'default',
        say: 'Pick the “Default provider” for payments no rule matches.',
      },
      {
        id: 'fallback',
        say: 'Switch on “Fall back to bank transfer” if you want a backup when a provider is down.',
      },
      {
        id: 'preview',
        say: 'Check the “Right now” panel to see what a customer would get.',
      },
      {
        id: 'save',
        say: 'Click “Save routing”, type a reason and confirm.',
      },
    ],
    tips: ['The preview includes changes you have not saved yet, so check it before you save.'],
    video: true,
  },
  {
    id: 'admin-credit-packs-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Set up credit packs',
    summary:
      'Credit packs let customers buy credits on top of a plan, or without one. Credits pay for cases.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Credit packs” in the sidebar.',
      },
      {
        id: 'enable',
        say: 'Switch on “Customers can buy credit packs”.',
      },
      {
        id: 'expiry',
        say: 'Set “Bought credits expire after (days)”, or leave it blank so they never expire.',
      },
      {
        id: 'add',
        say: 'Click “Add pack”.',
      },
      {
        id: 'details',
        say: 'Fill in “Code”, “Label” and “Credits”, then tick “Active”. New packs start switched off.',
      },
      {
        id: 'price',
        say: 'Add a price for each currency you sell in.',
        more: 'A pack without a price in the customer’s currency is not shown to that customer.',
      },
      {
        id: 'save',
        say: 'Click “Save packs”, type a reason and confirm.',
      },
    ],
    tips: ['Customers see the packs in the order of this list. Use the arrows to change it.'],
    video: true,
  },
  {
    id: 'admin-adjust-credits-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Add or remove a customer’s credits',
    summary:
      'Give a customer extra credits, for example as a goodwill gesture, or remove credits given by mistake.',
    needs: ['Finance, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Plans & credits” in the sidebar.',
      },
      {
        id: 'adjust',
        say: 'Click “Adjust credits”.',
      },
      {
        id: 'customer',
        say: 'Choose the clinic in “Customer”.',
      },
      {
        id: 'credits',
        say: 'Type the number in “Credits”. Use a minus sign to remove credits.',
      },
      {
        id: 'options',
        say: 'Set “Expires” if needed, and tick “Bonus credits” if the customer did not pay for them.',
      },
      {
        id: 'apply',
        say: 'Type a reason, then click “Apply”.',
      },
    ],
    tips: ['Every change is written to the customer’s credit history.'],
    video: true,
  },
  {
    id: 'admin-add-expense-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Record a company expense',
    summary: 'Keep track of what the company spends, whether it is already paid or still pending.',
    needs: ['Finance, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Expenses” in the sidebar.',
      },
      {
        id: 'add',
        say: 'Click “Add expense”.',
      },
      {
        id: 'status',
        say: 'Choose “Paid”, or “Pending (not paid yet)” if it is booked but not paid.',
      },
      {
        id: 'details',
        say: 'Fill in “Date”, “Category”, “Item”, “Vendor / detail” and “Amount”.',
      },
      {
        id: 'payer',
        say: 'Choose who paid in “Paid by”, and the “Payment mode”.',
        more: 'For a pending expense you can add a “Due date” instead.',
      },
      {
        id: 'receipt',
        say: 'Attach the “Receipt” and add any “Notes”.',
      },
      {
        id: 'reimburse',
        say: 'Tick “Reimbursable” if a partner paid personally and should be paid back.',
      },
      {
        id: 'save',
        say: 'Click “Add expense” to save it. It appears in “All expenses”.',
      },
    ],
    // Expense screens show partners' names and real spend: no public video.
    video: false,
  },
  {
    id: 'admin-settle-expenses-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Pay pending expenses and settle up between partners',
    summary: 'Mark pending expenses as paid, and see which partner owes money to whom.',
    needs: ['Finance, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Expenses” in the sidebar.',
      },
      {
        id: 'pending',
        say: 'In “Pending payments”, click “Mark as paid” on an expense.',
      },
      {
        id: 'paid',
        say: 'Fill in “Paid by”, “Payment mode”, “Paid on” and the final amount, then click “Mark as paid”.',
      },
      {
        id: 'owes',
        say: 'Scroll to “Who owes whom” to see each partner’s paid amount, share and net.',
        more: 'Only reimbursable expenses paid personally and not yet settled count here.',
      },
      {
        id: 'square',
        say: 'Read “To square up” to see who should pay whom, and how much.',
      },
      {
        id: 'settle',
        say: 'Once the money is paid back, click “Mark all as reimbursed” and confirm.',
      },
    ],
    // Expense screens show partners' names and real spend: no public video.
    video: false,
  },
  {
    id: 'admin-expense-options-web',
    audience: 'admin',
    platform: 'web',
    section: 'payments-and-finance',
    title: 'Import, export and set up expense lists',
    summary:
      'Bring expenses in from a spreadsheet, download them, and edit the lists used in the expense form.',
    needs: ['Finance, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Expenses” in the sidebar.',
      },
      {
        id: 'import',
        say: 'Click “Import CSV”, then choose a file or paste the CSV text.',
        more: 'The dialog lists the columns the file needs.',
      },
      {
        id: 'export',
        say: 'Click “Export CSV” to download your expenses.',
      },
      {
        id: 'options',
        say: 'Click “Options” to edit payers and partners, categories and payment modes.',
      },
      {
        id: 'shares',
        say: 'For each partner, set their share percent.',
      },
    ],
    tips: [
      'Partner shares must add up to 100%.',
      'Renaming an option also renames it on past expenses.',
      'Deleting an expense removes it for good. Check twice before you confirm.',
    ],
    // Expense screens show partners' names and real spend: no public video.
    video: false,
  },

  // ── Catalogue and pricing ──────────────────────────────────────────
  {
    id: 'admin-case-types-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'Add or change a case type',
    summary:
      'Case types are what dentists can order, like a crown or a bridge. Each one has its own files, prescription form and quality checklist.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Case types” in the sidebar.',
      },
      {
        id: 'new',
        say: 'Click “New case type”, or “Edit” on an existing one.',
      },
      {
        id: 'basics',
        say: 'On “Basics”, fill in the name, code, category, credit weight and designer skill.',
        more: 'Credit weight is how many plan credits one unit uses. 1.00 is one crown. Also set the minimum and maximum units, allowed tiers, and whether teeth must be next to each other, for bridges.',
      },
      {
        id: 'files',
        say: 'On “Required files”, click “Add file slot” for each file the dentist must upload.',
      },
      {
        id: 'rx',
        say: 'On “Rx form”, add the questions the dentist answers. Watch the live preview.',
      },
      {
        id: 'qc',
        say: 'On “QC checklist”, click “Add check” for each point the reviewer must confirm.',
      },
      {
        id: 'translations',
        say: 'On “Translations”, add the Arabic, French and Russian names.',
      },
      {
        id: 'save',
        say: 'Click “Review & save”, type a reason and click “Save case type”.',
      },
    ],
    tips: [
      'Changes apply to new orders. Existing cases keep the Rx form they started with.',
      'Prices for case types are set under “Pricing”.',
    ],
    video: true,
  },
  {
    id: 'admin-tiers-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'Set turnaround tiers',
    summary:
      'Tiers are the delivery speeds customers choose, like standard or express. Each tier has its own deadline, capacity and price.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Turnaround tiers” in the sidebar.',
      },
      {
        id: 'edit',
        say: 'Click “Edit” on a tier, or “New tier” to add one.',
      },
      {
        id: 'hours',
        say: 'Set “Turnaround (hours)” and the “Calendar”.',
        more: 'The calendar says when the clock runs: all day every day, business hours, or staffed hours.',
      },
      {
        id: 'capacity',
        say: 'Set “Daily capacity” and what happens “When full”.',
        more: 'Leave capacity empty for no limit. When full, you can show the next slot, use a waitlist or hide the tier.',
      },
      {
        id: 'price',
        say: 'Set the “Price multiplier”. 1.00 means the base price.',
      },
      {
        id: 'save',
        say: 'Check the “Time zone” and translations, type a reason and click “Save tier”.',
      },
    ],
    tips: ['Tier changes apply to new cases only. Cases already running keep their deadline.'],
    video: true,
  },
  {
    id: 'admin-pricing-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'Change prices',
    summary:
      'Prices live in versioned price lists. You make a draft, change it, and publish it from a date you choose.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Pricing” in the sidebar.',
      },
      {
        id: 'draft',
        say: 'Click “New draft”.',
      },
      {
        id: 'details',
        say: 'Pick the “Price list” and the “Effective from” date, type a reason and click “Create draft”.',
        more: 'The draft copies the latest version. Nothing changes for customers until you publish.',
      },
      {
        id: 'currency',
        say: 'Choose the “Currency” you want to edit.',
      },
      {
        id: 'edit',
        say: 'Change the prices for each case type and tier. Changed prices turn amber.',
      },
      {
        id: 'save',
        say: 'Click “Save draft”.',
      },
      {
        id: 'publish',
        say: 'Click “Publish”, type a reason and confirm.',
      },
      {
        id: 'preview',
        say: 'Use “Price preview” to check what a customer will pay.',
        more: 'Pick an organisation, case type, units and tier. It uses the same maths as checkout.',
      },
    ],
    tips: ['Old orders keep the price they were quoted. New prices apply from the effective date.'],
    video: true,
  },
  {
    id: 'admin-plans-web',
    audience: 'admin',
    platform: 'web',
    section: 'catalogue-and-pricing',
    title: 'Create or change a plan',
    summary:
      'Plans are memberships customers subscribe to. A plan can include credits, a discount on every case, or both.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Plans & credits” in the sidebar.',
      },
      {
        id: 'new',
        say: 'Click “New plan”, or “Edit plan” on an existing one.',
      },
      {
        id: 'basics',
        say: 'Fill in “Name”, “Code”, “Duration” and “Discount on every case (%)”.',
      },
      {
        id: 'price',
        say: 'Set the primary currency and price, and add prices for other currencies.',
      },
      {
        id: 'credits',
        say: 'Set “Credits included”, “Overage per credit” and “Rollover periods”.',
        more: '0 credits makes a discount-only membership. Overage is the price of each extra credit. Leave it empty for no overage.',
      },
      {
        id: 'perks',
        say: 'Type the “Perks”, one per line, and add translations.',
      },
      {
        id: 'flags',
        say: 'Tick “Private” for a plan offered to one customer, and keep “Active” ticked.',
      },
      {
        id: 'save',
        say: 'Type a reason, then click “Save plan”.',
      },
    ],
    tips: [
      'Saving makes a new plan version. Current subscribers move to it at their next renewal.',
    ],
    video: true,
  },

  // ── Workflow and settings ──────────────────────────────────────────
  {
    id: 'admin-workflow-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Change the case workflow',
    summary:
      'The workflow is the list of steps every case goes through. You can switch optional steps on or off, and publish a new version.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Workflow” in the sidebar.',
      },
      {
        id: 'draft',
        say: 'Click “Edit as new draft”.',
        more: 'The published version cannot be changed directly. You always work on a draft.',
      },
      {
        id: 'steps',
        say: 'In “Steps”, switch optional steps on or off.',
        more: 'The steps are Human intake review, off by default; Quality control, on; Payment before release, always on; Automatic assignment; and Auto-close after download.',
      },
      {
        id: 'graph',
        say: 'In the graph, drag from one status to another to add a move between them.',
        more: 'Click a line to see who can make that move, or to remove it.',
      },
      {
        id: 'validate',
        say: 'Click “Validate” to check the workflow has no mistakes.',
      },
      {
        id: 'save',
        say: 'Click “Save draft”.',
      },
      {
        id: 'publish',
        say: 'Click “Publish”, type a reason and click “Publish workflow”.',
      },
    ],
    tips: [
      'Publishing affects only new cases. Cases already running keep the version they started with.',
      'Payment before release is locked on, so files are never released before payment.',
    ],
    video: true,
  },
  {
    id: 'admin-settings-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Change a setting or feature flag',
    summary:
      'The Config centre holds every setting and feature switch. You can change a setting for everyone, or only for one country, plan, clinic, role or user.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Config centre” in the sidebar.',
      },
      {
        id: 'search',
        say: 'Type part of the setting name in “Search settings”.',
        more: 'Tick “Flags only” to see just the on and off switches.',
      },
      {
        id: 'edit',
        say: 'Click “Edit” on the setting.',
      },
      {
        id: 'scope',
        say: 'Choose the “Scope”: Global, Country, Plan, Organization, Role or User.',
        more: 'Scope means who the setting applies to. For anything other than Global, also fill in “Scope id”.',
      },
      {
        id: 'value',
        say: 'Change the value in the form.',
        more: 'Some settings are shown as JSON text. Check the brackets carefully.',
      },
      {
        id: 'save',
        say: 'Click “Save”, type a reason and click “Save setting”.',
        more: 'The change takes effect at once.',
      },
      {
        id: 'reset',
        say: 'To undo an override, click “Reset to default”.',
      },
    ],
    tips: [
      'The most specific scope wins: user, then organisation, role, plan, country, and global last.',
      'Check “All overrides” to see every scope where the setting is changed.',
      'Settings marked “Sensitive” can only be changed by a super admin.',
    ],
    video: true,
  },
  {
    id: 'admin-modules-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Switch a module on or off',
    summary:
      'Modules are big parts of DentaCarve, like a payment method or an integration. A super admin can switch them on or off.',
    needs: ['Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Config centre” in the sidebar and scroll to “Module registry”.',
      },
      {
        id: 'check',
        say: 'Read the module’s dependencies before you change it.',
        more: 'A module that others depend on cannot be switched off until they are off.',
      },
      {
        id: 'toggle',
        say: 'Click the module’s switch.',
      },
      {
        id: 'confirm',
        say: 'Type a reason and confirm.',
      },
    ],
    tips: [
      'Modules marked “Core” are locked and always on.',
      'Switching a module off hides its pages and features for everyone. Tell the team first.',
    ],
    video: false,
  },
  {
    id: 'admin-ai-scan-checks-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Set up AI drafts and scan quality checks',
    summary:
      'DentaCarve can check every uploaded scan and give it a score, and prepare an AI first draft for designers.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “AI & scan checks” in the sidebar.',
      },
      {
        id: 'ai',
        say: 'In “AI first draft”, switch “AI prep package on” on or off. It saves as soon as you click.',
        more: 'You can also start it automatically on submit, and choose it per case type.',
      },
      {
        id: 'check',
        say: 'In “Scan quality check”, switch on “Check scans after upload”.',
        more: 'Every scan gets a score from 0 to 100 with plain-English issues, like holes or low resolution.',
      },
      {
        id: 'scores',
        say: 'Set “Warn below score” and “Too low below score”.',
      },
      {
        id: 'block',
        say: 'Switch on “Stop submit when quality is too low” if bad scans should be blocked.',
      },
      {
        id: 'save',
        say: 'Click “Save thresholds”. They save straight away.',
      },
    ],
    video: true,
  },
  {
    id: 'admin-scanner-integrations-web',
    audience: 'admin',
    platform: 'web',
    section: 'workflow-and-settings',
    title: 'Manage scanner integrations',
    summary:
      'Customers can connect their scanner cloud, like 3Shape or Medit, so scans arrive in DentaCarve by themselves.',
    needs: ['Operations, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Scanner integrations” in the sidebar.',
      },
      {
        id: 'connectors',
        say: 'In “Connectors”, switch on the scanner clouds customers may connect.',
        more: 'Clouds marked “Partner agreement needed” stay off for customers until their keys are set up.',
      },
      {
        id: 'sync',
        say: 'In “Sync options”, choose “Hourly polling” and “Create draft orders automatically”.',
        more: 'Polling means DentaCarve checks for new scans every hour. Set the default case type and turnaround for drafts, then click “Save defaults”.',
      },
      {
        id: 'connections',
        say: 'In “Connections”, click “Sync” to fetch a customer’s new scans now.',
      },
      {
        id: 'log',
        say: 'Check the “Sync log” to see every attempt and any failures.',
      },
    ],
    video: true,
  },

  // ── Notifications and the app ──────────────────────────────────────
  {
    id: 'admin-templates-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'Edit notification messages',
    summary:
      'Change the words of the emails, push notifications and in-app messages DentaCarve sends, in each language.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Notification templates” in the sidebar.',
      },
      {
        id: 'language',
        say: 'Pick the “Language”: English, Arabic, French or Russian.',
      },
      {
        id: 'event',
        say: 'Choose the message you want to change from the list.',
        more: 'Each message is tied to an event, like a design being ready, and sent by email, push or in-app.',
      },
      {
        id: 'switch',
        say: 'Use “Send this notification” to switch the message on or off.',
      },
      {
        id: 'text',
        say: 'Edit the “Subject” and “Body”. Keep the variables in curly brackets.',
        more: 'Variables are filled in for each person, like the case reference. The list of allowed variables is under the body.',
      },
      {
        id: 'preview',
        say: 'Check the “Preview”.',
      },
      {
        id: 'save',
        say: 'Click “Save”, type a reason and click “Save template”.',
      },
    ],
    tips: [
      'Made a mistake? Click “Restore default text”.',
      'SMS and sign-in code messages cannot be edited here yet.',
    ],
    video: true,
  },
  {
    id: 'admin-whatsapp-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'Set up WhatsApp messages and scan intake',
    summary:
      'DentaCarve can send case updates on WhatsApp and accept scans that dentists send to the WhatsApp number.',
    needs: ['Admin or Super admin role.', 'Templates approved by Meta for your WhatsApp account.'],
    steps: [
      {
        id: 'open',
        say: 'Click “WhatsApp” in the sidebar.',
      },
      {
        id: 'event',
        say: 'In “Template messages”, pick an event and click “Add”.',
      },
      {
        id: 'template',
        say: 'Type the Meta template name and language, and switch it on.',
      },
      {
        id: 'save-templates',
        say: 'Click “Save templates”, type a reason and confirm.',
      },
      {
        id: 'intake',
        say: 'In “Scan intake”, switch on “Accept scans on WhatsApp”.',
      },
      {
        id: 'defaults',
        say: 'Set the default case type and turnaround for notes that do not name one.',
        more: 'Also set how long files join the same draft, and how many messages one sender may send per hour.',
      },
      {
        id: 'save-intake',
        say: 'Click “Save intake”, type a reason and confirm.',
      },
    ],
    tips: [
      'If the page says the WhatsApp channel is off, switch it on in the “Config centre” first.',
      'Only dentists with a verified mobile number can send scans this way.',
    ],
    video: true,
  },
  {
    id: 'admin-push-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'Send a push notification to app users',
    summary:
      'Send a message to people’s phones, for example to announce a new service. You choose who gets it and when.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Push notifications” in the sidebar. The “Compose” tab opens.',
      },
      {
        id: 'text',
        say: 'Type the “Title” and “Message”, and add an image if you like.',
      },
      {
        id: 'tap',
        say: 'Choose what opens in “When tapped, open”.',
      },
      {
        id: 'audience',
        say: 'Choose the “Audience”: Everyone, Customers, Designers, Staff, one organisation or one user.',
        more: 'Open “Refine” to target by platform, app version, language or recent activity.',
      },
      {
        id: 'test',
        say: 'Click “Send test to me” to see it on your own phone.',
      },
      {
        id: 'when',
        say: 'Choose “Send now” or “Schedule” and pick a time.',
      },
      {
        id: 'send',
        say: 'Click the send button and confirm.',
      },
    ],
    tips: [
      'A push cannot be recalled once sent. A scheduled one can be cancelled in “Campaigns” until it goes out.',
      'Use “Reuse” in “Campaigns” to copy an old message.',
      'In “Devices”, click “Prune stale” to remove phones that no longer get messages.',
      'People who switched push off in their settings are skipped.',
    ],
    video: false,
  },
  {
    id: 'admin-app-releases-web',
    audience: 'admin',
    platform: 'web',
    section: 'notifications-and-app',
    title: 'Roll out app updates and set the minimum version',
    summary: 'Control who gets a new app update, and stop very old app versions from being used.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “App releases” in the sidebar.',
      },
      {
        id: 'channel',
        say: 'Pick the “Channel” and “Platform”.',
      },
      {
        id: 'rollout',
        say: 'Under over-the-air updates, click a percentage to send an update to more people.',
        more: 'OTA means an app update sent without the app store. Start small, like 20%, then go up to 100% if all is well.',
      },
      {
        id: 'problems',
        say: 'If something goes wrong, click “Pause” or “Roll back”.',
        more: '“Archive” hides an old update from the list.',
      },
      {
        id: 'gate',
        say: 'Under “Native version gate”, set the “Latest build” and “Minimum supported build”.',
        more: 'Builds older than the minimum are blocked and must update from the store. Also check the “Store link” and the update message.',
      },
      {
        id: 'save',
        say: 'Click “Save gate”, type a reason and confirm.',
      },
    ],
    tips: [
      'New updates are published by the developers from CI. They appear here for you to roll out.',
      'Raise the minimum build only when old versions must stop working.',
    ],
    video: true,
  },

  // ── People and security ────────────────────────────────────────────
  {
    id: 'admin-customers-web',
    audience: 'admin',
    platform: 'web',
    section: 'people-and-security',
    title: 'Find, suspend or reactivate a customer',
    summary:
      'The Customers page lists every clinic and lab. You can suspend one, for example for unpaid bills.',
    needs: [
      'Any staff role can view customers.',
      'Admin or Super admin role to suspend or reactivate.',
    ],
    steps: [
      {
        id: 'open',
        say: 'Click “Customers” in the sidebar.',
      },
      {
        id: 'search',
        say: 'Type the clinic name in “Search”.',
        more: 'Each row shows the country, currency, plan, credits, members and cases.',
      },
      {
        id: 'suspend',
        say: 'Click “Suspend” on the row.',
      },
      {
        id: 'confirm',
        say: 'Type a reason and click “Suspend” again.',
        more: 'Members are signed out and cannot place new orders. Cases already running continue.',
      },
      {
        id: 'reactivate',
        say: 'To undo it later, click “Reactivate” and confirm.',
      },
    ],
    tips: ['Adding or removing a clinic’s members is not available here yet.'],
    video: true,
  },
  {
    id: 'admin-users-web',
    audience: 'admin',
    platform: 'web',
    section: 'people-and-security',
    title: 'Change a user’s role or suspend a user',
    summary:
      'The Users page lists every person. Here you change someone’s role or stop them from signing in.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Users” in the sidebar.',
      },
      {
        id: 'find',
        say: 'Type a name in “Search”. Tick “Staff only” to see just the DentaCarve team.',
        more: 'Phone numbers and emails are partly hidden for privacy.',
      },
      {
        id: 'badge',
        say: 'Click the role badge under “Memberships” to change that role.',
      },
      {
        id: 'role',
        say: 'Choose the new “Role”, type a reason and click “Save role”.',
        more: 'The change works from the person’s next action.',
      },
      {
        id: 'suspend',
        say: 'To block someone, click “Suspend”, type a reason and confirm.',
        more: 'All their sessions end at once. Click “Reactivate” to let them back in.',
      },
    ],
    tips: [
      'This is how someone becomes a designer, QC reviewer or admin. There is no invite button.',
      'Only a super admin can give the Super admin role.',
      'You cannot change your own staff role.',
    ],
    video: true,
  },
  {
    id: 'admin-roles-web',
    audience: 'admin',
    platform: 'web',
    section: 'people-and-security',
    title: 'Edit roles and permissions',
    summary:
      'A role is a set of permissions. A super admin can change what each role may do, or create a new role.',
    needs: ['Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Roles & permissions” in the sidebar.',
      },
      {
        id: 'pick',
        say: 'Pick a role from the list, or click “New role”.',
      },
      {
        id: 'details',
        say: 'For a new role, fill in “Name”, “Scope” and “Description”.',
        more: 'Scope says who the role is for: a customer organisation, or the DentaCarve staff platform.',
      },
      {
        id: 'permissions',
        say: 'Tick the permissions the role needs. They are grouped by module.',
      },
      {
        id: 'save',
        say: 'Click “Save role”, type a reason and confirm.',
      },
    ],
    tips: [
      'Everyone with the role gets the new permissions on their next action.',
      'Give each role only what it needs. Removing a permission can block people’s daily work.',
    ],
    video: false,
  },

  // ── Reports and audit ──────────────────────────────────────────────
  {
    id: 'admin-reports-web',
    audience: 'admin',
    platform: 'web',
    section: 'reports-and-audit',
    title: 'Run and download a report',
    summary:
      'Reports show revenue, cases, deadlines, designer work and customer balances for any period.',
    needs: ['Operations, Finance, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Reports” in the sidebar.',
      },
      {
        id: 'report',
        say: 'Choose a “Report”, like revenue, SLA performance or designer productivity.',
      },
      {
        id: 'period',
        say: 'Set the “From” and “To” dates, and “Group by” week or month.',
      },
      {
        id: 'run',
        say: 'Click “Run” to see the report on screen.',
      },
      {
        id: 'download',
        say: 'Click “CSV” or “PDF” to download it.',
      },
      {
        id: 'background',
        say: 'For a long period, click “Run in background”. We email you when it is ready.',
        more: 'Finished background reports also appear in “Recent runs”. Download links expire after a short time.',
      },
    ],
    video: true,
  },
  {
    id: 'admin-analytics-web',
    audience: 'admin',
    platform: 'web',
    section: 'reports-and-audit',
    title: 'Read website and app analytics',
    summary:
      'Analytics shows how people find DentaCarve and how many of them sign up, order and pay.',
    needs: ['Operations, Finance, Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Analytics” in the sidebar.',
      },
      {
        id: 'period',
        say: 'Pick a period and a “Platform”.',
      },
      {
        id: 'totals',
        say: 'Read the totals: “Visitors”, “Sessions”, “Sign-ups”, “Paid orders” and “Revenue”.',
      },
      {
        id: 'funnel',
        say: 'Check the “Conversion funnel” to see where people drop off.',
        more: 'It goes from visitors to new accounts, first orders, approved designs and paid orders.',
      },
      {
        id: 'sources',
        say: 'Scroll to “Daily trend”, “Acquisition” and the top pages, CTAs and events.',
        more: 'Acquisition shows where visitors came from. A CTA is a button that asks people to act, like “Sign up”.',
      },
      {
        id: 'explore',
        say: 'In “Events explorer”, filter events and click “Export CSV” to download them.',
      },
    ],
    tips: ['Visitor counts include only people who accepted analytics cookies.'],
    video: true,
  },
  {
    id: 'admin-audit-log-web',
    audience: 'admin',
    platform: 'web',
    section: 'reports-and-audit',
    title: 'Check who changed what in the audit log',
    summary:
      'The audit log records every change in the console: who made it, when, and the reason they gave.',
    needs: ['Admin or Super admin role.'],
    steps: [
      {
        id: 'open',
        say: 'Click “Audit log” in the sidebar.',
      },
      {
        id: 'filter',
        say: 'Filter by “Entity”, “Action”, the person’s user id, or the “From” and “To” dates.',
        more: 'Entity is the kind of thing changed, like Setting or Case.',
      },
      {
        id: 'expand',
        say: 'Click “Show before and after” on a row to see exactly what changed.',
        more: 'You also see the request id, which helps developers find the matching logs.',
      },
      {
        id: 'more',
        say: 'Click “Load more” to see older entries.',
      },
    ],
    tips: ['Entries can never be edited or deleted.'],
    video: true,
  },
];
