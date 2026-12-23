import type { CtaDoc, ManualContent, ScreenDoc } from '../types';

/** Same buttons on every Reports tab (Revenue, Case volume, SLA, Designers, Customers). */
const REPORT_CTAS: Record<string, CtaDoc> = {
  Revenue: {
    does: 'Shows the money report: payments taken, by period, payment provider, currency and plan.',
    to: 'web-reports',
  },
  'Case volume & mix': {
    does: 'Shows how many cases came in, were delivered, cancelled or remade, split by case type, tier and where the order came from.',
    to: 'web-reports--case-volume-mix',
  },
  'SLA performance': {
    does: 'Shows how many cases were delivered on time, the average turnaround and every late case.',
    to: 'web-reports--sla-performance',
  },
  'Designer productivity': {
    does: 'Shows each designer’s work: cases designed, time spent and how often QC sent work back.',
    to: 'web-reports--designer-productivity',
  },
  'Customers, credits & receivables': {
    does: 'Shows active and new customers, credit use and invoices that are still unpaid.',
    to: 'web-reports--customers-credits-receivables',
  },
  From: { does: 'The first day the report covers.' },
  To: { does: 'The last day the report covers.' },
  'Group by': { does: 'Adds up the numbers per day, week or month.' },
  Currency: { does: 'Shows one currency only, or all of them (money is never added across currencies).' },
  Run: { does: 'Builds the report on the screen for the dates you picked.' },
  CSV: { does: 'Downloads the same report as a spreadsheet file you can open in Excel.' },
  PDF: { does: 'Downloads the same report as a PDF you can print or share.' },
  'Run in background': {
    does: 'For long date ranges: the report is made in the background and you get an email when it is ready. It then appears under “Recent runs”.',
  },
  'Download *': {
    does: 'Downloads a report that was made in the background. Old files are removed after a while.',
  },
};

const reportTab = (name: string, purpose: string): ScreenDoc => ({
  purpose,
  reach: `Click “Reports” in the side menu, then the “${name}” tab.`,
  ctas: REPORT_CTAS,
});

