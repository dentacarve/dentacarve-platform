/**
 * Notification template registry — code defaults (the earlier app push-templates.ts
 * pattern) + DB override per event × channel × locale (NotificationTemplate).
 * THE RULE (from the earlier app): every automated notification is declared here and sent
 * through NotificationsService, so it is editable/toggleable in the config
 * centre. Variables are {name}; unknown placeholders are left visible.
 * No PHI: variables are case references, statuses, org names, amounts only
 * (FR-153) — never patient references.
 * Languages: built-in ar / fr / ru text lives in templates.i18n.ts (same
 * placeholders); DB overrides exist per locale; English is the fallback.
 */
import { matchAppLocale } from '@dd/shared';
import { TEMPLATE_TRANSLATIONS } from './templates.i18n';

/** WHATSAPP (Phase 4): sent as an approved Meta template mapped in the whatsapp.events setting. */
export type NotificationChannel = 'IN_APP' | 'PUSH' | 'EMAIL' | 'WHATSAPP';

/** Account/legal notices that still go by e-mail when the user turned e-mail notifications off. */
export const MANDATORY_EMAIL_EVENTS = new Set([
  'ACCOUNT_DELETION_SCHEDULED',
  'ACCOUNT_DELETION_CANCELLED',
  'ACCOUNT_DELETION_BLOCKED',
  'DATA_EXPORT_READY',
  'ORG_INVITE',
]);

export interface TemplateDef {
  eventCode: string;
  description: string;
  variables: string[];
  title: string;
  body: string;
  /** Email subject defaults to title. */
  channels: NotificationChannel[];
}

