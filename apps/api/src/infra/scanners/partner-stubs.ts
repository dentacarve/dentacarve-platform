/**
 * Vendor scanner clouds whose order/file APIs are published to partners only.
 * What is real here: the standard OAuth2 (authorization code + PKCE, or client
 * credentials) handshake, driven entirely by env (endpoints + client from the
 * vendor once the agreement is signed). What is NOT implemented: the order list
 * / file download / push-back calls — their paths and payloads are under NDA,
 * so these throw PartnerAccessRequiredError instead of guessing.
 *
 * Research (Dec 2026, see docs/INTEGRATIONS-AI.md):
 *  - 3Shape Communicate / Unite: "Web Service API" with OAuth 2.0 for integration
 *    partners; apply via the 3Shape partner form / pms@3shape.com.
 *  - Medit Link: "Open API" exists (integration validation programme with Medit);
 *    developer docs are partner-gated.
 *  - iTero (Align): Lab Connector API v2 / "Align Generic APIs" — polling
 *    "Get Orders for Lab", sandbox for partners, no self-serve; contact
 *    iTeroAPISupport@aligntech.com.
 *  - Dexis / Carestream (DEXIS IS, CS Connect): no public API; their share /
 *    download links work today through the SHARE_LINK connector.
 */
import { randomBytes } from 'node:crypto';
import type { ScannerConnectorCode } from '@dd/shared';
import type {
  ConnectedAccount,
  ConnectionContext,
  ConnectorStaticInfo,
  FetchedFile,
  ListResult,
  ScannerConnector,
} from './connector';
import { PartnerAccessRequiredError } from './connector';
import { buildAuthorizeUrl, exchangeCode, type OAuth2Config } from './oauth2';

export interface PartnerEnv {
  clientId?: string;
  clientSecret?: string;
  authUrl?: string;
  tokenUrl?: string;
  apiUrl?: string;
}

export class PartnerStubConnector implements ScannerConnector {
  constructor(
    readonly info: ConnectorStaticInfo,
    private readonly env: PartnerEnv,
    private readonly scopes: string[],
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private get code(): ScannerConnectorCode {
    return this.info.code;
  }

  isConfigured(): boolean {
    return Boolean(this.env.clientId && this.env.tokenUrl && this.env.apiUrl);
  }

  private oauth(): OAuth2Config {
    if (!this.env.clientId || !this.env.tokenUrl)
      throw new PartnerAccessRequiredError(this.code, 'OAuth client not configured (env)');
    return {
      clientId: this.env.clientId,
      clientSecret: this.env.clientSecret,
      authUrl: this.env.authUrl,
      tokenUrl: this.env.tokenUrl,
      scopes: this.scopes,
    };
  }

  authorizeUrl(state: string, redirectUri: string, codeChallenge: string): string {
    if (this.info.auth !== 'OAUTH2' || !this.env.authUrl)
      throw new PartnerAccessRequiredError(this.code, 'authorize endpoint not configured');
    return buildAuthorizeUrl(this.oauth(), state, redirectUri, codeChallenge);
  }

  async exchangeCode(
    code: string,
    redirectUri: string,
    verifier: string,
  ): Promise<ConnectedAccount> {
    const credentials = await exchangeCode(
      this.oauth(),
      code,
      redirectUri,
      verifier,
      this.fetchImpl,
    );
    // The account/profile endpoint is partner-documented; until mapped, key the
    // connection by a random id (one connection per OAuth grant).
    return {
      externalAccountId: `${this.code.toLowerCase()}-${randomBytes(6).toString('hex')}`,
      displayName: `${this.info.vendor} account`,
      credentials,
      scopes: this.scopes,
    };
  }

  async listIncoming(_ctx: ConnectionContext): Promise<ListResult> {
    throw new PartnerAccessRequiredError(
      this.code,
      'order listing API is available to partners only',
    );
  }

  async fetchFile(): Promise<FetchedFile> {
    throw new PartnerAccessRequiredError(
      this.code,
      'file download API is available to partners only',
    );
  }

  async pushDesign(): Promise<void> {
    throw new PartnerAccessRequiredError(
      this.code,
      'design upload API is available to partners only',
    );
  }
}

export const PARTNER_INFO: Record<'THREESHAPE' | 'MEDIT' | 'ITERO', ConnectorStaticInfo> = {
  THREESHAPE: {
    code: 'THREESHAPE',
    name: '3Shape Communicate / Unite',
    vendor: '3Shape',
    auth: 'OAUTH2',
    availability: 'PARTNER_REQUIRED',
    supportsWebhooks: false,
    supportsPushBack: true,
    description:
      'Receive TRIOS cases sent to your DentaCarve lab connection. Needs a 3Shape integration-partner agreement (OAuth 2.0 Web Service API).',
    docsUrl: 'https://support.3shape.com/general-info/faq-integration-pms-with-3shape-unite',
  },
  MEDIT: {
    code: 'MEDIT',
    name: 'Medit Link',
    vendor: 'Medit',
    auth: 'OAUTH2',
    availability: 'PARTNER_REQUIRED',
    supportsWebhooks: false,
    supportsPushBack: true,
    description:
      'Pull cases from Medit Link’s Case Box. Needs Medit Open API partner access (integration validation). Until then, paste a Medit download link.',
    docsUrl: 'https://support.medit.com/hc/en-us/articles/26523485735449-Integration-Validation',
  },
  ITERO: {
    code: 'ITERO',
    name: 'iTero (Align)',
    vendor: 'Align Technology',
    auth: 'OAUTH2',
    availability: 'PARTNER_REQUIRED',
    supportsWebhooks: false,
    supportsPushBack: false,
    description:
      'Receive iTero Rx orders where your lab is the designated lab (Align Lab Connector API, polling). No self-serve: Align enables each lab account.',
    docsUrl: 'https://itero.com/grow-your-practice/connectivity/integrations',
  },
};

export const DEXIS_INFO: ConnectorStaticInfo = {
  code: 'DEXIS',
  name: 'Dexis / Carestream share link',
  vendor: 'Dexis (Envista) / Carestream',
  auth: 'NONE',
  availability: 'AVAILABLE',
  supportsWebhooks: false,
  supportsPushBack: false,
  description:
    'Paste the download link from DEXIS IS ScanFlow / CS Connect. A direct cloud API needs a Dexis partner agreement.',
  docsUrl: null,
};

export const SHARE_LINK_INFO: ConnectorStaticInfo = {
  code: 'SHARE_LINK',
  name: 'Share link or email',
  vendor: 'Any scanner',
  auth: 'NONE',
  availability: 'AVAILABLE',
  supportsWebhooks: true,
  supportsPushBack: false,
  description:
    'Paste a download link (Dropbox, Google Drive, Medit/Dexis download links) or email scans to your private import address.',
  docsUrl: null,
};
