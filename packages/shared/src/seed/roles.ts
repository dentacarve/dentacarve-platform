/** Default roles (BRD §5). Roles are DB rows; these seed the defaults (FR-174). */
import { ALL_PERMISSION_CODES } from './modules';

export interface RoleSeed {
  code: string;
  name: string;
  scope: 'PLATFORM' | 'ORGANIZATION';
  description: string;
  /** '*' = every permission (super admin). */
  permissions: string[] | '*';
  /** Monetary limits in USD cents (C-22), e.g. refunds above need a second approver. */
  limits?: Record<string, number>;
}

const CUSTOMER_BASE = [
  'org.view',
  'case.view',
  'case.create',
  'case.update',
  'case.submit',
  'file.upload',
  'price.view',
  'plan.view',
];

export const ROLE_SEEDS: RoleSeed[] = [
  // Organisation roles
  {
    code: 'ORG_OWNER',
    name: 'Owner',
    scope: 'ORGANIZATION',
    description: 'Creates and runs the organisation; billing, members, approvals.',
    permissions: [
      ...CUSTOMER_BASE,
      'org.manage',
      'org.members.manage',
      'case.cancel',
      'case.approve',
      'case.request_changes',
      'case.remake',
      'case.patient_reference.view',
      'file.download.output',
      'payment.pay',
      'payment.view',
      'plan.subscribe',
    ],
  },
  {
    code: 'ORG_ADMIN',
    name: 'Admin',
    scope: 'ORGANIZATION',
    description: 'Manages members and orders.',
    permissions: [
      ...CUSTOMER_BASE,
      'org.manage',
      'org.members.manage',
      'case.cancel',
      'case.request_changes',
      'case.remake',
      'case.patient_reference.view',
      'file.download.output',
      'payment.view',
    ],
  },
  {
    code: 'DENTIST',
    name: 'Dentist / approver',
    scope: 'ORGANIZATION',
    description: 'Prescriber: writes Rx, reviews and approves designs.',
    permissions: [
      ...CUSTOMER_BASE,
      'case.cancel',
      'case.approve',
      'case.request_changes',
      'case.remake',
      'case.patient_reference.view',
      'file.download.output',
      'payment.pay',
    ],
  },
  {
    code: 'ORG_MEMBER',
    name: 'Member',
    scope: 'ORGANIZATION',
    description: 'Places orders and uploads files; cannot approve or pay.',
    permissions: [...CUSTOMER_BASE, 'case.patient_reference.view'],
  },
  {
    code: 'ORG_BILLING',
    name: 'Billing',
    scope: 'ORGANIZATION',
    description: 'Pays and views invoices.',
    permissions: [
      'org.view',
      'case.view',
      'price.view',
      'plan.view',
      'payment.pay',
      'payment.view',
      'plan.subscribe',
    ],
  },
  // Platform roles (members of the internal organisation)
  {
    code: 'SUPER_ADMIN',
    name: 'Super admin',
    scope: 'PLATFORM',
    description: 'Founder-level; every permission, step-up for sensitive actions.',
    permissions: '*',
  },
  {
    code: 'ADMIN',
    name: 'Admin',
    scope: 'PLATFORM',
    description: 'Day-to-day configuration, users and roles.',
    permissions: ALL_PERMISSION_CODES.filter(
      (p) =>
        ![
          'config.security.edit',
          'module.toggle',
          'payment.settings',
          'file.release.override',
          'role.edit',
        ].includes(p),
    ),
    limits: { refundMinor: 10_000 },
  },
  {
    code: 'OPERATIONS',
    name: 'Operations / support',
    scope: 'PLATFORM',
    description: 'Intake, holds, on-behalf orders, assignment.',
    permissions: [
      'org.view.all',
      'org.create.on_behalf',
      'case.view.all',
      'case.create',
      'case.update',
      'case.submit',
      'case.cancel',
      'case.intake',
      'case.assign',
      'case.requote',
      'case.cancel.any',
      'case.note.internal',
      'chat.moderate',
      'designer.manage',
      'case.patient_reference.view',
      'file.upload',
      'file.download.input',
      'price.view',
      'intake.scanner_cloud',
      'user.view',
      'monitoring.view',
      'monitoring.manage',
      'report.view',
    ],
  },
  {
    code: 'FINANCE',
    name: 'Finance',
    scope: 'PLATFORM',
    description: 'Payments, bank transfers, refunds, invoices.',
    permissions: [
      'org.view.all',
      'case.view.all',
      'price.view',
      'payment.view',
      'payment.verify',
      'refund.issue',
      'plan.view',
      'credit.adjust',
      'report.view',
      'report.finance',
      'expenses.manage',
    ],
    limits: { refundMinor: 10_000 },
  },
  {
    code: 'DESIGNER',
    name: 'Designer',
    scope: 'PLATFORM',
    description: 'Assigned cases only; de-identified data; no prices.',
    permissions: ['case.design', 'case.note.internal', 'file.upload', 'file.download.input'],
  },
  {
    code: 'FREELANCER',
    name: 'Freelance designer',
    scope: 'PLATFORM',
    description: 'As designer, further restricted by freelancer controls.',
    permissions: ['case.design', 'case.note.internal', 'file.upload', 'file.download.input'],
  },
  {
    code: 'QC_REVIEWER',
    name: 'QC reviewer',
    scope: 'PLATFORM',
    description: 'Reviews designs in the QC queue; de-identified data.',
    permissions: ['case.qc', 'case.note.internal', 'file.download.input'],
  },
];
