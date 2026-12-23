/**
 * Typed settings registry — "code default + DB override" (FR-160). Every
 * setting has a key, a zod schema, a default and the scopes it may be
 * overridden at. Overrides live in the Setting table; resolution follows
 * SCOPE_PRECEDENCE (user > org > plan > role > country > global).
 */
import { z } from 'zod';
import { DEFAULT_INTAKE_LIMITS, IntakeLimitsSchema } from './customer/intake';
import { OtpChannelTypeSchema, SCOPE_PRECEDENCE, type ScopeType } from './enums';

export interface SettingDefinition<T extends z.ZodTypeAny = z.ZodTypeAny> {
  key: string;
  description: string;
  schema: T;
  default: z.infer<T>;
  scopes: readonly ScopeType[];
  /** Only super admins may change (C-38/C-39/C-37 etc). */
  sensitive?: boolean;
}

function def<T extends z.ZodTypeAny>(d: SettingDefinition<T>): SettingDefinition<T> {
  return d;
}

export const OtpChannelsSettingSchema = z.object({
  channels: z.array(OtpChannelTypeSchema).min(1),
  smsProvider: z.enum(['MSG91']).optional(),
  emailProvider: z.enum(['RESEND']).optional(),
});

export const SETTINGS = {
  'otp.channels': def({
    key: 'otp.channels',
    description:
      'OTP channels offered per country (C-38). India: SMS (MSG91) + email; elsewhere email only.',
    schema: OtpChannelsSettingSchema,
    default: { channels: ['EMAIL'], emailProvider: 'RESEND' },
    scopes: ['GLOBAL', 'COUNTRY'],
    sensitive: true,
  }),
  'otp.limits': def({
    key: 'otp.limits',
    description: 'OTP send/verify limits (C-39). Ported from the earlier app lib/otp.ts.',
    schema: z.object({
      sendsPerWindow: z.number().int().min(1),
      /** Codes for everyone behind one internet connection (a clinic, or a whole expo hall). */
      sendsPerNetwork: z.number().int().min(1).default(60),
      windowMinutes: z.number().int().min(1),
      maxFailedAttempts: z.number().int().min(1),
      lockMinutes: z.number().int().min(1),
      codeLength: z.number().int().min(4).max(8),
      expiryMinutes: z.number().int().min(1),
      resendAfterSeconds: z.number().int().min(0),
    }),
    default: {
      sendsPerWindow: 5,
      sendsPerNetwork: 60,
      windowMinutes: 15,
      maxFailedAttempts: 5,
      lockMinutes: 30,
      codeLength: 6,
      expiryMinutes: 10,
      resendAfterSeconds: 30,
    },
    scopes: ['GLOBAL'],
    sensitive: true,
  }),
  'otp.reviewer': def({
    key: 'otp.reviewer',
    description:
      'App-store reviewer login (the earlier app APPSTORE_TEST_PHONE pattern): one sample account, by email and/or phone, that accepts a fixed code and never triggers an SMS/email. Only those exact values. Point it at the sample clinic only, never at a staff account.',
    schema: z.object({
      enabled: z.boolean(),
      /** E.164 phone or email, normalised before comparison. */
      identifier: z.string(),
      /** Second way in to the same account (usually the phone). Works in every country: nothing is sent. */
      phone: z.string().default(''),
      code: z.string().regex(/^\d{4,8}$/),
    }),
    default: { enabled: false, identifier: '', phone: '', code: '000000' },
    scopes: ['GLOBAL'],
    sensitive: true,
  }),
  'session.rules': def({
    key: 'session.rules',
    description: 'Session lifetime, idle timeout, step-up window (C-40).',
    schema: z.object({
      accessTokenMinutes: z.number().int().min(1),
      customerRefreshDays: z.number().int().min(1),
      staffRefreshHours: z.number().int().min(1),
      staffIdleHours: z.number().int().min(1),
      stepUpMinutes: z.number().int().min(1),
    }),
    default: {
      accessTokenMinutes: 15,
      customerRefreshDays: 30,
      staffRefreshHours: 12,
      staffIdleHours: 8,
      stepUpMinutes: 5,
    },
    scopes: ['GLOBAL', 'ROLE'],
    sensitive: true,
  }),
  'identifier.unverifiedExpiryHours': def({
    key: 'identifier.unverifiedExpiryHours',
    description: 'Unverified identifiers expire after this many hours (FR-005).',
    schema: z.number().int().min(1),
    default: 24,
    scopes: ['GLOBAL'],
  }),
  'files.rules': def({
    key: 'files.rules',
    description: 'File size limits and signed-URL expiry (C-35).',
    schema: z.object({
      maxFileBytes: z.number().int(),
      maxCaseBytes: z.number().int(),
      // Capped: a leaked signed URL must die quickly (security review 2026-12).
      signedUrlMinutes: z.number().int().min(1).max(60),
    }),
    default: { maxFileBytes: 1024 ** 3, maxCaseBytes: 3 * 1024 ** 3, signedUrlMinutes: 15 },
    scopes: ['GLOBAL'],
  }),
  'files.intake': def({
    key: 'files.intake',
    description:
      'New-case upload limits shown to doctors and enforced by the server: scan files (size, count, types), other attachments (photos / X-rays / PDFs) and voice notes. A size above files.rules.maxFileBytes is capped at that global limit.',
    schema: IntakeLimitsSchema,
    default: DEFAULT_INTAKE_LIMITS,
    scopes: ['GLOBAL'],
  }),
  'files.allowedExtensions': def({
    key: 'files.allowedExtensions',
    description:
      'Allowed upload extensions (FR-037). Inputs: scans/attachments; outputs: designer bundle. Case-type slots can narrow this further.',
    schema: z.object({
      input: z.array(z.string().regex(/^[a-z0-9]{1,8}$/)),
      output: z.array(z.string().regex(/^[a-z0-9]{1,8}$/)),
    }),
    default: {
      input: ['stl', 'ply', 'obj', 'zip', 'dcm', 'jpg', 'jpeg', 'png', 'pdf'],
      // xml: exocad .constructionInfo (uploaded as <name>.constructionInfo.xml by the workbench).
      output: ['stl', 'ply', 'obj', '3mf', 'zip', 'pdf', 'xml'],
    },
    scopes: ['GLOBAL'],
  }),
  'files.namingPattern': def({
    key: 'files.namingPattern',
    description: 'Delivered file naming pattern (C-36).',
    schema: z.string(),
    default: '{caseRef}_{teeth}_{type}_{method}_v{version}',
    scopes: ['GLOBAL', 'ORGANIZATION'],
  }),
  'sla.rules': def({
    key: 'sla.rules',
    description: 'SLA clock rules (C-09).',
    schema: z.object({
      atRiskRemainingBps: z.number().int(),
      revisionBpsOfTier: z.number().int(),
      revisionMinMinutes: z.number().int(),
    }),
    default: { atRiskRemainingBps: 2500, revisionBpsOfTier: 5000, revisionMinMinutes: 60 },
    scopes: ['GLOBAL'],
  }),
  'sla.missedRemedy': def({
    key: 'sla.missedRemedy',
    description: 'Missed-SLA remedy (C-10).',
    schema: z.object({
      type: z.enum(['ACHIEVED_TIER_PRICE', 'SERVICE_CREDIT', 'NONE']),
      creditBps: z.number().int().optional(),
    }),
    default: { type: 'ACHIEVED_TIER_PRICE' },
    scopes: ['GLOBAL', 'PLAN'],
  }),
  'currencies.enabled': def({
    key: 'currencies.enabled',
    description: 'Enabled billing currencies (C-14).',
    schema: z.array(z.string().regex(/^[A-Z]{3}$/)),
    default: ['USD', 'INR'],
    scopes: ['GLOBAL', 'COUNTRY'],
  }),
  'payments.methods': def({
    key: 'payments.methods',
    description: 'Enabled payment methods (C-19).',
    schema: z.array(z.enum(['RAZORPAY', 'BANK_TRANSFER', 'CREDITS', 'STRIPE', 'POSTPAID'])),
    default: ['RAZORPAY', 'STRIPE', 'BANK_TRANSFER', 'CREDITS'],
    scopes: ['GLOBAL', 'COUNTRY', 'PLAN', 'ORGANIZATION'],
  }),
  'payments.reminders': def({
    key: 'payments.reminders',
    description: 'Unpaid approved case reminder schedule in hours (C-21).',
    schema: z.array(z.number().int().positive()),
    default: [24, 72, 168],
    scopes: ['GLOBAL', 'ORGANIZATION'],
  }),
  'qc.mode': def({
    key: 'qc.mode',
    description: 'QC rules (C-25).',
    schema: z.object({ mode: z.enum(['ALL', 'SAMPLED']), sampleBps: z.number().int().optional() }),
    default: { mode: 'ALL' },
    scopes: ['GLOBAL', 'ORGANIZATION'],
  }),
  reviewLinks: def({
    key: 'reviewLinks',
    description: 'Shareable review links (C-33).',
    schema: z.object({ enabled: z.boolean(), expiryHours: z.number().int() }),
    default: { enabled: true, expiryHours: 72 },
    scopes: ['GLOBAL', 'ORGANIZATION'],
  }),
  'remake.policy': def({
    key: 'remake.policy',
    description: 'Remake window and policy (C-30).',
    schema: z.object({ windowDays: z.number().int(), freeWhenDesignCaused: z.boolean() }),
    default: { windowDays: 30, freeWhenDesignCaused: true },
    scopes: ['GLOBAL', 'PLAN'],
  }),
  'monitoring.errorFlush': def({
    key: 'monitoring.errorFlush',
    description: 'In-house monitoring batching (protects Neon compute).',
    schema: z.object({ maxBatch: z.number().int(), intervalSeconds: z.number().int() }),
    default: { maxBatch: 25, intervalSeconds: 30 },
    scopes: ['GLOBAL'],
  }),
  'notifications.channels': def({
    key: 'notifications.channels',
    description: 'Channels used for case/account events (FR-151). IN_APP is always written.',
    schema: z.object({
      push: z.boolean(),
      email: z.boolean(),
      /** Phase 4: WhatsApp template messages (users must also opt in; events in whatsapp.events). */
      whatsapp: z.boolean().default(false),
    }),
    default: { push: true, email: true, whatsapp: false },
    scopes: ['GLOBAL', 'COUNTRY', 'ORGANIZATION'],
  }),
  'designers.assignment': def({
    key: 'designers.assignment',
    description:
      'How cases reach designers: MANUAL (ops assign / designers claim), ROUND_ROBIN or SKILL_CAPACITY auto-assign.',
    schema: z.object({
      strategy: z.enum(['MANUAL', 'ROUND_ROBIN', 'SKILL_CAPACITY']),
      /** Designers may claim unassigned cases from the queue. */
      allowSelfClaim: z.boolean(),
      /** Only designers inside their shift window are auto-assigned. */
      respectShifts: z.boolean(),
    }),
    // Founder: cases are auto-assigned by skill + current load (switch to MANUAL in the config centre).
    default: { strategy: 'SKILL_CAPACITY', allowSelfClaim: true, respectShifts: false },
    scopes: ['GLOBAL'],
  }),
  'designers.earnings': def({
    key: 'designers.earnings',
    description: 'Designer earnings: when a case earns, and the default rate per credit.',
    schema: z.object({
      earnOn: z.enum(['APPROVED', 'QC_PASSED']),
      defaultPerCreditMinor: z.number().int().nonnegative(),
      currency: z.string().regex(/^[A-Z]{3}$/),
    }),
    default: { earnOn: 'APPROVED', defaultPerCreditMinor: 25_000, currency: 'INR' },
    scopes: ['GLOBAL'],
  }),
  'subscriptions.proration': def({
    key: 'subscriptions.proration',
    description:
      'Plan changes: upgrades now (prorated credits + price) or at renewal; downgrades at renewal or now.',
    schema: z.object({
      upgrade: z.enum(['IMMEDIATE_PRORATED', 'IMMEDIATE_FULL', 'NEXT_PERIOD']),
      downgrade: z.enum(['NEXT_PERIOD', 'IMMEDIATE']),
      /** Cancel: keep access until period end, or stop now. */
      cancel: z.enum(['PERIOD_END', 'IMMEDIATE']),
    }),
    default: { upgrade: 'IMMEDIATE_PRORATED', downgrade: 'NEXT_PERIOD', cancel: 'PERIOD_END' },
    scopes: ['GLOBAL', 'PLAN'],
  }),
  'credits.policy': def({
    key: 'credits.policy',
    description:
      'Credit consumption: credits are debited when the design is approved; partial cover charges the rest per case.',
    schema: z.object({
      allowPartial: z.boolean(),
      /** Credits granted per period expire after this many days (null = at the end of the rollover window). */
      grantExpiryDays: z.number().int().positive().nullable(),
      refundOnCancel: z.boolean(),
    }),
    default: { allowPartial: true, grantExpiryDays: null, refundOnCancel: true },
    scopes: ['GLOBAL', 'PLAN', 'ORGANIZATION'],
  }),
  'credits.allowFractional': def({
    key: 'credits.allowFractional',
    description:
      'Allow fractional credit grants from plan-change proration (e.g. 30.54). Off: prorated grants are floored to whole credits.',
    schema: z.boolean(),
    default: false,
    scopes: ['GLOBAL', 'PLAN', 'ORGANIZATION'],
  }),
  'payments.bankAccounts': def({
    key: 'payments.bankAccounts',
    description: 'Bank account shown for direct transfers, per currency (C-20).',
    schema: z.record(
      z.string().regex(/^[A-Z]{3}$/),
      z.object({
        accountName: z.string(),
        accountNumber: z.string(),
        bankName: z.string(),
        ifsc: z.string().optional(),
        swift: z.string().optional(),
        iban: z.string().optional(),
        upiId: z.string().optional(),
        notes: z.string().optional(),
      }),
    ),
    default: {
      INR: {
        accountName: 'DentaCarve (sample)',
        accountNumber: '000000000000',
        bankName: 'Sample Bank',
        ifsc: 'SMPL0000001',
        notes: 'SAMPLE DETAILS — founder to replace before launch.',
      },
      USD: {
        accountName: 'DentaCarve (sample)',
        accountNumber: '000000000000',
        bankName: 'Sample Bank',
        swift: 'SMPLINBB',
        notes: 'SAMPLE DETAILS — founder to replace before launch.',
      },
    },
    scopes: ['GLOBAL'],
    sensitive: true,
  }),
  'invoices.seller': def({
    key: 'invoices.seller',
    description:
      'Seller entity on invoices (GST/LUT). Numbering is sequential per entity per Indian financial year.',
    schema: z.object({
      entityCode: z.string().min(1),
      legalName: z.string(),
      address: z.string(),
      gstin: z.string().optional(),
      pan: z.string().optional(),
      /** GST state code of the seller, e.g. 29 (Karnataka). */
      stateCode: z.string().optional(),
      /** Export of services under LUT (zero-rated): text printed on export invoices. */
      lutText: z.string().optional(),
      /** Invoice number prefix; final number = <prefix>/<FY>/<seq>. */
      prefix: z.string().max(12),
      /** GST rate on domestic sales, bps (1800 = 18%). */
      gstRateBps: z.number().int().nonnegative(),
      /** SAC code for design services. */
      sac: z.string().optional(),
    }),
    default: {
      entityCode: 'DC-IN',
      legalName: 'DentaCarve',
      address: 'Sample address, Bengaluru, Karnataka, India',
      gstin: '29AAAAA0000A1Z5',
      stateCode: '29',
      lutText:
        'Supply meant for export under LUT without payment of integrated tax (sample LUT ARN — founder to replace).',
      prefix: 'DC',
      gstRateBps: 1800,
      sac: '998391',
    },
    scopes: ['GLOBAL'],
    sensitive: true,
  }),
  'ota.channels': def({
    key: 'ota.channels',
    description: 'Mobile OTA channels the update server answers for.',
    schema: z.array(z.string().min(1)),
    default: ['production', 'preview', 'development'],
    scopes: ['GLOBAL'],
  }),
  'privacy.deletionGraceDays': def({
    key: 'privacy.deletionGraceDays',
    description:
      'Days between an account deletion request and anonymisation (the user can cancel meanwhile).',
    schema: z.number().int().min(0).max(90),
    default: 30,
    scopes: ['GLOBAL', 'COUNTRY'],
    sensitive: true,
  }),
  'privacy.exports': def({
    key: 'privacy.exports',
    description:
      'Personal data export: download link lifetime, days the ZIP is kept, requests per user per day.',
    schema: z.object({
      linkMinutes: z.number().int().min(1).max(60),
      keepDays: z.number().int().min(1).max(30),
      maxPerDay: z.number().int().min(1).max(20),
    }),
    default: { linkMinutes: 15, keepDays: 7, maxPerDay: 3 },
    scopes: ['GLOBAL'],
  }),
  // ── Phase 4: reports-infra ──
  'reports.config': def({
    key: 'reports.config',
    description:
      'Reports: ranges up to syncMaxDays render instantly, longer ones run in the background job queue; how long generated files and download links live; per-admin daily run cap.',
    schema: z.object({
      syncMaxDays: z.number().int().min(7).max(1100),
      keepDays: z.number().int().min(1).max(30),
      linkMinutes: z.number().int().min(1).max(60),
      maxRunsPerDay: z.number().int().min(1).max(500),
      /** Row cap for on-screen tables (breach lists etc.); background CSV runs are uncapped. */
      maxRowsOnScreen: z.number().int().min(50).max(5000),
    }),
    default: {
      syncMaxDays: 92,
      keepDays: 14,
      linkMinutes: 15,
      maxRunsPerDay: 50,
      maxRowsOnScreen: 500,
    },
    scopes: ['GLOBAL'],
  }),
  'privacy.policyVersions': def({
    key: 'privacy.policyVersions',
    description:
      'Current Terms / Privacy Policy versions users must accept (recorded as consent at sign-up).',
    schema: z.object({ terms: z.string().min(1).max(32), privacy: z.string().min(1).max(32) }),
    default: { terms: '2026-12-01', privacy: '2026-12-01' },
    scopes: ['GLOBAL', 'COUNTRY'],
    sensitive: true,
  }),
  'retention.caseFilesDays': def({
    key: 'retention.caseFilesDays',
    description:
      'Original input files (scans, DICOM, photos) are deleted this many days after the case completes/cancels (BRD 9.4).',
    schema: z.number().int().min(1).max(3650),
    default: 90,
    scopes: ['GLOBAL'],
    sensitive: true,
  }),
  'retention.workingCopiesDays': def({
    key: 'retention.workingCopiesDays',
    description: 'De-identified working copies are deleted this many days after completion.',
    schema: z.number().int().min(1).max(3650),
    default: 30,
    scopes: ['GLOBAL'],
    sensitive: true,
  }),
  'retention.previewsDays': def({
    key: 'retention.previewsDays',
    description: 'Protected preview meshes are deleted this many days after completion.',
    schema: z.number().int().min(1).max(3650),
    default: 90,
    scopes: ['GLOBAL'],
    sensitive: true,
  }),
  'retention.outputsDays': def({
    key: 'retention.outputsDays',
    description:
      'Released output files are deleted this many days after completion (remakes/disputes window).',
    schema: z.number().int().min(1).max(3650),
    default: 365,
    scopes: ['GLOBAL'],
    sensitive: true,
  }),
  'retention.monitoringDays': def({
    key: 'retention.monitoringDays',
    description: 'Error events, job-run log and alert events older than this are pruned.',
    schema: z.number().int().min(7).max(365),
    default: 60,
    scopes: ['GLOBAL'],
  }),
  'retention.analyticsDays': def({
    key: 'retention.analyticsDays',
    description:
      'Event layer: raw analytics events and visit sessions older than this are deleted by the hourly cron. Sign-up attribution is kept until the account is deleted.',
    schema: z.number().int().min(30).max(1100),
    default: 395,
    scopes: ['GLOBAL'],
  }),
  'retention.otpHours': def({
    key: 'retention.otpHours',
    description: 'OTP challenges and expired rate-limit rows older than this are deleted.',
    schema: z.number().int().min(1).max(720),
    default: 24,
    scopes: ['GLOBAL'],
  }),
  // ── Phase 4: payments-messaging ──
  'payments.routing': def({
    key: 'payments.routing',
    description:
      'Which online provider takes a payment: first rule matching the currency / org country wins, else the default. Locally, TEST stands in for a provider without keys.',
    schema: z.object({
      rules: z.array(
        z.object({
          currency: z
            .string()
            .regex(/^[A-Z]{3}$/)
            .optional(),
          country: z
            .string()
            .regex(/^[A-Z]{2}$/)
            .optional(),
          provider: z.enum(['RAZORPAY', 'STRIPE', 'BANK_TRANSFER']),
        }),
      ),
      defaultProvider: z.enum(['RAZORPAY', 'STRIPE', 'BANK_TRANSFER']),
      /** Use bank transfer when the routed provider is not configured / cannot charge the currency (production). */
      fallbackToBankTransfer: z.boolean(),
    }),
    default: {
      rules: [{ currency: 'INR', provider: 'RAZORPAY' }],
      defaultProvider: 'STRIPE',
      fallbackToBankTransfer: true,
    },
    scopes: ['GLOBAL', 'COUNTRY', 'ORGANIZATION'],
    sensitive: true,
  }),
  'credits.topUpPacks': def({
    key: 'credits.topUpPacks',
    description:
      'Credit packs customers can buy on top of (or without) a plan; paid through the routed provider.',
    schema: z.object({
      enabled: z.boolean(),
      /** Bought credits expire after this many days (null = never). */
      expiryDays: z.number().int().positive().nullable(),
      packs: z.array(
        z.object({
          code: z.string().regex(/^[A-Z0-9_]{2,32}$/),
          name: z.string(),
          creditsCenti: z.number().int().positive(),
          prices: z.record(z.string().regex(/^[A-Z]{3}$/), z.number().int().positive()),
          active: z.boolean(),
        }),
      ),
    }),
    default: {
      enabled: true,
      expiryDays: 365,
      packs: [
        {
          code: 'PACK_5',
          name: '5 credits',
          creditsCenti: 500,
          prices: { INR: 1_250_000, USD: 15_000 },
          active: true,
        },
        {
          code: 'PACK_20',
          name: '20 credits',
          creditsCenti: 2000,
          prices: { INR: 4_500_000, USD: 54_000 },
          active: true,
        },
      ],
    },
    scopes: ['GLOBAL', 'COUNTRY', 'ORGANIZATION'],
  }),
  'whatsapp.events': def({
    key: 'whatsapp.events',
    description:
      'WhatsApp outbound: notification event -> approved Meta template name + language. Template body parameters are the event variables in order. enabled=false switches the event off. byLocale picks the Meta language (and optionally another template name) per user language (ar / fr / ru); if that send fails we retry with the English template.',
    schema: z.record(
      z.string(),
      z.object({
        enabled: z.boolean(),
        templateName: z.string().regex(/^[a-z0-9_]{1,512}$/),
        /** Meta language code of the default (English) version, e.g. "en" or "en_US". */
        language: z.string().min(2).max(10),
        /** User locale -> Meta language code (+ template name when it differs per language). */
        byLocale: z
          .record(
            z.string(),
            z.object({
              language: z.string().min(2).max(10),
              templateName: z
                .string()
                .regex(/^[a-z0-9_]{1,512}$/)
                .optional(),
            }),
          )
          .optional(),
      }),
    ),
    default: {
      CASE_SUBMITTED: {
        enabled: true,
        templateName: 'case_received',
        language: 'en',
        byLocale: { ar: { language: 'ar' }, fr: { language: 'fr' }, ru: { language: 'ru' } },
      },
      CASE_ON_HOLD: {
        enabled: true,
        templateName: 'case_on_hold',
        language: 'en',
        byLocale: { ar: { language: 'ar' }, fr: { language: 'fr' }, ru: { language: 'ru' } },
      },
      PREVIEW_READY: {
        enabled: true,
        templateName: 'design_preview_ready',
        language: 'en',
        byLocale: { ar: { language: 'ar' }, fr: { language: 'fr' }, ru: { language: 'ru' } },
      },
      PAYMENT_DUE: {
        enabled: true,
        templateName: 'payment_due',
        language: 'en',
        byLocale: { ar: { language: 'ar' }, fr: { language: 'fr' }, ru: { language: 'ru' } },
      },
      PAYMENT_RECEIVED: {
        enabled: true,
        templateName: 'payment_received',
        language: 'en',
        byLocale: { ar: { language: 'ar' }, fr: { language: 'fr' }, ru: { language: 'ru' } },
      },
      FILES_RELEASED: {
        enabled: true,
        templateName: 'files_ready',
        language: 'en',
        byLocale: { ar: { language: 'ar' }, fr: { language: 'fr' }, ru: { language: 'ru' } },
      },
    },
    scopes: ['GLOBAL', 'COUNTRY'],
  }),
  'whatsapp.intake': def({
    key: 'whatsapp.intake',
    description:
      'WhatsApp inbound intake: a known dentist sends a scan + text -> DRAFT case. Defaults when the text names no case type / tier; rate limits; links in replies.',
    schema: z.object({
      enabled: z.boolean(),
      defaultCaseTypeCode: z.string(),
      defaultTierCode: z.string(),
      /** Further files / text from the same sender within this window join the same draft. */
      mergeWindowMinutes: z.number().int().min(1).max(1440),
      /** Inbound messages per sender per hour before we stop processing (and reply once). */
      maxMessagesPerHour: z.number().int().min(1).max(1000),
      /** At most one sign-up reply per unknown number per this many hours. */
      unknownReplyEveryHours: z.number().int().min(1).max(720),
      /** Web base for deep links in replies, e.g. https://app.dentacarve.com (blank = PUBLIC_WEB_URL env). */
      webBaseUrl: z.string().optional(),
      /** Sign-up link sent to unknown numbers (blank = <web>/login). */
      signupUrl: z.string().optional(),
      /**
       * Dentist in several clinics, none pinned: we ask "which clinic?" and hold
       * their files this long for the numbered answer (then they expire).
       */
      clinicChoiceMinutes: z.number().int().min(1).max(1440).default(30),
      /** The clinic they pick stays their WhatsApp default this long (0 = ask every time). */
      rememberClinicHours: z.number().int().min(0).max(720).default(24),
    }),
    default: {
      enabled: true,
      defaultCaseTypeCode: 'CROWN',
      defaultTierCode: 'STANDARD',
      mergeWindowMinutes: 30,
      maxMessagesPerHour: 30,
      unknownReplyEveryHours: 24,
      clinicChoiceMinutes: 30,
      rememberClinicHours: 24,
    },
    scopes: ['GLOBAL', 'COUNTRY'],
  }),
  // ── Phase 4: integrations-ai ──
  'scans.quality': def({
    key: 'scans.quality',
    description:
      'Automatic scan pre-check after upload: score thresholds (0–100) for WARN and BLOCK, and whether a BLOCK verdict stops the customer submitting (otherwise it only warns).',
    schema: z.object({
      analyzeOnUpload: z.boolean(),
      warnBelowScore: z.number().int().min(0).max(100),
      blockBelowScore: z.number().int().min(0).max(100),
      blockSubmit: z.boolean(),
      /** Treat an "error"-severity issue (e.g. big hole) as BLOCK regardless of score. */
      blockOnErrorIssues: z.boolean(),
    }),
    default: {
      analyzeOnUpload: true,
      warnBelowScore: 75,
      blockBelowScore: 40,
      blockSubmit: false,
      blockOnErrorIssues: false,
    },
    scopes: ['GLOBAL', 'ORGANIZATION'],
  }),
  'ai.draft': def({
    key: 'ai.draft',
    description:
      'AI first draft / prep package per case type (true = run the AiDraftProvider when the case is submitted). The provider itself is chosen by the AI_DRAFT_PROVIDER env var.',
    schema: z.object({
      enabled: z.boolean(),
      autoOnSubmit: z.boolean(),
      caseTypes: z.record(z.string(), z.boolean()),
    }),
    default: {
      enabled: true,
      autoOnSubmit: true,
      caseTypes: {
        CROWN: true,
        BRIDGE_UNIT: true,
        INLAY_ONLAY: true,
        VENEER: true,
        IMPLANT_CROWN: true,
        CUSTOM_ABUTMENT: false,
        SURGICAL_GUIDE: false,
        NIGHT_GUARD: true,
        DENTURE_ARCH: false,
        ALIGNER_CASE: false,
        SMILE_DESIGN: false,
      },
    },
    scopes: ['GLOBAL'],
  }),
  'ai.routing': def({
    key: 'ai.routing',
    description:
      'Designer-minute estimate used for routing/assignment: base minutes per case type + per extra unit, plus penalties from the scan pre-check.',
    schema: z.object({
      baseMinutes: z.record(z.string(), z.number().int().min(1)),
      defaultBaseMinutes: z.number().int().min(1),
      perExtraUnitMinutes: z.number().int().min(0),
      perHoleMinutes: z.number().int().min(0),
      lowScoreMinutes: z.number().int().min(0),
      bothJawsMinutes: z.number().int().min(0),
    }),
    default: {
      baseMinutes: {
        CROWN: 25,
        BRIDGE_UNIT: 20,
        INLAY_ONLAY: 25,
        VENEER: 25,
        IMPLANT_CROWN: 35,
        CUSTOM_ABUTMENT: 40,
        SURGICAL_GUIDE: 60,
        NIGHT_GUARD: 30,
        DENTURE_ARCH: 90,
        ALIGNER_CASE: 120,
        SMILE_DESIGN: 60,
      },
      defaultBaseMinutes: 30,
      perExtraUnitMinutes: 12,
      perHoleMinutes: 5,
      lowScoreMinutes: 15,
      bothJawsMinutes: 10,
    },
    scopes: ['GLOBAL'],
  }),
  'integrations.scanners': def({
    key: 'integrations.scanners',
    description:
      'Scanner-cloud connectors customers may connect, hourly polling, and how imports become cases (DRAFT case with the default type/tier, or inbox only).',
    schema: z.object({
      connectors: z.record(z.string(), z.boolean()),
      pollEnabled: z.boolean(),
      autoCreateDraft: z.boolean(),
      defaultCaseTypeCode: z.string(),
      defaultTierCode: z.string(),
      /** Max items imported per connection per sync (protects the hourly cron budget). */
      maxPerSync: z.number().int().min(1).max(200),
    }),
    default: {
      connectors: {
        MOCK: true,
        SHARE_LINK: true,
        THREESHAPE: false,
        MEDIT: false,
        ITERO: false,
        DEXIS: false,
      },
      pollEnabled: true,
      autoCreateDraft: false,
      defaultCaseTypeCode: 'CROWN',
      defaultTierCode: 'STANDARD',
      maxPerSync: 25,
    },
    scopes: ['GLOBAL', 'ORGANIZATION'],
  }),
  // ── Case chat (designer ↔ doctor) ──
  'chat.moderation': def({
    key: 'chat.moderation',
    description:
      'Case chat moderation: extra blocked words/phrases, domains that may be linked, admin alerts on a BREACH, and the AI check (needs ANTHROPIC_API_KEY).',
    schema: z.object({
      extraKeywords: z.array(z.string().min(2).max(60)).max(200),
      allowedDomains: z.array(z.string().min(3).max(100)).max(50),
      notifyAdminsOnBreach: z.boolean(),
      aiCheck: z.boolean(),
      /** Strike count at which the designer is flagged for review (shown in red on the admin chat page). */
      strikeAlertAt: z.number().int().min(1).max(100),
    }),
    default: {
      extraKeywords: [],
      allowedDomains: ['dentacarve.com'],
      notifyAdminsOnBreach: true,
      aiCheck: true,
      strikeAlertAt: 3,
    },
    scopes: ['GLOBAL'],
  }),
  'chat.ai': def({
    key: 'chat.ai',
    description:
      'Case chat AI helpers (Claude): "Clarify" checklist for designers, one-line draft-change summary, translation. Switched off silently when ANTHROPIC_API_KEY is not set.',
    schema: z.object({
      clarify: z.boolean(),
      draftSummary: z.boolean(),
      translate: z.boolean(),
      model: z.string().min(3).max(80),
    }),
    default: { clarify: true, draftSummary: true, translate: true, model: 'claude-haiku-5-5' },
    scopes: ['GLOBAL', 'ORGANIZATION'],
  }),
  branding: def({
    key: 'branding',
    description: 'Product name and support contacts (C-49).',
    schema: z.object({ productName: z.string(), supportEmail: z.string().optional() }),
    default: { productName: 'DentaCarve', supportEmail: 'dentacarve@gmail.com' },
    scopes: ['GLOBAL'],
  }),
} as const;

export type SettingKey = keyof typeof SETTINGS;
export type SettingValue<K extends SettingKey> = z.infer<(typeof SETTINGS)[K]['schema']>;

export interface SettingOverride {
  key: string;
  scopeType: ScopeType;
  scopeId: string;
  value: unknown;
}

/** Resolve the effective value: most specific matching override wins, else the code default. */
export function resolveSetting<K extends SettingKey>(
  key: K,
  overrides: SettingOverride[],
  context: Partial<Record<Exclude<ScopeType, 'GLOBAL'>, string | undefined>>,
): SettingValue<K> {
  const defn = SETTINGS[key];
  for (const scope of SCOPE_PRECEDENCE) {
    if (!defn.scopes.includes(scope)) continue;
    const id = scope === 'GLOBAL' ? '*' : context[scope];
    if (id === undefined) continue;
    const hit = overrides.find((o) => o.key === key && o.scopeType === scope && o.scopeId === id);
    if (hit) {
      const parsed = defn.schema.safeParse(hit.value);
      if (parsed.success) return parsed.data as SettingValue<K>;
    }
  }
  return defn.default as SettingValue<K>;
}

export const GLOBAL_SCOPE_ID = '*';
