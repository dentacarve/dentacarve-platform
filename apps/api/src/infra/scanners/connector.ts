/**
 * ScannerConnector seam (Phase 4: integrations-ai). One adapter per scanner cloud:
 *
 *   connect     OAuth2 (authorizeUrl → exchangeCode) or API key (connectWithApiKey), or none
 *   list        listIncoming(): new orders/scan sets since the cursor (polling)
 *   fetch       fetchFile(): bytes of one scan file (streamed into our private storage)
 *   push back   pushDesign() (optional): send the finished design back to the vendor
 *   webhooks    verifyWebhook()/parseWebhook() (optional): which accounts have new data
 *
 * Adapters never touch the database; IntegrationsService owns tokens (encrypted),
 * dedupe, cases and logs. Vendors without public docs are documented stubs that
 * throw PartnerAccessRequiredError until the partner agreement + credentials exist.
 */
import type { ConnectorInfo, ScannerConnectorCode } from '@dd/shared';

export type ConnectorStaticInfo = Omit<ConnectorInfo, 'enabled' | 'configured'>;

/** Decrypted credentials stored for a connection (never logged). */
export interface ConnectorCredentials {
  accessToken?: string;
  refreshToken?: string;
  /** epoch ms */
  expiresAt?: number;
  apiKey?: string;
  /** Adapter-private state (e.g. the MOCK account's scan counter). */
  state?: Record<string, unknown>;
}

export interface ConnectedAccount {
  externalAccountId: string;
  displayName: string;
  credentials: ConnectorCredentials;
  scopes?: string[];
}

export interface ExternalScanFile {
  externalFileId: string;
  name: string;
  /** Our FileKind guess: SCAN_PREP | SCAN_OPPOSING | SCAN_BITE | SCAN_ARCH | SCANNER_EXPORT_ZIP | PHOTO | ATTACHMENT */
  kind: string;
  sizeBytes: number | null;
}

export interface ExternalOrder {
  externalId: string;
  /** Vendor patient name/ref — treated as PHI (encrypted at rest, customer-only). */
  patientRef?: string | null;
  /** Non-PHI label. */
  title?: string | null;
  scannedAt?: Date | null;
  teeth?: number[];
  /** Vendor's restoration type, mapped to our case type code when known. */
  caseTypeCode?: string | null;
  files: ExternalScanFile[];
}

export interface ListResult {
  orders: ExternalOrder[];
  cursor: string | null;
  /** Credentials changed during the call (token refresh / adapter state) — persist them. */
  credentials?: ConnectorCredentials;
}

export interface ConnectionContext {
  externalAccountId: string;
  credentials: ConnectorCredentials;
  cursor: string | null;
}

export interface FetchedFile {
  data: Buffer;
  contentType: string;
  fileName: string;
}

export interface WebhookEvent {
  externalAccountId: string;
  /** Optional: order ids announced by the webhook (sync fetches them anyway). */
  externalIds: string[];
}

export interface ScannerConnector {
  readonly info: ConnectorStaticInfo;
  /** Env/partner credentials present so the connector can actually run. */
  isConfigured(): boolean;
  authorizeUrl?(state: string, redirectUri: string, codeChallenge: string): string;
  exchangeCode?(code: string, redirectUri: string, codeVerifier: string): Promise<ConnectedAccount>;
  connectWithApiKey?(apiKey: string): Promise<ConnectedAccount>;
  /** NONE-auth connectors (MOCK, SHARE_LINK). */
  connectDirect?(label: string | undefined, orgId: string): Promise<ConnectedAccount>;
  listIncoming(ctx: ConnectionContext, limit: number): Promise<ListResult>;
  fetchFile(
    ctx: ConnectionContext,
    order: ExternalOrder,
    file: ExternalScanFile,
  ): Promise<FetchedFile>;
  pushDesign?(ctx: ConnectionContext, externalId: string, files: FetchedFile[]): Promise<void>;
  verifyWebhook?(headers: Record<string, string | undefined>, rawBody: string): boolean;
  parseWebhook?(body: unknown): WebhookEvent[];
}

/** Vendor API needs a partner agreement / credentials we don't have yet. */
export class PartnerAccessRequiredError extends Error {
  constructor(
    readonly connector: ScannerConnectorCode,
    detail: string,
  ) {
    super(`${connector}: partner access required — ${detail}`);
    this.name = 'PartnerAccessRequiredError';
  }
}

/** Token expired/revoked: the customer must reconnect. */
export class ReauthRequiredError extends Error {
  constructor(message = 'The scanner account needs to be reconnected') {
    super(message);
    this.name = 'ReauthRequiredError';
  }
}

/** Map a vendor file name to our FileKind (scanners use UpperJaw/LowerJaw/Bite naming). */
export function kindForScanFile(name: string, preparedJaw?: 'UPPER' | 'LOWER'): string {
  const n = name.toLowerCase();
  if (/\.(jpe?g|png|heic)$/.test(n)) return 'PHOTO';
  if (/\.pdf$/.test(n)) return 'ATTACHMENT';
  if (/\.zip$/.test(n)) return 'SCANNER_EXPORT_ZIP';
  if (/(bite|buccal|occlusion|registration)/.test(n)) return 'SCAN_BITE';
  const upper = /(upper|maxill|oberkiefer)/.test(n);
  const lower = /(lower|mandib|unterkiefer)/.test(n);
  if (/prep/.test(n)) return 'SCAN_PREP';
  if (preparedJaw && (upper || lower))
    return (preparedJaw === 'UPPER') === upper ? 'SCAN_PREP' : 'SCAN_OPPOSING';
  if (/(antag|opposing)/.test(n)) return 'SCAN_OPPOSING';
  return 'SCAN_ARCH';
}

export const SCANNER_CONNECTORS_TOKEN = Symbol('SCANNER_CONNECTORS');
