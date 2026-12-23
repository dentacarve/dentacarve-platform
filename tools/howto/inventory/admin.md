# Admin console workflows (website, /admin, English only, left-to-right)

Sidebar: Operations (Overview, Monitoring, Cases, Designers, Chats) · Finance (Payments, Invoices, Payment routing, Credit packs, Reports, Expenses, Analytics) · Configuration (Config centre, Case types, Turnaround tiers, Pricing, Workflow, Plans & credits, Notification templates, WhatsApp, Scanner integrations, AI & scan checks, App releases, Push notifications) · People (Customers, Users, Roles & permissions) · Governance (Audit log).
Almost every save opens a confirm dialog with "Reason (saved to the audit log)" (at least 5 characters) and a confirm button; every change goes to the audit log. Pages show only what your role allows ("Forbidden" otherwise).
Staff roles: SUPER_ADMIN (everything; module switches, roles, sensitive settings), ADMIN (all but modules/roles/sensitive settings; refunds over 100 need a second approver), OPERATIONS (cases, assignment, designers, chats, customers, scanner integrations, monitoring, reports), FINANCE (payments, refunds, invoices, credits, reports, expenses), QC_REVIEWER (QC area in /designer/qc, not admin).

1. overview — /admin: "Window" 7/14/30 days; cards Open cases, SLA at risk, Revenue, Bank transfers to verify ("Open queue"); charts Revenue per day, Cases by status, SLA health, Designer utilisation ("Manage"). Refreshes every 60 s.
2. monitoring — /admin/monitoring: API, Database, Errors · 24 h, Job queue; "Errors, grouped" (Source All/api/web/mobile/worker); "Background jobs" retry ("Retry this job" → "Retry"); "Latency by route".
3. cases-list — /admin/cases "All cases": Search (case ID), Status, Case type, Tier, SLA filters (remembered); "Open".
4. case-detail — /admin/cases/[id]: badges, unfinished payment banner, Rx, Teeth, Design versions, Files, Activity.
5. reassign — "Reassign" → "Reassign {ref}" (new designer notified, old one loses access) → "Designer" (shows load, off shift) → reason → "Reassign". Only real designers listed.
6. force-transition — "Force transition" → "Move to" (only statuses the workflow allows) → reason → "Force transition". Used e.g. to release a case from intake review.
7. designers — /admin/designers "Design team": Edit → Skills, Shift start/end, Max active cases, Cases per day, Rate per credit, Time zone, Freelancer, Active (receives cases) → "Save". New designers: give the Designer/Freelancer role in Users. Applies to new assignments.
8. chats — /admin/chats: filter Breach (red) / Warnings / Unreviewed / All; designer strikes badge; open thread: original text vs "Recipient saw", BREACH/WARN, AI verdict, "Mark reviewed", "Mark all reviewed". Strikes added automatically per breach; view only.
9. verify-bank-transfer — /admin/payments "Bank transfers to verify" → "Review": Expected, UTR, proof; "Amount received"; mismatch needs "Verify anyway (audited)"; "Verify" (captures payment, releases files, issues invoice) or "Reject" (reason shown to the customer).
10. refund — Payments "All payments" → "Refund" → Amount (up to the paid amount; credit note issued), optional "Also cancel the paid cases" → "Issue refund". Above role limit needs second approver.
11. invoices — /admin/invoices "Invoices & credit notes": Status filter, PDF download. Created automatically on capture.
12. payment-routing — /admin/payment-routing: "+ Add rule" (Currency, Country, Provider Razorpay/Stripe/Bank transfer; top rule wins), "Default provider", "Fall back to bank transfer", "Right now" preview, "Save routing".
13. credit-packs — /admin/credit-packs: "Customers can buy credit packs", expiry days, "+ Add pack" (Code, Label, Credits, Active, price per currency) → "Save packs".
14. reports — /admin/reports: Revenue, Case volume & mix, SLA performance, Designer productivity, Customers credits & receivables; From/To/Group by; "Run"; CSV/PDF; "Run in background" (emailed); "Recent runs".
15. analytics — /admin/analytics: period, platform; Visitors, Sessions, Sign-ups, Paid orders, Revenue; Conversion funnel, Daily trend, Acquisition, Top pages/CTAs/events; Events explorer ("Export CSV").
16. expenses — /admin/expenses: "Add expense" (Paid / Pending, Date, Category, Item, Vendor, Amount, Paid by, Payment mode, Due date, Receipt, Notes, Reimbursable); "Pending payments" → "Mark as paid"; "Who owes whom" (Partner / Paid / Share / Net, "To square up", "Mark all as reimbursed"); "Import CSV"/"Export CSV"; "Options" (payers & partner shares adding to 100%, categories, payment modes).
17. config-centre — /admin/config "Feature flags & settings": search, "Edit", Scope Global/Country/Plan/Organization/Role/User (most specific wins), typed form or JSON, "Save", "Reset to default", "All overrides". Sensitive settings super admin only.
18. modules — /admin/config "Module registry": switch modules on/off (super admin; dependencies shown, core locked).
19. workflow — /admin/workflow: version picker; "Edit as new draft"; graph (drag to add transitions); "Steps" switches: Human intake review (off), Quality control (on), Payment before release (locked on), Automatic assignment, Auto-close after download; "Validate", "Save draft", "Publish" (new cases use it; running cases keep theirs).
20. case-types — /admin/case-types: "+ New case type"/"Edit": tabs Basics (name, code, category, credit weight, designer skill, min/max units, allowed tiers, adjacent teeth), Required files, Rx form (fields + live preview), QC checklist, Translations (ar/fr/ru) → "Review & save".
21. tiers — /admin/tiers: name, code, Turnaround (hours), Calendar (24×7 / Business / Staffed), Daily capacity, When full (next slot / waitlist / hide), Price multiplier, time zone, translations → "Save tier". Applies to new cases.
22. pricing — /admin/pricing: "New draft" (price list, effective from, what is changing) → edit prices per case type × tier × currency (changes in amber) → "Save draft" → "Publish"; "Price preview" per organisation/case type/units/tier.
23. plans — /admin/plans: "+ New plan"/"Edit plan": name, code, duration, discount %, currency & price, credits included (0 = discount membership), overage, rollover, perks, translations, Private, Active → "Save plan" (new version; subscribers move at renewal).
24. adjust-credits — /admin/plans "Adjust credits": Customer, Credits (+/−), Expires, "Bonus credits" → "Apply".
25. templates — /admin/templates: Language (English/العربية/Français/Русский), pick event (email/push/in-app), "Send this notification" on/off, Subject, Body with variables, Preview, "Restore default text", "Save".
26. whatsapp — /admin/whatsapp: event → Meta template name, language, On → "Save templates"; Scan intake: "Accept scans on WhatsApp", default case type/turnaround, merge window, rate limits → "Save intake".
27. qc — in /designer/qc (see designer guide).
28. scanner-integrations — /admin/integrations: connectors switches (3Shape, Medit, iTero, Dexis), Sync options (Hourly polling, auto drafts, defaults), Connections ("Sync"), Sync log.
29. ai-scan-checks — /admin/ai: "AI drafts enabled", per case type; Scan quality check: "Check scans after upload", Warn below score, Too low below score, "Stop submit when quality is too low" → "Save thresholds".
30. app-releases — /admin/releases: channel/platform; OTA releases: publish at 20–100%, Pause, Roll back, Archive; Native version gate: latest build, minimum supported build (older blocked), store link, update message → "Save gate". Updates are published from CI.
31. push — /admin/push: Compose (Title, Message, Image, "When tapped, open", Audience Everyone/Customers/Designers/Staff/One organisation/One user, Refine by platform/version/language/activity, "Send now"/"Schedule", "Send test to me"), Campaigns (Cancel, Reuse), Devices ("Prune stale"), Analytics.
32. customers — /admin/orgs "Organisations": search, Suspend (signs members out, blocks new orders, running cases continue) / Reactivate.
33. users — /admin/users "All users": Staff only, search; Suspend/Reactivate (revokes sessions); click role badge → "Change role for {name}" → "Save role". This is how someone becomes a designer, QC reviewer or admin. No invite button.
34. roles — /admin/roles: pick role, tick permissions by module, "+ New role" (Name, Scope, Description), "Save role" (super admin).
35. audit-log — /admin/audit: Entity, Action, Actor, From/To; expand row for before/after, request id; "Load more".

Not built: admin designer-earnings/payout page (API only), freelancer agreements screen, strike reset, org member management/invites, refunds from the case page, editing SMS/OTP wording.