export const ops: ManualContent = {
  intro:
    'This manual is for the DentaCarve team members who run the platform from the admin console on the website. It walks through every page of the console, from the daily work (cases, designers, chats, payments) to money, reports and setup, and explains in plain words what each numbered button does. You only see the pages your staff role allows, and every change you save is recorded with your name and reason.',

  sections: {
    'Getting around':
      'How the admin console is laid out: the side menu on the left lists every page, grouped into Operations, Finance, Configuration and People. The Overview page is the home page you see first.',
    'Daily operations':
      'The pages you use every day to keep cases moving: system health, the list of all cases, one case in detail, designers and their workload, and the chats between designers and dentists.',
    Money:
      'Everything about money: checking bank transfers, invoices, which payment company takes a payment, the credit packs customers can buy, reports, the founders’ own expense book and website/app analytics.',
  },

  common: {
    // Header
    'Account menu for*': {
      does: 'Opens a small menu with your name, email, organisation and role, and a “Sign out” button.',
    },
    'DentaCarve Admin console': { does: 'The DentaCarve logo. Takes you back to the Overview page.', to: 'web-overview' },

    // Side menu: Operations
    Overview: { does: 'Opens the Overview page: the console’s home with the key numbers.', to: 'web-overview' },
    Monitoring: { does: 'Opens Monitoring: is the system healthy, errors and background jobs.', to: 'web-monitoring' },
    Cases: { does: 'Opens the list of all cases from all customers.', to: 'web-cases' },
    Designers: { does: 'Opens the list of designers with their workload, shift and settings.', to: 'web-designers' },
    Chats: { does: 'Opens all designer–dentist chats, with flagged messages to review.', to: 'web-chats' },

    // Side menu: Finance
    Payments: { does: 'Opens Payments: bank transfers to check and all payments.', to: 'web-payments' },
    Invoices: { does: 'Opens the list of all invoices and credit notes.', to: 'web-invoices' },
    'Payment routing': {
      does: 'Opens the page that decides which payment company takes each payment.',
      to: 'web-payment-routing',
    },
    'Credit packs': { does: 'Opens the credit packs customers can buy.', to: 'web-credit-packs' },
    Reports: { does: 'Opens Reports: revenue, cases, deadlines, designers and customers.', to: 'web-reports' },
    Expenses: { does: 'Opens the founders’ company expense book.', to: 'web-expenses' },
    Analytics: { does: 'Opens website and app analytics: visitors, sign-ups and orders.', to: 'web-analytics' },

    // Side menu: Configuration
    'Config centre': { does: 'Opens the Config centre: all global settings and feature switches.', to: 'web-config' },
    Settings: { does: 'Opens the Config centre: all global settings and feature switches.', to: 'web-config' },
    'Case types': { does: 'Opens the list of case types (crown, bridge and so on).', to: 'web-case-types' },
    'Turnaround tiers': { does: 'Opens the turnaround speeds customers can choose.', to: 'web-tiers' },
    Pricing: { does: 'Opens the price lists.', to: 'web-pricing' },
    Workflow: { does: 'Opens the case workflow: the steps a case goes through.', to: 'web-workflow' },
    'Plans & credits': { does: 'Opens subscription plans and customer credits.', to: 'web-plans' },
    'Notification templates': {
      does: 'Opens the text of the emails, texts and app messages DentaCarve sends.',
      to: 'web-templates',
    },
    WhatsApp: { does: 'Opens the WhatsApp messages and WhatsApp scan intake settings.', to: 'web-whatsapp' },
    'Scanner integrations': {
      does: 'Opens the connections to scanner companies that send scans to DentaCarve.',
      to: 'web-integrations',
    },
    'AI & scan checks': { does: 'Opens the AI and automatic scan quality check settings.', to: 'web-ai' },
    'App releases': { does: 'Opens phone app updates and the minimum app version.', to: 'web-releases' },
    'Push notifications': { does: 'Opens the page to send push notifications to app users.', to: 'web-push' },

    // Side menu: People and governance
    Customers: { does: 'Opens the list of customer clinics and labs.', to: 'web-orgs' },
    Users: { does: 'Opens the list of every user account.', to: 'web-users' },
    'Roles & permissions': { does: 'Opens the roles and what each role may do.', to: 'web-roles' },
    'Audit log': { does: 'Opens the audit log: who changed what, when and why.', to: 'web-audit' },

    // Menu footer
    'Help centre': {
      does: 'Opens the admin help guides in a new browser tab.',
    },
  },

  screens: {
    // ── Getting around ───────────────────────────────────────────────
    'web-overview': {
      purpose:
        'The home page of the admin console. It shows how the business is doing right now: open cases, deadlines at risk, revenue and bank transfers waiting for you, plus charts of revenue, cases by status, deadline health and designer workload.',
      reach: 'Sign in with a staff account and open the admin console, or click “Overview” in the side menu.',
      ctas: {
        '7 days': { does: 'Shows revenue and charts for the last 7 days.' },
        '14 days': { does: 'Shows revenue and charts for the last 14 days (the default).' },
        '30 days': { does: 'Shows revenue and charts for the last 30 days.' },
        'Open queue': {
          does: 'Opens Payments with the bank transfers that are waiting for you to check.',
          to: 'web-payments',
        },
        Manage: {
          does: 'Opens the Designers page so you can change a designer’s workload limit or shift.',
          to: 'web-designers',
        },
      },
      tips: [
        '“SLA” means the deadline clock of a case. “SLA at risk” counts cases close to their deadline, and also shows how many are already late or paused.',
        'A red bar under “Designer utilisation” means that designer has more active cases than their limit.',
        'On a small laptop screen the side menu does not fit: scroll inside the menu to see the lower pages.',
      ],
    },

    // ── Daily operations ─────────────────────────────────────────────
    'web-monitoring': {
      purpose:
        'Shows whether DentaCarve is healthy: the server, the database, recent errors, background jobs (like making previews or sending emails) and which parts are slow. Use it when something feels slow or broken.',
      reach: 'Click “Monitoring” in the side menu.',
      ctas: {
        All: { does: 'Shows errors from every part of the system.' },
        api: { does: 'Shows only errors from the server.' },
        web: { does: 'Shows only errors from the website.' },
        mobile: { does: 'Shows only errors from the phone app.' },
        worker: { does: 'Shows only errors from the background jobs.' },
        'Retry *': { does: 'Runs this failed background job again. It asks for a reason first.' },
      },
      tips: [
        'The page refreshes by itself every 30 seconds.',
        'A failed background job has a retry button. It asks for a reason, then runs the job again with the same input.',
      ],
    },
    'web-cases': {
      purpose:
        'The list of every case from every customer, with its status, type, speed and deadline. Use the filters to find a case quickly.',
      reach: 'Click “Cases” in the side menu.',
      ctas: {
        Search: { does: 'Type a case number (like DC-…) to find that case.' },
        Status: { does: 'Shows only cases in the status you pick, for example “In Design”.' },
        'Case type': { does: 'Shows only one kind of case, for example crowns.' },
        Tier: { does: 'Shows only cases with the turnaround speed you pick.' },
        SLA: { does: 'Shows only cases that are on track, close to their deadline, or already late.' },
        Open: { does: 'Opens that case with all its details.', to: 'web-case' },
      },
    },
    'web-case': {
      purpose:
        'Everything about one case: status, speed, credits or price, deadline, the prescription, the teeth, design versions, files and the full history. From here you can give the case to another designer or move it to another status by hand.',
      reach: 'Click “Open” on a case in the Cases list, or “Open case” in a chat.',
      ctas: {
        Cases: { does: 'Goes back to the list of all cases.', to: 'web-cases' },
        Reassign: {
          does: 'Gives the case to another designer. You pick the designer and type a reason; the new designer is told and the old one loses access.',
        },
        'Force transition': {
          does: 'Moves the case to another status by hand, skipping the normal flow. You pick the new status and type a reason; it is saved in the audit log.',
        },
      },
      tips: [
        'Use “Force transition” only when something is stuck. Only moves the workflow allows are offered.',
        'If the case has an unfinished payment, a yellow band at the top links to Payments.',
      ],
    },
    'web-designers': {
      purpose:
        'The list of designers with their skills, current workload, cases per day, pay rate and whether they are on shift. You can change how each designer receives work.',
      reach: 'Click “Designers” in the side menu, or “Manage” on the Overview page.',
      ctas: {
        Edit: {
          does: 'Opens a form to change the designer’s skills, shift times, time zone, maximum active cases, cases per day, pay rate per credit, freelancer and active switches. Saving asks for a reason.',
        },
      },
      tips: [
        'Changes affect new work only. Cases already given to a designer stay with them.',
        'Untick “Active (receives cases)” to stop a designer from getting new cases, for example during leave.',
      ],
    },
    'web-chats': {
      purpose:
        'Every chat between a designer and a dentist is kept here. DentaCarve flags messages that share phone numbers or emails, or offer work outside the platform, so you can review them.',
      reach: 'Click “Chats” in the side menu.',
      ctas: {
        'Search by case reference': { does: 'Type a case number to find its chat.' },
        'Breach (red)': {
          does: 'Shows chats with contact details or an outside-the-platform offer that nobody has reviewed yet.',
        },
        Warnings: { does: 'Shows chats with messages that might be a problem.' },
        Unreviewed: { does: 'Shows chats with flagged messages still waiting for review.' },
        All: { does: 'Shows every chat.' },
        'PAYGO-*': { does: 'The case number. Opens that chat so you can read all its messages.', to: 'web-chat' },
        'DC-*': { does: 'The case number. Opens that chat so you can read all its messages.', to: 'web-chat' },
      },
      tips: ['This page is for checking only. You cannot send or delete messages here.'],
    },
    'web-chat': {
      purpose:
        'One chat in full, exactly as typed, with a summary of the customer, the designer, the designer’s strikes and how many messages were flagged. Mark flagged messages as reviewed once you have checked them.',
      reach: 'Click a chat on the Chats page.',
      ctas: {
        'All chats': { does: 'Goes back to the list of chats.', to: 'web-chats' },
        'Open case': { does: 'Opens the case this chat belongs to.', to: 'web-case' },
      },
      tips: [
        'Flagged messages have a “Mark reviewed” button; “Mark all reviewed” clears the whole chat at once.',
        'Each breach adds a strike to the designer automatically.',
        'Users cannot delete messages, so what you see is the full record.',
      ],
    },

    // ── Money ────────────────────────────────────────────────────────
    'web-payments': {
      purpose:
        'Check bank transfers that customers say they have paid, and see every payment. When you verify a transfer, the payment is marked as received, the customer gets their files and the invoice is issued.',
      reach: 'Click “Payments” in the side menu, or “Open queue” on the Overview page.',
      ctas: {
        'Bank transfers to verify': { does: 'Shows only bank transfers waiting for you to check.' },
        'All payments': {
          does: 'Shows every payment. Paid online payments have a “Refund” button here (asks for an amount and a reason, and issues a credit note).',
        },
        Review: {
          does: 'Opens that transfer on the right: the expected amount, bank reference, cases and the proof the customer uploaded.',
        },
        'Amount received (*': {
          does: 'Type the amount you actually see on the bank statement. If it is different from what was expected, you must tick “Verify anyway” first.',
        },
        Reject: {
          does: 'Rejects the transfer. You type a reason, the customer sees it and can submit again.',
        },
        Verify: {
          does: 'Asks you to confirm, then marks the payment as received, releases the files to the customer and issues the invoice.',
        },
      },
      tips: [
        'Always compare the bank reference (UTR) with your bank statement before you click “Verify”.',
        'If there is no proof picture, check the reference on the statement.',
      ],
    },
    'web-invoices': {
      purpose:
        'Every invoice and credit note DentaCarve has issued, numbered per financial year. You can filter them and download the PDF.',
      reach: 'Click “Invoices” in the side menu.',
      ctas: {
        Status: { does: 'Shows only invoices that are issued, paid or void.' },
        'Download *': { does: 'Opens the invoice PDF so you can save or print it.' },
      },
    },
    'web-payment-routing': {
      purpose:
        'Decides which payment company (Razorpay, Stripe or bank transfer) takes a customer’s payment. Rules are checked from top to bottom; the first one that fits wins, otherwise the default is used. The right side shows what a customer would get right now.',
      reach: 'Click “Payment routing” in the side menu.',
      ctas: {
        'Add rule': { does: 'Adds a new empty rule at the bottom of the list.' },
        'Customer country': {
          does: 'Pick a country to preview, on the right, which payment company a customer from there would get.',
        },
        Currency: { does: 'The rule only applies to payments in this currency.' },
        Country: { does: 'The rule only applies to customers from this country.' },
        Provider: { does: 'The payment company used when this rule fits.' },
        'Move rule *': {
          does: 'The arrow buttons move the rule one place up (checked earlier) or down (checked later).',
        },
        'Remove rule *': { does: 'Removes the rule from the list (only after you save).' },
        'Default provider': { does: 'The payment company used when no rule fits.' },
        'Fall back to bank transfer': {
          does: 'When on, customers are offered bank transfer if the chosen payment company cannot take the payment.',
        },
        Discard: { does: 'Throws away your unsaved changes.' },
        'Save routing': {
          does: 'Asks for a reason, then saves the rules. They apply to all customers straight away and are written to the audit log.',
        },
      },
    },
    'web-credit-packs': {
      purpose:
        'The credit packs customers can buy on top of, or without, a plan. You set how many credits each pack has, its price in each currency, the order they are shown in, and whether bought credits expire.',
      reach: 'Click “Credit packs” in the side menu.',
      ctas: {
        'Top-ups enabled': { does: 'When off, customers cannot see or buy credit packs in the app or on the website.' },
        'Bought credits expire after (days)': {
          does: 'How many days bought credits last. Leave it empty so they never expire.',
        },
        'Add pack': { does: 'Adds a new empty pack to fill in.' },
        Code: { does: 'A short internal name for the pack, in capitals.' },
        Label: { does: 'The name customers see.' },
        Credits: { does: 'How many credits the customer gets.' },
        'Pack *': { does: 'When off, the pack is hidden from customers but kept here.' },
        'Move *': { does: 'The arrow buttons move the pack one place earlier or later in the list customers see.' },
        'Remove INR price': { does: 'Removes the price in rupees. Customers paying in rupees will not see this pack.' },
        'Remove USD price': { does: 'Removes the price in dollars. Customers paying in dollars will not see this pack.' },
        'Remove *': { does: 'Removes the whole pack (only after you save).' },
        INR: { does: 'The pack price in Indian rupees.' },
        USD: { does: 'The pack price in US dollars.' },
        'Add currency': { does: 'Pick another currency to add a price in.' },
        'Add price': { does: 'Adds a price box for the currency you picked.' },
        Discard: { does: 'Throws away your unsaved changes.' },
        'Save packs': {
          does: 'Asks for a reason, then saves the packs. Customers see the changes straight away; it is written to the audit log.',
        },
      },
      tips: ['A pack without a price in a customer’s currency is not offered to that customer.'],
    },
    'web-reports': reportTab(
      'Revenue',
      'Run business reports for any dates, see them on screen and download them as a spreadsheet or PDF. This tab shows revenue: the money taken, by period, payment company, currency and plan.',
    ),
    'web-reports--case-volume-mix': reportTab(
      'Case volume & mix',
      'How many cases came in, were delivered, cancelled or remade, split by case type, turnaround tier and where the order came from (website, app, scanner and so on).',
    ),
    'web-reports--sla-performance': reportTab(
      'SLA performance',
      'How well DentaCarve keeps its deadlines: share of cases delivered on time, average turnaround, and the list of late cases.',
    ),
    'web-reports--designer-productivity': reportTab(
      'Designer productivity',
      'How much each designer did: cases designed, time spent on assigned work and how often QC sent work back for changes. Also shows designer earnings.',
    ),
    'web-reports--customers-credits-receivables': reportTab(
      'Customers, credits & receivables',
      'Active and new customers, how customers used their credits, and invoices that are still unpaid with how old they are.',
    ),
    'web-expenses': {
      purpose:
        'The founders’ internal expense book: what the company has paid, what is booked but not paid yet, and who owes whom between partners. Only staff with the expenses permission see it.',
      reach: 'Click “Expenses” in the side menu.',
      ctas: {
        Options: {
          does: 'Opens the dropdown lists used by the form (categories, who paid, payment modes) and each partner’s share. Renaming an option renames it on past expenses too.',
        },
        'Import CSV': {
          does: 'Adds many expenses at once from a spreadsheet file or pasted text. Rows already present are skipped.',
        },
        'Export CSV': { does: 'Downloads the expenses shown (with your filters) as a spreadsheet file.' },
        'Add expense': { does: 'Opens a form to record a new expense, paid or still pending.' },
        'From date': { does: 'Shows only expenses on or after this date.' },
        'To date': { does: 'Shows only expenses on or before this date.' },
        Category: { does: 'Shows only one category of expense.' },
        'Paid by': { does: 'Shows only expenses paid by one person or by the company account.' },
        Status: { does: 'Shows only paid or only pending expenses.' },
        Search: { does: 'Finds expenses by their name or detail.' },
        'Mark as paid': {
          does: 'For a pending expense: opens a form to say who paid, how, when and the final amount, then moves it to paid.',
        },
        'Mark all as reimbursed': {
          does: 'Asks you to confirm, then marks everything owed between partners (within your filters) as paid back. You can reopen rows later.',
        },
        'Select all reimbursable': {
          does: 'Ticks every row that someone paid personally, so you can mark them as paid back together.',
        },
        'Select *': { does: 'Ticks this row so you can mark it as paid back together with others.' },
        'Edit *': { does: 'Opens the expense so you can change it. Earlier versions are kept in its history.' },
        'Delete *': {
          does: 'Asks you to confirm, then removes the expense from the totals. Its edit history is kept.',
        },
      },
      tips: ['This page holds the company’s private spending. Do not share screenshots of it outside the founders.'],
    },
    'web-analytics': {
      purpose:
        'Shows how people find DentaCarve and how many of them sign up, order and pay: visitors, sessions, a conversion funnel, daily trend, traffic sources, top pages and buttons, and a list of individual events.',
      reach: 'Click “Analytics” in the side menu.',
      ctas: {
        'Last 7 days': { does: 'Shows the last 7 days.' },
        'Last 30 days': { does: 'Shows the last 30 days.' },
        'Last 90 days': { does: 'Shows the last 90 days.' },
        From: { does: 'Pick your own start date.' },
        To: { does: 'Pick your own end date.' },
        Platform: { does: 'Shows only the website, only the phone app, or both.' },
      },
      tips: ['Visitor numbers count only people who accepted analytics cookies.'],
    },
  },
};
