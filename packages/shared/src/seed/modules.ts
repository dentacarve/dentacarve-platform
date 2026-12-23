/**
 * Module registry defaults (BRD §8 C-01, FR-159). Each module declares its
 * permissions; switching a module off hides them and blocks its API routes.
 * `core` modules cannot be switched off.
 */
export interface ModuleSeed {
  code: string;
  name: string;
  enabled: boolean;
  core: boolean;
  phase: 'MVP' | 'P2' | 'P3';
  dependsOn: string[];
  permissions: { code: string; description: string }[];
}

export const MODULE_SEEDS: ModuleSeed[] = [
  {
    code: 'identity',
    name: 'Accounts & identity',
    enabled: true,
    core: true,
    phase: 'MVP',
    dependsOn: [],
    permissions: [
      { code: 'user.view', description: 'View users' },
      {
        code: 'user.manage',
        description: 'Manage users and identifiers (admin overrides need step-up)',
      },
      { code: 'role.edit', description: 'Edit roles and permission sets' },
    ],
  },
  {
    code: 'orgs',
    name: 'Organisations',
    enabled: true,
    core: true,
    phase: 'MVP',
    dependsOn: ['identity'],
    permissions: [
      { code: 'org.view', description: 'View organisation' },
      { code: 'org.manage', description: 'Edit organisation details and preferences' },
      { code: 'org.members.manage', description: 'Invite / remove members, assign roles' },
      { code: 'org.view.all', description: 'Staff: view all organisations' },
      { code: 'org.create.on_behalf', description: 'Staff: create organisations for customers' },
    ],
  },
  {
    code: 'cases',
    name: 'Cases & orders',
    enabled: true,
    core: true,
    phase: 'MVP',
    dependsOn: ['orgs'],
    permissions: [
      { code: 'case.view', description: 'View own organisation cases' },
      { code: 'case.view.all', description: 'Staff: view all cases' },
      { code: 'case.create', description: 'Create orders / cases' },
      { code: 'case.update', description: 'Edit draft cases, fix on-hold cases' },
      { code: 'case.submit', description: 'Submit cases' },
      { code: 'case.cancel', description: 'Cancel cases' },
      { code: 'case.approve', description: 'Approve a design (clinical acceptance)' },
      { code: 'case.request_changes', description: 'Request a revision' },
      { code: 'case.remake', description: 'Raise a remake request' },
      { code: 'case.intake', description: 'Staff: intake review, holds' },
      { code: 'case.assign', description: 'Staff: assign / reassign designers' },
      { code: 'case.design', description: 'Designer: work on assigned cases' },
      { code: 'case.qc', description: 'QC reviewer: pass / fail designs' },
      { code: 'case.requote', description: 'Staff: requote a case' },
      { code: 'case.cancel.any', description: 'Staff: cancel a case at any production stage' },
      { code: 'case.note.internal', description: 'Staff: write / read internal case notes' },
      { code: 'designer.manage', description: 'Staff: manage designer profiles, rate cards' },
      {
        code: 'case.patient_reference.view',
        description: 'See patient reference (customers, ops only)',
      },
      {
        code: 'chat.moderate',
        description: 'Staff: read every case chat (unmasked), review flagged messages',
      },
    ],
  },
  {
    code: 'files',
    name: 'Files & delivery',
    enabled: true,
    core: true,
    phase: 'MVP',
    dependsOn: ['cases'],
    permissions: [
      { code: 'file.upload', description: 'Upload case files' },
      { code: 'file.download.input', description: 'Download (de-identified) input files' },
      { code: 'file.download.output', description: 'Download released output files' },
      {
        code: 'file.release.override',
        description: 'Super admin: release files of an unpaid case (step-up, audited)',
      },
    ],
  },
  {
    code: 'pricing',
    name: 'Pricing & tiers',
    enabled: true,
    core: true,
    phase: 'MVP',
    dependsOn: [],
    permissions: [
      { code: 'price.view', description: 'See prices' },
      { code: 'price.edit', description: 'Edit price books, modifiers, tiers' },
      { code: 'price.override', description: 'Manual price override (step-up, audited)' },
    ],
  },
  {
    code: 'payments',
    name: 'Payments & invoices',
    enabled: true,
    core: false,
    phase: 'MVP',
    dependsOn: ['cases'],
    permissions: [
      { code: 'payment.pay', description: 'Pay for cases' },
      { code: 'payment.view', description: 'View payments and invoices' },
      { code: 'payment.verify', description: 'Finance: verify bank transfers' },
      { code: 'refund.issue', description: 'Finance: issue refunds (limits apply)' },
      { code: 'payment.settings', description: 'Super admin: payment provider settings' },
    ],
  },
  {
    code: 'subscriptions',
    name: 'Subscriptions & credits',
    enabled: true,
    core: false,
    phase: 'MVP',
    dependsOn: ['payments'],
    permissions: [
      { code: 'plan.view', description: 'View plans and usage' },
      { code: 'plan.subscribe', description: 'Subscribe / change plan' },
      { code: 'plan.edit', description: 'Admin: edit plans and unit weights' },
      { code: 'credit.adjust', description: 'Admin: manual credit adjustments' },
    ],
  },
  {
    code: 'notifications',
    name: 'Notifications',
    enabled: true,
    core: true,
    phase: 'MVP',
    dependsOn: [],
    permissions: [
      { code: 'notification.template.edit', description: 'Edit notification templates' },
      {
        code: 'notification.broadcast',
        description: 'Send push broadcasts, view campaigns and the device registry',
      },
      {
        code: 'social.manage',
        description: 'Connect social media accounts, publish posts and answer comments',
      },
    ],
  },
  {
    code: 'config_centre',
    name: 'Configuration centre',
    enabled: true,
    core: true,
    phase: 'MVP',
    dependsOn: [],
    permissions: [
      { code: 'config.view', description: 'View configuration' },
      { code: 'config.edit', description: 'Edit settings, flags, catalogue, workflow' },
      {
        code: 'config.security.edit',
        description: 'Super admin: security, OTP channels, retention',
      },
      { code: 'module.toggle', description: 'Super admin: switch modules on/off' },
    ],
  },
  {
    code: 'monitoring',
    name: 'Monitoring',
    enabled: true,
    core: true,
    phase: 'MVP',
    dependsOn: [],
    permissions: [
      { code: 'monitoring.view', description: 'View errors, job runs, health' },
      { code: 'monitoring.manage', description: 'Retry failed / dead background jobs' },
    ],
  },
  {
    code: 'expenses',
    name: 'Expenses (founders ledger)',
    enabled: true,
    core: true,
    phase: 'MVP',
    dependsOn: [],
    permissions: [
      {
        code: 'expenses.manage',
        description: 'Record, edit, settle, import and export company expenses',
      },
    ],
  },
  {
    code: 'audit',
    name: 'Audit log',
    enabled: true,
    core: true,
    phase: 'MVP',
    dependsOn: [],
    permissions: [{ code: 'audit.view', description: 'View the audit log' }],
  },
  {
    code: 'remakes',
    name: 'Remakes',
    enabled: true,
    core: false,
    phase: 'MVP',
    dependsOn: ['cases'],
    permissions: [],
  },
  {
    code: 'scanner_cloud_intake',
    name: 'Scanner-cloud intake',
    enabled: true,
    core: false,
    phase: 'MVP',
    dependsOn: ['cases'],
    permissions: [
      { code: 'intake.scanner_cloud', description: 'Create cases from scanner-cloud inbox' },
    ],
  },
  {
    code: 'promotions',
    name: 'Promotions & coupons',
    enabled: true,
    core: false,
    phase: 'MVP',
    dependsOn: ['pricing'],
    permissions: [{ code: 'promotion.edit', description: 'Edit promotions' }],
  },
  {
    code: 'mobile_app',
    name: 'Mobile app',
    enabled: true,
    core: false,
    phase: 'MVP',
    dependsOn: [],
    permissions: [{ code: 'app.release.manage', description: 'OTA releases and version gates' }],
  },
  {
    code: 'credits_wallet',
    name: 'Prepaid credit wallet',
    enabled: false,
    core: false,
    phase: 'P2',
    dependsOn: ['subscriptions'],
    permissions: [],
  },
  {
    code: 'freelancers',
    name: 'Freelance designers',
    enabled: false,
    core: false,
    phase: 'P2',
    dependsOn: ['cases'],
    permissions: [{ code: 'freelancer.manage', description: 'Manage freelancers and payouts' }],
  },
  {
    code: 'ai_assist',
    name: 'AI assist',
    enabled: false,
    core: false,
    phase: 'P2',
    dependsOn: ['cases'],
    permissions: [],
  },
  {
    code: 'protected_html',
    name: 'Protected HTML preview download',
    enabled: false,
    core: false,
    phase: 'P2',
    dependsOn: ['files'],
    permissions: [],
  },
  {
    code: 'whatsapp',
    name: 'WhatsApp intake & notifications',
    enabled: false,
    core: false,
    phase: 'P2',
    dependsOn: ['notifications'],
    permissions: [],
  },
  {
    code: 'stripe',
    name: 'Stripe payments',
    enabled: false,
    core: false,
    phase: 'P3',
    dependsOn: ['payments'],
    permissions: [],
  },
  {
    code: 'postpaid_invoicing',
    name: 'Post-paid invoicing',
    enabled: false,
    core: false,
    phase: 'P2',
    dependsOn: ['payments'],
    permissions: [],
  },
  // ── Phase 4: reports-infra ──
  {
    code: 'reports',
    name: 'Reports & statements',
    enabled: true,
    core: false,
    phase: 'P2',
    dependsOn: ['cases'],
    permissions: [
      {
        code: 'report.view',
        description: 'Staff: operational reports (case volume, SLA, designer productivity)',
      },
      {
        code: 'report.finance',
        description:
          'Staff: financial reports (revenue, customers, credits, receivables) and exports',
      },
    ],
  },
  {
    code: 'public_api',
    name: 'Public API',
    enabled: false,
    core: false,
    phase: 'P3',
    dependsOn: [],
    permissions: [],
  },
];

export const ALL_PERMISSION_CODES: string[] = MODULE_SEEDS.flatMap((m) =>
  m.permissions.map((p) => p.code),
);
