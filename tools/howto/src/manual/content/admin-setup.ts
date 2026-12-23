import type { ManualContent } from '../types';

/**
 * Admin manual, second half: Setup, Messages, Connections, People and access.
 * Merged with admin-ops.ts in admin.ts (side menu and header live there).
 */
export const setup: ManualContent = {
  intro: '',
  sections: {
    Setup:
      'These pages decide what DentaCarve sells and how a case moves: the settings and feature switches, the products dentists can order (case types), the delivery speeds (turnaround tiers), the prices, the steps every case goes through (workflow) and the memberships (plans). Every change asks you for a short reason and is written to the audit log. Most changes only apply to new orders; cases already running keep what they started with.',
    Messages:
      'These pages control what DentaCarve tells people: the wording of emails and in-app messages, the WhatsApp messages and scans sent by WhatsApp, and push notifications sent to phones. Check your wording twice: a push cannot be called back once it is sent.',
    Connections:
      'These pages connect DentaCarve to other tools: dentists’ scanner clouds, the automatic scan checks and AI first drafts that help designers, and the phone app versions people are allowed to use.',
    'People and access':
      'These pages are about who can do what: the clinics and labs that buy from us, every person with an account, the roles that decide what each person may do, and the audit log that records every change made in the console.',
  },
  common: {},
  screens: {
    // ── Setup ────────────────────────────────────────────────────────
    'web-config': {
      purpose:
        'The Config centre holds every setting and on/off switch in DentaCarve. On the left, the module list switches whole parts of the product on or off. On the right, you can change any setting for everyone, or only for one country, plan, clinic, role or person.',
      reach: 'Click “Config centre” in the side menu.',
      ctas: {
        'View audit log': {
          does: 'Opens the audit log, where you can see every change made here, who made it and why.',
          to: 'web-audit',
        },
        'Search settings': {
          does: 'Type part of a setting’s name or description to find it quickly.',
        },
        'Flags only': {
          does: 'Tick to show only the on/off switches and hide the other settings.',
        },
        'Enable *': {
          does: 'Switches this module on for every user. It asks for a reason first, and it only works when the modules it needs are already on.',
        },
        'Disable *': {
          does: 'Switches this module off for every user straight away, hiding its pages and features. It asks for a reason and warns you if other modules depend on it.',
        },
        Edit: {
          does: 'Opens the setting so you can change its value, for everyone or for one country, plan, clinic, role or person. You give a reason when you save, and the change works at once.',
        },
      },
      tips: [
        'The most specific choice wins: a person’s own setting beats their clinic’s, which beats the global one.',
        'Modules marked “Core” are always on and cannot be switched off.',
        'Tell the team before you switch a module off: people lose those pages immediately.',
      ],
    },
    'web-case-types': {
      purpose:
        'Case types are the products dentists can order, like a crown or a bridge. Each one has its own required files, prescription questions and quality checklist.',
      reach: 'Click “Case types” in the side menu.',
      ctas: {
        'New case type': {
          does: 'Opens a form to add a new product: name, credit weight, designer skill, required files, prescription questions, quality checks and translations.',
        },
        'Disable *': {
          does: 'Stops dentists ordering this case type. It asks for a reason first. Cases already open are not affected.',
        },
        'Enable *': {
          does: 'Lets dentists order this case type again. It asks for a reason first.',
        },
        Edit: {
          does: 'Opens this case type so you can change its details, files, prescription questions or checklist. You give a reason when you save.',
        },
      },
      tips: [
        'Changes apply to new orders. Existing cases keep the prescription form they started with.',
        'Prices for case types are set on the Pricing page.',
      ],
    },
    'web-tiers': {
      purpose:
        'Turnaround tiers are the delivery speeds dentists choose, like standard or express. Each tier has its own deadline, working calendar, daily capacity and price multiplier.',
      reach: 'Click “Turnaround tiers” in the side menu.',
      ctas: {
        'New tier': {
          does: 'Opens a form to add a new delivery speed with its hours, calendar, capacity and price multiplier.',
        },
        'Disable *': {
          does: 'Stops dentists choosing this delivery speed. It asks for a reason first.',
        },
        'Enable *': {
          does: 'Lets dentists choose this delivery speed again. It asks for a reason first.',
        },
        Edit: {
          does: 'Opens this tier so you can change its hours, calendar, capacity, what happens when it is full, and its price multiplier.',
        },
      },
      tips: [
        'New deadlines apply only to cases submitted after you save. Running cases keep their deadline.',
        'A price multiplier of 1.00 means the normal price.',
      ],
    },
    'web-pricing': {
      purpose:
        'Prices live in price lists with versions. You make a draft copy, change the prices, and publish it from a date you choose. The price preview shows what a customer would pay.',
      reach: 'Click “Pricing” in the side menu.',
      ctas: {
        'New draft': {
          does: 'Makes a draft copy of the latest price list. Nothing changes for customers until you publish it.',
        },
        INR: { does: 'Shows and edits the prices in Indian rupees.' },
        USD: { does: 'Shows and edits the prices in US dollars.' },
        '* price in INR': {
          does: 'The rupee price of this case type at this speed, in the draft. Changed prices turn amber and show the live price below.',
        },
        '* price in USD': {
          does: 'The dollar price of this case type at this speed, in the draft. Changed prices turn amber and show the live price below.',
        },
        'Effective from': { does: 'The date the new prices start.' },
        'Save draft': { does: 'Keeps your changes in the draft. Customers still see the live prices.' },
        'Publish v*': {
          does: 'Makes the draft the live price list from the date you chose. Older orders keep the price they were placed at.',
        },
        Organisation: {
          does: 'Price preview: pick a customer to see the price they would get, including their plan discount.',
        },
        'Case type': { does: 'Price preview: pick what is being ordered.' },
        Units: { does: 'Price preview: type how many teeth or units.' },
        Tier: {
          does: 'Price preview: pick the delivery speed. The preview uses the same sums as checkout.',
        },
      },
      tips: [
        'Old orders keep the price they were quoted. New prices only apply from the effective date.',
        'Changed prices in a draft turn amber so you can spot them.',
      ],
    },
    'web-workflow': {
      purpose:
        'The workflow is the list of steps every case goes through, from submitted to delivered. You can switch optional steps on or off and publish a new version.',
      reach: 'Click “Workflow” in the side menu.',
      ctas: {
        'Workflow version': {
          does: 'Picks which version of the workflow to look at, for example the published one or a draft.',
        },
        'Edit as new draft': {
          does: 'Makes a draft copy of the published workflow so you can change it. The published one is never changed directly.',
        },
        'Zoom In': { does: 'Makes the step diagram bigger.' },
        'Zoom Out': { does: 'Makes the step diagram smaller.' },
        'Fit View': { does: 'Fits the whole step diagram on the screen.' },
        Validate: {
          does: 'Checks the workflow for mistakes, like a step that can never be reached, and lists any problems.',
        },
        'Save draft': { does: 'Keeps your changes in the draft. Running and new cases are not affected yet.' },
        Publish: { does: 'Makes the draft the workflow for all new cases.' },
        'Turn on *': {
          does: 'Switches this optional step on in the draft, for example a human check of new cases before design. It is greyed out on a published version.',
        },
        'Turn off *': {
          does: 'Switches this optional step off in the draft. It is greyed out on a published version, and locked steps cannot be switched off.',
        },
      },
      tips: [
        'Publishing only affects new cases. Running cases keep the version they started with.',
        '“Payment before release” is always on, so files are never released before payment.',
      ],
    },
    'web-plans': {
      purpose:
        'Plans are memberships customers subscribe to. A plan can include prepaid credits, a discount on every case, or both. You can also add or remove credits for one customer here.',
      reach: 'Click “Plans & credits” in the side menu.',
      ctas: {
        'Adjust credits': {
          does: 'Adds or removes credits for one customer, for example as a goodwill bonus. You give a reason, and it is written to their credit history.',
        },
        'New plan': {
          does: 'Opens a form to create a new plan: name, length, discount, prices, credits included and perks.',
        },
        'Edit plan': {
          does: 'Opens this plan so you can change it. Saving makes a new version; current subscribers move to it at their next renewal.',
        },
      },
      tips: [
        'A plan with 0 credits is a discount-only membership.',
        'Tick “Private” to offer a plan to one customer only.',
      ],
    },

    // ── Messages ─────────────────────────────────────────────────────
    'web-templates': {
      purpose:
        'Change the words of the emails, phone notifications and in-app messages DentaCarve sends, in each language. Pick a message on the left, edit it on the right and check the preview.',
      reach: 'Click “Notification templates” in the side menu.',
      ctas: {
        English: { does: 'Shows and edits the English wording.' },
        'العربية': { does: 'Shows and edits the Arabic wording.' },
        Français: { does: 'Shows and edits the French wording.' },
        Русский: { does: 'Shows and edits the Russian wording.' },
        'Send this notification': {
          does: 'Switch off to stop sending this message on this channel. It takes effect when you press Save.',
        },
        'Account deletion*': {
          does: 'Opens the message sent when someone asks to delete their account, or when that request is cancelled or blocked.',
        },
        'Data export ready*': {
          does: 'Opens the message telling someone their data download is ready.',
        },
        'Report ready*': {
          does: 'Opens the message telling a staff member their background report is ready.',
        },
        'Admin*': {
          does: 'Opens the alert message sent to staff when something in the system needs attention.',
        },
        Body: {
          does: 'The text of the message. Keep the words in curly brackets: they are filled in for each person, like the case number.',
        },
        'Restore default text': {
          does: 'Puts back DentaCarve’s original wording in the form. Nothing is saved until you press Save.',
        },
        Save: {
          does: 'Saves this message after you give a reason. Every new message of this kind uses the new wording.',
        },
      },
      tips: [
        'If the page warns that the curly-bracket words differ from the original, check you did not delete or misspell one.',
        'Each message is listed by its event and channel: email, push (phone) or in-app.',
      ],
    },
    'web-whatsapp': {
      purpose:
        'Set which case updates are sent on WhatsApp, and how scans that dentists send to our WhatsApp number become draft orders.',
      reach: 'Click “WhatsApp” in the side menu.',
      ctas: {
        'Config centre': {
          does: 'Opens the Config centre, where the WhatsApp channel itself is switched on.',
          to: 'web-config',
        },
        'Event to add': {
          does: 'Pick a case event, like a payment being due, that should also be sent on WhatsApp.',
        },
        Add: { does: 'Adds the chosen event to the list below.' },
        'PAYMENT_DUE template name': {
          does: 'The name of the message template approved by Meta (WhatsApp’s owner) for this event. It must match exactly.',
        },
        'PAYMENT_DUE language': {
          does: 'The language code of that approved template, for example “en”.',
        },
        'Send PAYMENT_DUE on WhatsApp': {
          does: 'Switches this WhatsApp message on or off. Press “Save templates” to keep the change.',
        },
        'Remove PAYMENT_DUE': {
          does: 'Removes this event from the WhatsApp list. Press “Save templates” to keep the change.',
        },
        Discard: { does: 'Throws away the changes you made in this box.' },
        'Save templates': {
          does: 'Saves the WhatsApp message list after you give a reason.',
        },
        'WhatsApp intake enabled': {
          does: 'When on, dentists with a verified mobile number can send a scan and a short note to our WhatsApp number, and it becomes a draft order.',
        },
        'Case type when the note names none': {
          does: 'What to order when the dentist’s note does not say, for example a crown.',
        },
        'Turnaround when the note names none': {
          does: 'Which delivery speed to use when the note does not say.',
        },
        'Join the same draft within (min)': {
          does: 'Files and notes sent within this many minutes go into one draft order.',
        },
        'Messages per sender per hour': {
          does: 'The most messages one person can send in an hour. Above this we stop and reply once.',
        },
        'Sign-up reply to unknown numbers every (h)': {
          does: 'How often we send a “please sign up” reply to a number we do not know.',
        },
        'Hold files for (min)': {
          does: 'For dentists in several clinics: how long we keep their files while we wait for them to say which clinic.',
        },
        'Remember their pick for (h)': {
          does: 'How long we remember the clinic they chose. 0 means we ask every time.',
        },
        'Web address for case links': {
          does: 'The website address used in the “finish your order” link. Leave blank for the normal one.',
        },
        'Sign-up link for unknown numbers': {
          does: 'The link we send to numbers we do not know. Leave blank for the normal sign-in page.',
        },
        'Save intake': {
          does: 'Saves the scan intake settings after you give a reason.',
        },
      },
      tips: [
        'If the page says the WhatsApp channel is off, no WhatsApp messages go out until it is switched on in the Config centre.',
        'Only templates already approved by Meta can be sent.',
      ],
    },
    'web-push': {
      purpose:
        'Send a notification to people’s phones, for example to announce a new service. The Compose tab is where you write it, choose who gets it and when. The preview on the right shows how it will look.',
      reach: 'Click “Push notifications” in the side menu. The Compose tab opens first.',
      ctas: {
        Compose: { does: 'Write and send a new phone notification.', to: 'web-push' },
        Campaigns: {
          does: 'Shows every notification sent or scheduled, with how many were delivered and opened.',
          to: 'web-push--campaigns',
        },
        Devices: {
          does: 'Shows every phone that can receive notifications.',
          to: 'web-push--devices',
        },
        Analytics: {
          does: 'Shows how many notifications were sent each day and for which events.',
          to: 'web-push--analytics',
        },
        Title: { does: 'The bold first line of the notification. Keep it short.' },
        Message: { does: 'The text under the title.' },
        'Image (optional)': {
          does: 'A web link to a picture to show in the notification. Leave blank for none.',
        },
        'When tapped, open': {
          does: 'Choose what opens when someone taps the notification, for example just the app or a certain page.',
        },
        Everyone: { does: 'Sends to every person with the app.' },
        Customers: { does: 'Sends only to dentists, clinics and labs.' },
        Designers: { does: 'Sends only to designers.' },
        Staff: { does: 'Sends only to the DentaCarve team.' },
        'One organisation': {
          does: 'Sends only to the people in one clinic or lab. A search box appears to pick it.',
        },
        'One user': { does: 'Sends to one person. A search box appears to pick them.' },
        'Refine (platform, app version, language, activity)': {
          does: 'Opens extra filters: iPhone or Android, app version, language, and how recently people used the app.',
        },
        on: {
          does: 'Inside “Refine”: tick iPhone (iOS) and/or Android to choose which phones get it.',
        },
        '(icon)': {
          does: 'Inside “Refine” or “Schedule”: a box for app version, language, recent activity or the send time.',
        },
        'Send now': { does: 'The notification goes out as soon as you send it.' },
        Schedule: { does: 'Pick a date and time for it to go out later.' },
        'Send test to me': {
          does: 'Sends this notification only to your own phone so you can check it.',
        },
        'Send to *': {
          does: 'Sends (or schedules) the notification to all the phones counted here. It asks you to confirm first, and once sent it cannot be called back.',
        },
      },
      tips: [
        'Always press “Send test to me” first.',
        'People who switched notifications off in their settings are skipped.',
        'A scheduled notification can still be cancelled in the Campaigns tab until it goes out.',
      ],
    },
    'web-push--campaigns': {
      purpose:
        'A list of every notification sent or scheduled, with how many phones accepted it and how many people tapped it.',
      reach: 'On Push notifications, click the “Campaigns” tab.',
      ctas: {
        Compose: { does: 'Goes back to writing a new notification.', to: 'web-push' },
        Campaigns: { does: 'This tab.' },
        Devices: { does: 'Shows every phone that can receive notifications.', to: 'web-push--devices' },
        Analytics: { does: 'Shows daily sending numbers.', to: 'web-push--analytics' },
        'Show test sends': {
          does: 'Tick to also show the test notifications people sent to themselves.',
        },
      },
      tips: [
        'Use “Cancel” on a scheduled one to stop it before it goes out.',
        'Use “Reuse” to copy an old notification into the Compose tab.',
      ],
    },
    'web-push--devices': {
      purpose:
        'A list of every signed-in phone that can receive notifications, and who it belongs to.',
      reach: 'On Push notifications, click the “Devices” tab.',
      ctas: {
        Compose: { does: 'Goes back to writing a new notification.', to: 'web-push' },
        Campaigns: { does: 'Shows every notification sent or scheduled.', to: 'web-push--campaigns' },
        Devices: { does: 'This tab.' },
        Analytics: { does: 'Shows daily sending numbers.', to: 'web-push--analytics' },
        'Prune stale': {
          does: 'Removes phones that have not been seen for a time you choose (usually the app was deleted). It asks you to confirm first.',
        },
        All: { does: 'Shows iPhones and Android phones.' },
        iOS: { does: 'Shows only iPhones.' },
        Android: { does: 'Shows only Android phones.' },
        'Search devices by user': { does: 'Type a person’s name to find their phones.' },
      },
      tips: ['A removed phone starts getting notifications again the next time the person opens the app.'],
    },
    'web-push--analytics': {
      purpose:
        'Shows how many notifications were sent each day over the last 30 days, how many failed, and which events sent the most.',
      reach: 'On Push notifications, click the “Analytics” tab.',
      ctas: {
        Compose: { does: 'Goes back to writing a new notification.', to: 'web-push' },
        Campaigns: { does: 'Shows every notification sent or scheduled.', to: 'web-push--campaigns' },
        Devices: { does: 'Shows every phone that can receive notifications.', to: 'web-push--devices' },
        Analytics: { does: 'This tab.' },
      },
    },

    // ── Connections ──────────────────────────────────────────────────
    'web-integrations': {
      purpose:
        'Dentists can connect their scanner’s cloud account so their scans arrive in DentaCarve by themselves. Here you choose which scanner clouds are offered, how often we check for new scans, and you see every sync attempt.',
      reach: 'Click “Scanner integrations” in the side menu.',
      ctas: {
        'Enable *': {
          does: 'Lets dentists connect this scanner cloud. It saves as soon as you click. Clouds without a partner agreement stay unavailable until their keys are set up.',
        },
        'Hourly polling': {
          does: 'When on, DentaCarve checks every connected account for new scans once an hour. Saves at once.',
        },
        'Auto-create drafts': {
          does: 'When on, every new scan becomes a draft order the dentist only has to finish. Saves at once.',
        },
        'Draft case type': { does: 'What those automatic drafts are ordered as, for example a crown.' },
        'Draft turnaround': { does: 'Which delivery speed those drafts get.' },
        'Max scans per sync': { does: 'The most scans brought in each time (1 to 200).' },
        'Save defaults': { does: 'Saves the three draft settings above.' },
        Sync: { does: 'Fetches this customer’s new scans right now instead of waiting for the hourly check.' },
        Connector: { does: 'Sync log: show attempts for one scanner cloud only.' },
        Status: { does: 'Sync log: show only successful or failed attempts.' },
      },
      tips: ['If a customer says their scans are missing, look for a failed row in the sync log.'],
    },
    'web-ai': {
      purpose:
        'DentaCarve can check every uploaded scan and give it a score from 0 to 100, and can prepare an AI first draft that designers start from. Here you switch these on and set how strict the scan check is.',
      reach: 'Click “AI & scan checks” in the side menu.',
      ctas: {
        'Check after upload': {
          does: 'When on, every scan a dentist uploads is checked and scored, with plain-English problems like holes or low detail.',
        },
        'AI prep package on': {
          does: 'Switches the AI first draft for designers on or off. Saves as soon as you click.',
        },
        'Auto on submit': {
          does: 'When on, the AI draft starts by itself when a case is submitted. When off, designers start it themselves. Saves at once.',
        },
        'Warn below score': {
          does: 'Scans scoring below this show the dentist a warning.',
        },
        'Too low below score': {
          does: 'Scans scoring below this count as too low. It must be the same as or lower than the warning score.',
        },
        'Block submit': {
          does: 'When on, dentists cannot submit a case whose scan is too low. When off, they are only warned.',
        },
        'AI for *': {
          does: 'Switches the AI first draft on or off for this case type only. Saves at once.',
        },
        'Block on serious issues': {
          does: 'When on, serious problems like big holes or wrong units count as too low, whatever the score.',
        },
        'Save thresholds': { does: 'Saves the scan check settings on the left.' },
      },
      tips: ['Start with “Block submit” off so dentists are warned, not stopped, until you trust the scores.'],
    },
    'web-releases': {
      purpose:
        'Control which versions of the phone app people may use. Updates that skip the app store can be sent to a share of phones at a time. The version gate stops very old app versions from being used.',
      reach: 'Click “App releases” in the side menu.',
      ctas: {
        production: { does: 'Shows the live app that dentists and designers use.' },
        development: { does: 'Shows the test app used by the team.' },
        All: { does: 'Shows releases for iPhone and Android.' },
        iOS: { does: 'Shows only iPhone releases.' },
        Android: { does: 'Shows only Android releases.' },
        'Latest build': {
          does: 'The newest app build number in the store. People on older builds see an “update available” message.',
        },
        'Version name': { does: 'The version people see in the store, like 1.4.0.' },
        'Minimum supported build': {
          does: 'Builds older than this are blocked and must update from the store before they can use the app.',
        },
        'Store link': { does: 'The App Store or Play Store link the update screen opens.' },
        'Message on the update screen': {
          does: 'Optional words shown to people asked to update.',
        },
        'Latest build is live in the store': {
          does: 'Tick only when the new build can really be downloaded from the store.',
        },
        'Save gate': {
          does: 'Saves the version settings for this phone type after you give a reason. If you raised the minimum, it warns that older builds will be blocked.',
        },
        'Release flow — how a change reaches phones': {
          does: 'Opens a short explanation of how a change travels from the developers to people’s phones.',
        },
      },
      tips: [
        'Raise the minimum build only after the new build is live in the store, or people will be stuck.',
        'Roll out an update slowly (for example 20% first) and watch Monitoring before going to 100%.',
      ],
    },

    // ── People and access ────────────────────────────────────────────
    'web-orgs': {
      purpose:
        'The list of every clinic and lab that uses DentaCarve, with their country, currency, plan, credits, members and cases. You can suspend a customer here, for example for unpaid bills.',
      reach: 'Click “Customers” in the side menu.',
      ctas: {
        Search: { does: 'Type a clinic or lab name to find it.' },
        Suspend: {
          does: 'Blocks this customer: all its members are signed out and cannot order. Running cases continue. It asks for a reason first.',
        },
        Reactivate: {
          does: 'Lets a suspended customer’s members sign in and order again. It asks for a reason first.',
        },
      },
      tips: ['Adding or removing a clinic’s members is not available here yet.'],
    },
    'web-users': {
      purpose:
        'The list of every person with an account. Here you change someone’s role, or stop them from signing in. Phone numbers and emails are partly hidden for privacy.',
      reach: 'Click “Users” in the side menu.',
      ctas: {
        'Staff only': { does: 'Tick to show only the DentaCarve team.' },
        Search: { does: 'Type a name to find a person.' },
        'Change role in*': {
          does: 'Changes this person’s role in that clinic or in the DentaCarve team, for example to designer or admin. It asks for a reason, and works from their next action.',
        },
        Suspend: {
          does: 'Stops this person signing in. They are signed out everywhere at once. It asks for a reason first.',
        },
        Reactivate: { does: 'Lets a suspended person sign in again.' },
      },
      tips: [
        'This is how someone becomes a designer, QC reviewer or admin. There is no invite button.',
        'Only a super admin can give the Super admin role, and you cannot change your own staff role.',
      ],
    },
    'web-roles': {
      purpose:
        'A role is a set of permissions, like “Designer” or “Finance”. Pick a role on the left to see what it may do, tick or untick permissions on the right, and save. Only a super admin can change roles.',
      reach: 'Click “Roles & permissions” in the side menu.',
      ctas: {
        'New role': {
          does: 'Starts a new role. Fill in its name, who it is for (a customer or the DentaCarve team) and a description.',
        },
        'Dentist / approver*': {
          does: 'Opens this role to see and change its permissions. Each row shows how many permissions and people it has.',
        },
        'Save role': {
          does: 'Saves the role after you give a reason. Everyone with this role gets the new permissions on their next action.',
        },
        'audit.view*': { does: 'Can read the audit log.' },
        'case.approve*': { does: 'Can accept a finished design for the clinic.' },
        'case.assign*': { does: 'Can give a case to a designer or move it to another designer.' },
        'case.cancel.any*': { does: 'Can cancel a case at any stage, even during design.' },
        'case.cancel*': { does: 'Can cancel the clinic’s own cases.' },
        'case.create*': { does: 'Can start new orders.' },
        'case.design*': { does: 'Can work on cases given to them as a designer.' },
        'case.intake*': { does: 'Can check new cases before design and put cases on hold.' },
        'case.note.internal*': { does: 'Can write and read team-only notes on a case.' },
        'case.patient_reference.view*': { does: 'Can see the patient reference on a case.' },
        'case.qc*': { does: 'Can pass or fail designs in quality control.' },
        'case.remake*': { does: 'Can ask for a remake of a delivered design.' },
        'case.request_changes*': { does: 'Can ask the designer for changes.' },
        'case.requote*': { does: 'Can change the price quoted on a case.' },
        'case.submit*': { does: 'Can send a finished order to DentaCarve.' },
        'case.update*': { does: 'Can edit draft orders and fix cases on hold.' },
        'case.view.all*': { does: 'Can see every case from every customer.' },
        'case.view*': { does: 'Can see their own clinic’s cases.' },
        'chat.moderate*': { does: 'Can read every case chat and review flagged messages.' },
        'designer.manage*': { does: 'Can change designers’ skills, shifts, capacity and pay.' },
        'config.edit*': { does: 'Can change settings, products, prices setup and the workflow.' },
        'config.security.edit*': { does: 'Can change security, sign-in code and data-keeping settings.' },
        'config.view*': { does: 'Can look at settings without changing them.' },
        'expenses.manage*': { does: 'Can record, edit, settle, import and export company expenses.' },
        'module.toggle*': { does: 'Can switch whole modules on or off.' },
        'file.download.input*': { does: 'Can download the scans a dentist uploaded (without patient details).' },
        'file.download.output*': { does: 'Can download finished design files once released.' },
        'file.release.override*': {
          does: 'Can release files of an unpaid case. Asks for extra sign-in and is recorded.',
        },
        'file.upload*': { does: 'Can upload files to a case.' },
        'freelancer.manage*': { does: 'Can manage freelance designers and their payouts.' },
        'role.edit*': { does: 'Can change roles and their permissions (this page).' },
        'app.release.manage*': { does: 'Can manage phone app updates and the version gate.' },
        'user.manage*': { does: 'Can change people’s roles, suspend them and edit their details.' },
        'user.view*': { does: 'Can see the list of people.' },
        'monitoring.manage*': { does: 'Can retry background jobs that failed.' },
        'monitoring.view*': { does: 'Can see errors, background jobs and system health.' },
        'notification.broadcast*': {
          does: 'Can send push notifications and see campaigns and devices.',
        },
        'notification.template.edit*': { does: 'Can change the wording of notifications.' },
        'org.create.on_behalf*': { does: 'Can create a clinic or lab account for a customer.' },
        'org.manage*': { does: 'Can edit the clinic’s details and preferences.' },
        'org.members.manage*': { does: 'Can invite or remove clinic members and set their roles.' },
        'org.view.all*': { does: 'Can see every clinic and lab.' },
        'org.view*': { does: 'Can see their own clinic’s details.' },
        'payment.pay*': { does: 'Can pay for cases.' },
        'payment.settings*': { does: 'Can change payment provider settings.' },
        'payment.verify*': { does: 'Can confirm bank transfers have arrived.' },
        'payment.view*': { does: 'Can see payments and invoices.' },
        'refund.issue*': { does: 'Can give refunds, within set limits.' },
        'price.edit*': { does: 'Can change price lists, tiers and price rules.' },
        'price.override*': {
          does: 'Can set a price by hand on a case. Asks for extra sign-in and is recorded.',
        },
        'promotion.edit*': { does: 'Can create and change promotions.' },
      },
      tips: [
        'Give each role only what it needs. Removing a permission can stop people doing their daily work.',
        'System roles come with DentaCarve; check with the team before changing them.',
      ],
    },
    'web-audit': {
      purpose:
        'The audit log records every change made in the console: who made it, when, and the reason they gave. Entries can never be edited or deleted.',
      reach: 'Click “Audit log” in the side menu, or “View audit log” on the Config centre.',
      ctas: {
        Entity: { does: 'Type the kind of thing that changed, like Setting or Case, to filter the list.' },
        Action: { does: 'Type the kind of change, like setting.update, to filter the list.' },
        'Actor user id': { does: 'Paste a person’s user id to see only their changes.' },
        From: { does: 'Show changes from this date.' },
        To: { does: 'Show changes up to this date.' },
        'Show before and after': {
          does: 'Opens the row to show exactly what the value was before and after the change.',
        },
      },
    },
  },
};