export const NOTIFICATION_TEMPLATES: TemplateDef[] = [
  // ── Phase 3: data rights + admin alerts ──
  {
    eventCode: 'ACCOUNT_DELETION_SCHEDULED',
    description: 'User asked to delete their account (grace period running)',
    variables: ['scheduledFor'],
    title: 'Account deletion scheduled',
    body: 'Your {productName} account will be deleted on {scheduledFor}. Sign in and cancel before then if this was a mistake.',
    channels: ['IN_APP', 'EMAIL'],
  },
  {
    eventCode: 'ACCOUNT_DELETION_CANCELLED',
    description: 'User cancelled their account deletion',
    variables: [],
    title: 'Account deletion cancelled',
    body: 'Your {productName} account will not be deleted.',
    channels: ['IN_APP', 'EMAIL'],
  },
  {
    eventCode: 'ACCOUNT_DELETION_BLOCKED',
    description:
      'Scheduled deletion could not run (e.g. last owner of an organisation with active cases)',
    variables: ['reason'],
    title: 'We could not delete your account yet',
    body: '{reason} Transfer ownership or finish the open cases, then request deletion again.',
    channels: ['IN_APP', 'EMAIL'],
  },
  {
    eventCode: 'DATA_EXPORT_READY',
    description: 'Personal data export is ready to download',
    variables: ['expiresAt'],
    title: 'Your data export is ready',
    body: 'Download it from Account → Privacy before {expiresAt}.',
    channels: ['IN_APP', 'PUSH', 'EMAIL'],
  },
  // Phase 4: reports-infra
  {
    eventCode: 'REPORT_READY',
    description: 'Staff: a background report run finished (download from Admin → Reports)',
    variables: ['reportTitle', 'period', 'expiresAt'],
    title: 'Your {reportTitle} report is ready',
    body: '{reportTitle} for {period} is ready. Download it from Admin → Reports before {expiresAt}.',
    channels: ['IN_APP', 'EMAIL'],
  },
  {
    eventCode: 'ADMIN_ALERT',
    description: 'Staff: a monitoring alert rule fired (in-app / push)',
    variables: ['ruleName', 'message'],
    title: 'Alert: {ruleName}',
    body: '{message}',
    channels: ['IN_APP', 'PUSH'],
  },
  {
    eventCode: 'ADMIN_ALERT_EMAIL',
    description: 'Staff: a monitoring alert rule fired (e-mail)',
    variables: ['ruleName', 'message'],
    title: '[{productName} alert] {ruleName}',
    body: '{message}\n\nOpen the admin monitoring dashboard for details.',
    channels: ['EMAIL'],
  },
  {
    eventCode: 'CASE_SUBMITTED',
    description: 'Customer submitted a case',
    variables: ['caseRef', 'caseType'],
    title: 'Case {caseRef} received',
    body: 'We have your {caseType} case. We will check the files and get started.',
    channels: ['IN_APP', 'PUSH'],
  },
  {
    eventCode: 'CASE_ON_HOLD',
    description: 'Case put on hold — customer action needed',
    variables: ['caseRef', 'reason'],
    title: 'Case {caseRef} needs your attention',
    body: 'We paused this case: {reason}. Open the case to fix it.',
    channels: ['IN_APP', 'PUSH', 'EMAIL'],
  },
  {
    eventCode: 'CASE_IN_DESIGN',
    description: 'A designer started the case',
    variables: ['caseRef'],
    title: 'Design started',
    body: 'Case {caseRef} is now being designed.',
    channels: ['IN_APP'],
  },
  // ── Review loop (Draft N → changes → Draft N+1 → … → approved → paid) ──
  {
    eventCode: 'PREVIEW_READY',
    description: 'Doctor: the first draft (Draft 1) is ready to review',
    variables: ['caseRef', 'version'],
    title: 'Draft {version} ready to review',
    body: 'Case {caseRef}: Draft {version} of your design is ready. View it in 3D or download the HTML, then approve or ask for changes.',
    channels: ['IN_APP', 'PUSH', 'EMAIL'],
  },
  {
    eventCode: 'REVISED_DRAFT_READY',
    description: 'Doctor: a revised draft (Draft 2, 3…) is ready after a change request',
    variables: ['caseRef', 'version', 'previous'],
    title: 'Revised Draft {version} ready',
    body: 'Case {caseRef}: the designer made your changes to Draft {previous}. Draft {version} is ready to review.',
    channels: ['IN_APP', 'PUSH', 'EMAIL'],
  },
  {
    eventCode: 'REVISION_REQUESTED',
    description: 'Doctor: confirmation that the change request reached the designer',
    variables: ['caseRef', 'version'],
    title: 'Change request sent',
    body: 'Your changes to Draft {version} of case {caseRef} are with the designer.',
    channels: ['IN_APP'],
  },
  {
    eventCode: 'DESIGNER_CHANGES_REQUESTED',
    description: 'Designer: the doctor asked for changes on a draft',
    variables: ['caseRef', 'version', 'next', 'categories', 'attachments'],
    title: 'Changes requested on {caseRef} Draft {version}',
    body: 'The doctor asked for changes to Draft {version}: {categories}{attachments}. Open the case for the comment, then send Draft {next}.',
    channels: ['IN_APP', 'PUSH', 'EMAIL'],
  },
  {
    eventCode: 'DESIGNER_DRAFT_APPROVED',
    description: 'Designer: the doctor approved a draft',
    variables: ['caseRef', 'version'],
    title: '{caseRef} Draft {version} approved',
    body: 'The doctor approved Draft {version} of case {caseRef}. Final files release after payment.',
    channels: ['IN_APP', 'PUSH'],
  },
  {
    eventCode: 'DESIGNER_FILES_RELEASED',
    description:
      'Designer: the final files were released to the doctor (paid, or covered by plan credits)',
    variables: ['caseRef', 'version'],
    title: '{caseRef}: files released',
    body: 'The final files of Draft {version} for case {caseRef} are now with the doctor.',
    channels: ['IN_APP', 'PUSH'],
  },
  {
    eventCode: 'PAYMENT_DUE',
    description: 'Design approved; payment unlocks the files',
    variables: ['caseRef', 'amount'],
    title: 'Approved — payment due',
    body: 'Case {caseRef} is approved. Pay {amount} to download the final files.',
    channels: ['IN_APP', 'PUSH', 'EMAIL'],
  },
  {
    eventCode: 'PAYMENT_RECEIVED',
    description: 'Payment confirmed',
    variables: ['caseRef', 'amount'],
    title: 'Payment received',
    body: 'Thanks — {amount} received for case {caseRef}.',
    channels: ['IN_APP', 'EMAIL'],
  },
  {
    eventCode: 'COVERED_BY_CREDITS',
    description: 'Approval fully covered by plan credits (sent instead of PAYMENT_RECEIVED)',
    variables: ['caseRef', 'credits'],
    title: 'Covered by plan credits',
    body: 'Case {caseRef} is covered by your plan ({credits} credits used). Nothing to pay.',
    channels: ['IN_APP', 'EMAIL'],
  },
  {
    eventCode: 'FILES_RELEASED',
    description: 'Final files can be downloaded',
    variables: ['caseRef'],
    title: 'Files ready to download',
    body: 'The final files for case {caseRef} are ready to download.',
    channels: ['IN_APP', 'PUSH', 'EMAIL'],
  },
  {
    eventCode: 'CASE_CANCELLED',
    description: 'Case cancelled',
    variables: ['caseRef'],
    title: 'Case {caseRef} cancelled',
    body: 'Case {caseRef} was cancelled.',
    channels: ['IN_APP'],
  },
  {
    eventCode: 'ORG_MEMBER_ADDED',
    description: 'You were added to an organisation',
    variables: ['orgName', 'roleName'],
    title: 'You joined {orgName}',
    body: 'You were added to {orgName} as {roleName}.',
    channels: ['IN_APP', 'PUSH'],
  },
  {
    eventCode: 'ORG_INVITE',
    description: 'Invitation email to someone without an account',
    variables: ['orgName', 'roleName', 'productName'],
    title: "You're invited to {orgName} on {productName}",
    body: 'You have been invited to join {orgName} as {roleName}. Sign in to {productName} with this email address to accept.',
    channels: ['EMAIL'],
  },
  // ── Staff (designers / QC / ops / finance) — Phase 2 ──
  {
    eventCode: 'CASE_ASSIGNED',
    description: 'Designer: a case was assigned to you',
    variables: ['caseRef', 'caseType', 'dueAt'],
    title: 'New case {caseRef}',
    body: '{caseType} assigned to you. Due {dueAt}.',
    channels: ['IN_APP', 'PUSH'],
  },
  {
    eventCode: 'QC_FAILED',
    description: 'Designer: QC sent your design back for rework',
    variables: ['caseRef', 'reasons'],
    title: 'Rework needed on {caseRef}',
    body: 'QC failed the design: {reasons}. Open the case for the reviewer notes.',
    channels: ['IN_APP', 'PUSH'],
  },
  {
    eventCode: 'SLA_AT_RISK',
    description: 'Staff: a case is close to its due time',
    variables: ['caseRef', 'dueAt'],
    title: '{caseRef} is due soon',
    body: 'Case {caseRef} is due {dueAt}.',
    channels: ['IN_APP', 'PUSH'],
  },
  {
    eventCode: 'SLA_BREACHED',
    description: 'Staff: a case missed its due time',
    variables: ['caseRef', 'dueAt'],
    title: '{caseRef} is overdue',
    body: 'Case {caseRef} missed its due time ({dueAt}).',
    channels: ['IN_APP', 'PUSH', 'EMAIL'],
  },
  {
    eventCode: 'BANK_TRANSFER_SUBMITTED',
    description: 'Finance: a customer submitted a bank transfer reference',
    variables: ['orgName', 'amount', 'reference'],
    title: 'Bank transfer to verify',
    body: '{orgName} reports paying {amount} (ref {reference}).',
    channels: ['IN_APP', 'EMAIL'],
  },
  {
    eventCode: 'PAYMENT_REJECTED',
    description: 'Customer: a bank transfer could not be verified',
    variables: ['amount', 'reason'],
    title: 'We could not verify your payment',
    body: 'Your transfer of {amount} could not be verified: {reason}. Please check the reference and try again.',
    channels: ['IN_APP', 'PUSH', 'EMAIL'],
  },
  {
    eventCode: 'SUBSCRIPTION_ACTIVATED',
    description: 'Customer: plan active and credits added',
    variables: ['planName', 'credits'],
    title: '{planName} is active',
    body: '{credits} design credits were added to your account.',
    channels: ['IN_APP', 'EMAIL'],
  },
  {
    eventCode: 'SUBSCRIPTION_CANCELLED',
    description: 'Customer: plan cancelled',
    variables: ['planName', 'endsAt'],
    title: '{planName} cancelled',
    body: 'Your plan ends on {endsAt}. Unused credits follow the plan rules.',
    channels: ['IN_APP', 'EMAIL'],
  },
  {
    eventCode: 'INVOICE_ISSUED',
    description: 'Customer: an invoice was issued',
    variables: ['number', 'amount'],
    title: 'Invoice {number}',
    body: 'Invoice {number} for {amount} is ready to download.',
    channels: ['IN_APP', 'EMAIL'],
  },
  // ── Case chat (designer ↔ doctor) ──
  {
    eventCode: 'CHAT_MESSAGE',
    description: 'New case chat message for the other party (no message text: it may be masked)',
    variables: ['caseRef', 'from'],
    title: 'New message on {caseRef}',
    body: '{from} sent you a message about case {caseRef}.',
    channels: ['IN_APP', 'PUSH'],
  },
  {
    eventCode: 'CHAT_BREACH',
    description: 'Admin alert: a chat message shared contact details or offered off-platform work',
    variables: ['caseRef', 'who', 'reasons'],
    title: 'RED chat flag on {caseRef}',
    body: '{who} tried to share contact details or move the case off the platform ({reasons}). The message was hidden.',
    channels: ['IN_APP', 'PUSH', 'EMAIL'],
  },
  {
    eventCode: 'CHAT_REPORT',
    description: 'Admin alert: somebody reported a chat message',
    variables: ['caseRef', 'who', 'reason'],
    title: 'Chat message reported on {caseRef}',
    body: '{who} reported a message: {reason}. Please review the chat.',
    channels: ['IN_APP', 'PUSH', 'EMAIL'],
  },
];

