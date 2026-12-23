/**
 * Phase 4 (integrations-ai): scanner-cloud connections and imports, scan pre-check
 * (analysis) results, AI first-draft / prep package. Shared by API, web and mobile.
 */
import { z } from 'zod';

// ── Scanner-cloud connectors ──────────────────────────────────────────────

export const SCANNER_CONNECTORS = [
  'MOCK',
  'SHARE_LINK',
  'THREESHAPE',
  'MEDIT',
  'ITERO',
  'DEXIS',
] as const;
export const ScannerConnectorCodeSchema = z.enum(SCANNER_CONNECTORS);
export type ScannerConnectorCode = z.infer<typeof ScannerConnectorCodeSchema>;

/** How the customer links an account. */
export const ConnectorAuthSchema = z.enum(['OAUTH2', 'API_KEY', 'NONE']);
/** AVAILABLE = works now; PARTNER_REQUIRED = code is ready but needs vendor partner credentials. */
export const ConnectorAvailabilitySchema = z.enum(['AVAILABLE', 'PARTNER_REQUIRED', 'DEV_ONLY']);

export const ConnectorInfoSchema = z.object({
  code: ScannerConnectorCodeSchema,
  name: z.string(),
  vendor: z.string(),
  auth: ConnectorAuthSchema,
  availability: ConnectorAvailabilitySchema,
  /** Admin switch (integrations.scanners setting). */
  enabled: z.boolean(),
  /** Env credentials present (OAuth client etc.). */
  configured: z.boolean(),
  supportsWebhooks: z.boolean(),
  supportsPushBack: z.boolean(),
  description: z.string(),
  docsUrl: z.string().nullable(),
});
export type ConnectorInfo = z.infer<typeof ConnectorInfoSchema>;

export const ScannerConnectionStatusSchema = z.enum([
  'ACTIVE',
  'NEEDS_REAUTH',
  'ERROR',
  'DISCONNECTED',
]);

export const ScannerConnectionDtoSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  connector: ScannerConnectorCodeSchema,
  connectorName: z.string(),
  status: ScannerConnectionStatusSchema,
  displayName: z.string().nullable(),
  externalAccountId: z.string(),
  lastSyncAt: z.string().datetime().nullable(),
  lastSyncStatus: z.string().nullable(),
  lastError: z.string().nullable(),
  /** Email-in / webhook address, shown once on connect for SHARE_LINK connections. */
  inboundAddress: z.string().nullable().optional(),
  importsCount: z.number().int(),
  createdAt: z.string().datetime(),
});
export type ScannerConnectionDto = z.infer<typeof ScannerConnectionDtoSchema>;

export const ConnectScannerRequestSchema = z.object({
  connector: ScannerConnectorCodeSchema,
  /** API-key connectors. */
  apiKey: z.string().min(1).max(512).optional(),
  /** MOCK: label for the fake account. */
  accountLabel: z.string().max(80).optional(),
  /** OAuth2: where the provider sends the user back (web or app deep link). */
  redirectUri: z.string().url().optional(),
});
export type ConnectScannerRequest = z.infer<typeof ConnectScannerRequestSchema>;

export const ConnectScannerResponseSchema = z.object({
  /** Connected immediately (MOCK, API key, share link). */
  connection: ScannerConnectionDtoSchema.nullable(),
  /** OAuth2: open this URL; the provider redirects to /v1/integrations/oauth/callback. */
  authorizeUrl: z.string().url().nullable(),
});
export type ConnectScannerResponse = z.infer<typeof ConnectScannerResponseSchema>;

export const ScannerImportStatusSchema = z.enum([
  'NEW',
  'IMPORTING',
  'IMPORTED',
  'ATTACHED',
  'FAILED',
  'IGNORED',
]);

export const ScannerImportFileSchema = z.object({
  externalFileId: z.string(),
  name: z.string(),
  kind: z.string(),
  sizeBytes: z.number().int().nonnegative().nullable(),
  fileId: z.string().nullable().optional(),
});

