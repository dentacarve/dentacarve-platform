/**
 * AiDraftProvider seam (Phase 4). We have no trained crown model yet, so:
 *
 *  - NONE        — does nothing (AI off).
 *  - LOCAL_PREP  — default. Builds a "prep package" for the designer: every input
 *                  scan re-analysed by the worker, which also writes an oriented
 *                  (occlusal plane on XY, teeth +Z, anterior +Y), cleaned (no debris,
 *                  no degenerate faces, scaled to mm) STL copy. Holes are listed, not
 *                  filled. Saves the designer the import/orient/clean minutes.
 *  - DENTBIRD    — documented stub. Imagoworks Dentbird publishes an Open API
 *                  (OAuth2 + PKCE; design cases, file transfer for CROWN projects;
 *                  some endpoints only for contracted clients):
 *                  https://imagoworks.gitbook.io/dentbird-open-api
 *  - THREESHAPE_AUTOMATE — documented stub. 3Shape Automate is an order-based AI
 *                  design service fed from Dental System / exocad / scanners; no
 *                  public API — needs a 3Shape partnership.
 * Selected by env AI_DRAFT_PROVIDER; enabled per case type by the `ai.draft` setting.
 */
import type { AiProviderInfo } from '@dd/shared';

export interface DraftSourceFile {
  id: string;
  kind: string;
  slot: string | null;
  name: string;
  storageKey: string;
}

export interface DraftContext {
  caseId: string;
  caseRef: string;
  caseTypeCode: string;
  organizationId: string;
  teeth: number[];
  scans: DraftSourceFile[];
  jobId: string;
}

export interface DraftResult {
  status: 'READY' | 'SKIPPED' | 'FAILED' | 'RUNNING';
  /** Prep / design files the provider produced (already stored as CaseFile rows). */
  files: {
    fileId: string;
    sourceFileId: string;
    name: string;
    kind: string;
    slot: string | null;
  }[];
  notes: string[];
  externalRef?: string | null;
  error?: string | null;
}

export interface AiDraftProvider {
  readonly info: Omit<AiProviderInfo, 'active'>;
  isConfigured(): boolean;
  run(ctx: DraftContext): Promise<DraftResult>;
}

export class NoneProvider implements AiDraftProvider {
  readonly info = {
    code: 'NONE' as const,
    name: 'Off',
    availability: 'AVAILABLE' as const,
    description: 'No automatic first draft; designers start from the uploaded scans.',
    docsUrl: null,
  };
  isConfigured(): boolean {
    return true;
  }
  async run(): Promise<DraftResult> {
    return {
      status: 'SKIPPED',
      files: [],
      notes: ['AI first draft is switched off (AI_DRAFT_PROVIDER=none).'],
    };
  }
}

export class PartnerAiStub implements AiDraftProvider {
  constructor(
    readonly info: Omit<AiProviderInfo, 'active'>,
    private readonly configured: boolean,
    private readonly why: string,
  ) {}
  isConfigured(): boolean {
    return this.configured;
  }
  async run(): Promise<DraftResult> {
    return {
      status: 'FAILED',
      files: [],
      notes: [this.why],
      error: `${this.info.code}: partner access required — ${this.why}`,
    };
  }
}

export const DENTBIRD_INFO = {
  code: 'DENTBIRD' as const,
  name: 'Dentbird Crown (Imagoworks)',
  availability: 'PARTNER_REQUIRED' as const,
  description:
    'Cloud AI crown design with a public Open API (OAuth2 + PKCE, design-case transfer for CROWN projects). Needs a Dentbird client id/secret and a contract for the file endpoints.',
  docsUrl: 'https://imagoworks.gitbook.io/dentbird-open-api',
};

export const AUTOMATE_INFO = {
  code: 'THREESHAPE_AUTOMATE' as const,
  name: '3Shape Automate',
  availability: 'PARTNER_REQUIRED' as const,
  description:
    'AI design service (per-crown pricing) ordered from 3Shape Dental System / exocad / scanners. No public API; needs a 3Shape partnership.',
  docsUrl: 'https://www.3shape.com/en-us/services/automate',
};

export const LOCAL_INFO = {
  code: 'LOCAL_PREP' as const,
  name: 'Prep package (built in)',
  availability: 'AVAILABLE' as const,
  description:
    'Oriented, cleaned copy of every scan plus the pre-check report, ready in the designer workspace. Uses the Python worker; without it, the report only.',
  docsUrl: null,
};