/**
 * Case status -> customer event. PREVIEW_READY is not here: the review-loop
 * hook (cases/review-loop.service.ts) sends PREVIEW_READY / REVISED_DRAFT_READY /
 * REVISION_REQUESTED with the draft number, plus the designer-side events.
 */
export const STATUS_EVENTS: Record<string, string> = {
  SUBMITTED: 'CASE_SUBMITTED',
  ON_HOLD: 'CASE_ON_HOLD',
  IN_DESIGN: 'CASE_IN_DESIGN',
  AWAITING_PAYMENT: 'PAYMENT_DUE',
  PAID: 'PAYMENT_RECEIVED',
  FILES_RELEASED: 'FILES_RELEASED',
  CANCELLED: 'CASE_CANCELLED',
};

export function templateDef(eventCode: string): TemplateDef | undefined {
  return NOTIFICATION_TEMPLATES.find((t) => t.eventCode === eventCode);
}

/**
 * Built-in text of an event in a language (templates.i18n.ts), English when
 * that language has no version. Placeholders are the same in every language.
 */
export function localizedDefault(
  def: TemplateDef,
  locale: string | null | undefined,
): { title: string; body: string } {
  const l = matchAppLocale(locale);
  const tr = l && l !== 'en' ? TEMPLATE_TRANSLATIONS[l]?.[def.eventCode] : undefined;
  return tr ?? { title: def.title, body: def.body };
}

export function substitute(text: string, vars: Record<string, string>): string {
  const out = text.replace(/\{([a-zA-Z0-9_]+)\}/g, (m, name: string) =>
    name in vars ? vars[name]! : m,
  );
  return out.replace(/[ \t]{2,}/g, ' ').trim();
}