export const ScannerImportDtoSchema = z.object({
  id: z.string(),
  connectionId: z.string(),
  connector: ScannerConnectorCodeSchema,
  externalId: z.string(),
  title: z.string().nullable(),
  /** Only for the customer organisation. */
  patientRef: z.string().nullable().optional(),
  scannedAt: z.string().datetime().nullable(),
  status: ScannerImportStatusSchema,
  caseId: z.string().nullable(),
  caseReference: z.string().nullable(),
  files: z.array(ScannerImportFileSchema),
  teeth: z.array(z.number().int()),
  suggestedCaseTypeCode: z.string().nullable(),
  error: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type ScannerImportDto = z.infer<typeof ScannerImportDtoSchema>;

export const ImportToCaseRequestSchema = z.object({
  /** Attach to an existing DRAFT / ON_HOLD case instead of creating one. */
  caseId: z.string().optional(),
  caseTypeCode: z.string().optional(),
  tierCode: z.string().optional(),
  teeth: z.array(z.number().int().min(11).max(48)).max(32).optional(),
});
export type ImportToCaseRequest = z.infer<typeof ImportToCaseRequestSchema>;

export const ShareLinkImportRequestSchema = z.object({
  /** Direct download link to an STL/PLY/OBJ/ZIP (Dexis/Carestream, Medit web viewer, Dropbox…). */
  url: z.string().url().max(2048),
  title: z.string().max(120).optional(),
  caseId: z.string().optional(),
});
export type ShareLinkImportRequest = z.infer<typeof ShareLinkImportRequestSchema>;

export const SyncResultSchema = z.object({
  status: z.enum(['SUCCEEDED', 'PARTIAL', 'FAILED', 'SKIPPED']),
  found: z.number().int(),
  imported: z.number().int(),
  deduped: z.number().int(),
  error: z.string().nullable(),
});
export type SyncResult = z.infer<typeof SyncResultSchema>;

export const IntegrationSyncLogDtoSchema = z.object({
  id: z.string(),
  connectionId: z.string().nullable(),
  organizationId: z.string().nullable(),
  organizationName: z.string().nullable(),
  connector: z.string(),
  trigger: z.string(),
  status: z.string(),
  found: z.number().int(),
  imported: z.number().int(),
  deduped: z.number().int(),
  error: z.string().nullable(),
  durationMs: z.number().int().nullable(),
  startedAt: z.string().datetime(),
});
export type IntegrationSyncLogDto = z.infer<typeof IntegrationSyncLogDtoSchema>;

export const AdminScannerConnectionDtoSchema = ScannerConnectionDtoSchema.extend({
  organizationName: z.string(),
});
export type AdminScannerConnectionDto = z.infer<typeof AdminScannerConnectionDtoSchema>;

export const AdminIntegrationsOverviewSchema = z.object({
  connectors: z.array(ConnectorInfoSchema),
  settings: z.object({
    pollEnabled: z.boolean(),
    autoCreateDraft: z.boolean(),
    defaultCaseTypeCode: z.string(),
    defaultTierCode: z.string(),
    maxPerSync: z.number().int(),
  }),
  connections: z.array(AdminScannerConnectionDtoSchema),
  totals: z.object({
    connections: z.number().int(),
    importsLast7d: z.number().int(),
    failedSyncsLast24h: z.number().int(),
  }),
});
export type AdminIntegrationsOverview = z.infer<typeof AdminIntegrationsOverviewSchema>;

/** Admin PATCH /v1/admin/integrations: toggle one connector and/or global sync options. */
export const UpdateConnectorRequestSchema = z.object({
  connector: ScannerConnectorCodeSchema.optional(),
  enabled: z.boolean().optional(),
  pollEnabled: z.boolean().optional(),
  autoCreateDraft: z.boolean().optional(),
  /** Case type / tier for drafts made from imports. */
  defaultCaseTypeCode: z.string().min(1).max(40).optional(),
  defaultTierCode: z.string().min(1).max(40).optional(),
  /** Max items imported per connection per sync. */
  maxPerSync: z.number().int().min(1).max(200).optional(),
});
export type UpdateConnectorRequest = z.infer<typeof UpdateConnectorRequestSchema>;

// ── Scan analysis (pre-check) ─────────────────────────────────────────────

export const ScanIssueSchema = z.object({
  code: z.string(),
  severity: z.enum(['info', 'warn', 'error']),
  message: z.string(),
  penalty: z.number().optional(),
  data: z.record(z.unknown()).optional(),
});
export type ScanIssue = z.infer<typeof ScanIssueSchema>;

export const ScanVerdictSchema = z.enum(['OK', 'WARN', 'BLOCK']);
export type ScanVerdict = z.infer<typeof ScanVerdictSchema>;

export const ScanAnalysisDtoSchema = z.object({
  id: z.string(),
  fileId: z.string(),
  fileName: z.string(),
  slot: z.string().nullable(),
  kind: z.string(),
  status: z.enum(['PENDING', 'RUNNING', 'DONE', 'FAILED', 'SKIPPED']),
  engine: z.string().nullable(),
  score: z.number().int().nullable(),
  verdict: ScanVerdictSchema.nullable(),
  jaw: z.enum(['UPPER', 'LOWER', 'BOTH', 'UNKNOWN']).nullable(),
  toothRegions: z.number().int().nullable(),
  summary: z.string().nullable(),
  issues: z.array(ScanIssueSchema),
  /** Designer/staff only: the full worker report (mesh metrics, units, orientation). */
  report: z.record(z.unknown()).nullable().optional(),
  suggestedCaseTypeCode: z.string().nullable(),
  estimatedDesignerMinutes: z.number().int().nullable(),
  error: z.string().nullable(),
  updatedAt: z.string().datetime(),
});
export type ScanAnalysisDto = z.infer<typeof ScanAnalysisDtoSchema>;

export const CaseScanQualitySchema = z.object({
  caseId: z.string(),
  /** Worst verdict across analysed files (null while nothing finished). */
  verdict: ScanVerdictSchema.nullable(),
  pending: z.boolean(),
  /** True when the admin set blockSubmit and a file is BLOCK: submit will be refused. */
  submitBlocked: z.boolean(),
  thresholds: z.object({
    warnBelowScore: z.number().int(),
    blockBelowScore: z.number().int(),
    blockSubmit: z.boolean(),
  }),
  files: z.array(ScanAnalysisDtoSchema),
  suggestedCaseTypeCode: z.string().nullable(),
  estimatedDesignerMinutes: z.number().int().nullable(),
});
export type CaseScanQuality = z.infer<typeof CaseScanQualitySchema>;

// ── AI first draft / prep package ─────────────────────────────────────────

export const AI_DRAFT_PROVIDERS = [
  'NONE',
  'LOCAL_PREP',
  'DENTBIRD',
  'THREESHAPE_AUTOMATE',
] as const;
export const AiDraftProviderCodeSchema = z.enum(AI_DRAFT_PROVIDERS);

export const AiDraftDtoSchema = z.object({
  id: z.string(),
  caseId: z.string(),
  provider: z.string(),
  status: z.enum(['PENDING', 'RUNNING', 'READY', 'FAILED', 'SKIPPED']),
  files: z.array(
    z.object({
      fileId: z.string(),
      sourceFileId: z.string(),
      name: z.string(),
      kind: z.string(),
      slot: z.string().nullable(),
    }),
  ),
  notes: z.array(z.string()),
  error: z.string().nullable(),
  updatedAt: z.string().datetime(),
  completedAt: z.string().datetime().nullable(),
});
export type AiDraftDto = z.infer<typeof AiDraftDtoSchema>;

/** Designer workspace "AI pre-check" panel. */
export const AiPrecheckSchema = z.object({
  caseId: z.string(),
  aiEnabledForCaseType: z.boolean(),
  provider: z.string(),
  quality: CaseScanQualitySchema,
  draft: AiDraftDtoSchema.nullable(),
});
export type AiPrecheck = z.infer<typeof AiPrecheckSchema>;

export const AiProviderInfoSchema = z.object({
  code: AiDraftProviderCodeSchema,
  name: z.string(),
  active: z.boolean(),
  availability: ConnectorAvailabilitySchema,
  description: z.string(),
  docsUrl: z.string().nullable(),
});
export type AiProviderInfo = z.infer<typeof AiProviderInfoSchema>;

export const AdminAiOverviewSchema = z.object({
  providers: z.array(AiProviderInfoSchema),
  draft: z.object({
    enabled: z.boolean(),
    autoOnSubmit: z.boolean(),
    caseTypes: z.record(z.string(), z.boolean()),
  }),
  quality: z.object({
    analyzeOnUpload: z.boolean(),
    warnBelowScore: z.number().int(),
    blockBelowScore: z.number().int(),
    blockSubmit: z.boolean(),
    blockOnErrorIssues: z.boolean(),
  }),
  caseTypes: z.array(z.object({ code: z.string(), name: z.string() })),
  stats: z.object({
    analysesLast7d: z.number().int(),
    averageScore: z.number().nullable(),
    blocked: z.number().int(),
    warned: z.number().int(),
    draftsReady: z.number().int(),
  }),
  workerConfigured: z.boolean(),
});
export type AdminAiOverview = z.infer<typeof AdminAiOverviewSchema>;

export const UpdateAiSettingsRequestSchema = z.object({
  draft: z
    .object({
      enabled: z.boolean(),
      autoOnSubmit: z.boolean(),
      caseTypes: z.record(z.string(), z.boolean()),
    })
    .optional(),
  quality: z
    .object({
      analyzeOnUpload: z.boolean(),
      warnBelowScore: z.number().int().min(0).max(100),
      blockBelowScore: z.number().int().min(0).max(100),
      blockSubmit: z.boolean(),
      blockOnErrorIssues: z.boolean(),
    })
    .refine((q) => q.blockBelowScore <= q.warnBelowScore, {
      message: 'Block threshold must be at or below the warn threshold',
      path: ['blockBelowScore'],
    })
    .optional(),
});
export type UpdateAiSettingsRequest = z.infer<typeof UpdateAiSettingsRequestSchema>;
