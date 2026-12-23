/** Phase 4 (integrations-ai): connected scanners (scanner clouds, share links, email-in), scan pre-check, AI prep package, admin pages. */
import {
  type AdminAiOverview,
  AdminAiOverviewSchema,
  type AdminIntegrationsOverview,
  AdminIntegrationsOverviewSchema,
  type AiPrecheck,
  AiPrecheckSchema,
  type CaseScanQuality,
  CaseScanQualitySchema,
  type ConnectorInfo,
  ConnectorInfoSchema,
  type ConnectScannerRequest,
  type ConnectScannerResponse,
  ConnectScannerResponseSchema,
  type ImportToCaseRequest,
  type IntegrationSyncLogDto,
  IntegrationSyncLogDtoSchema,
  type Paginated,
  paginated,
  type ScannerConnectionDto,
  ScannerConnectionDtoSchema,
  type ScannerImportDto,
  ScannerImportDtoSchema,
  type ShareLinkImportRequest,
  type SyncResult,
  SyncResultSchema,
  type UpdateAiSettingsRequest,
  type UpdateConnectorRequest,
} from '@dd/shared';
import { z } from 'zod';
import type { HttpClient } from './client';

const enc = encodeURIComponent;

export interface SyncLogQuery {
  connector?: string;
  status?: string;
  cursor?: string;
  limit?: number;
}

export function createIntegrationsAiEndpoints(http: HttpClient) {
  return {
    /** Customer "Connected scanners" (sends x-org-id). */
    integrations: {
      connectors: () =>
        http.request<ConnectorInfo[]>('GET', '/v1/integrations/connectors', {
          schema: z.array(ConnectorInfoSchema),
        }),
      connections: () =>
        http.request<ScannerConnectionDto[]>('GET', '/v1/integrations/connections', {
          schema: z.array(ScannerConnectionDtoSchema),
        }),
      /** OAuth connectors return `authorizeUrl` (open it in the browser); others connect at once. */
      connect: (body: ConnectScannerRequest) =>
        http.request<ConnectScannerResponse>('POST', '/v1/integrations/connections', {
          body,
          schema: ConnectScannerResponseSchema,
        }),
      disconnect: (id: string) =>
        http.request<void>('DELETE', `/v1/integrations/connections/${enc(id)}`),
      sync: (id: string) =>
        http.request<SyncResult>('POST', `/v1/integrations/connections/${enc(id)}/sync`, {
          schema: SyncResultSchema,
        }),
      /** New email-in address (old one stops working); shown once. */
      rotateInboundAddress: (id: string) =>
        http.request<ScannerConnectionDto>(
          'POST',
          `/v1/integrations/connections/${enc(id)}/inbound-address`,
          {
            schema: ScannerConnectionDtoSchema,
          },
        ),
      /** Development only: the demo scanner receives a new scan. */
      simulateMock: (id: string) =>
        http.request<SyncResult>('POST', `/v1/integrations/connections/${enc(id)}/mock/simulate`, {
          schema: SyncResultSchema,
        }),
      imports: (status?: string) =>
        http.request<ScannerImportDto[]>('GET', '/v1/integrations/imports', {
          query: { status },
          schema: z.array(ScannerImportDtoSchema),
        }),
      /** New DRAFT order from the import (or attach to `caseId`). Idempotent. */
      importToCase: (id: string, body: ImportToCaseRequest = {}) =>
        http.request<ScannerImportDto>('POST', `/v1/integrations/imports/${enc(id)}/case`, {
          body,
          schema: ScannerImportDtoSchema,
        }),
      ignore: (id: string) =>
        http.request<ScannerImportDto>('POST', `/v1/integrations/imports/${enc(id)}/ignore`, {
          schema: ScannerImportDtoSchema,
        }),
      pushBack: (id: string) =>
        http.request<ScannerImportDto>('POST', `/v1/integrations/imports/${enc(id)}/push-back`, {
          schema: ScannerImportDtoSchema,
        }),
      shareLink: (body: ShareLinkImportRequest) =>
        http.request<ScannerImportDto>('POST', '/v1/integrations/share-link', {
          body,
          schema: ScannerImportDtoSchema,
        }),
    },

    /** Automatic scan pre-check (customer + staff; full report for staff only). */
    scanQuality: {
      get: (caseId: string) =>
        http.request<CaseScanQuality>('GET', `/v1/cases/${enc(caseId)}/scan-quality`, {
          schema: CaseScanQualitySchema,
        }),
      rerun: (caseId: string) =>
        http.request<CaseScanQuality>('POST', `/v1/cases/${enc(caseId)}/scan-quality/rerun`, {
          schema: CaseScanQualitySchema,
        }),
    },

    /** Merged into `designer`. */
    designer: {
      aiPrecheck: (caseId: string) =>
        http.request<AiPrecheck>('GET', `/v1/designer/cases/${enc(caseId)}/ai-precheck`, {
          schema: AiPrecheckSchema,
        }),
      buildAiDraft: (caseId: string) =>
        http.request<AiPrecheck>('POST', `/v1/designer/cases/${enc(caseId)}/ai-draft`, {
          schema: AiPrecheckSchema,
        }),
    },

    /** Merged into `admin`. */
    admin: {
      ai: () =>
        http.request<AdminAiOverview>('GET', '/v1/admin/ai', { schema: AdminAiOverviewSchema }),
      updateAi: (body: UpdateAiSettingsRequest) =>
        http.request<AdminAiOverview>('PUT', '/v1/admin/ai', {
          body,
          schema: AdminAiOverviewSchema,
        }),
      integrations: () =>
        http.request<AdminIntegrationsOverview>('GET', '/v1/admin/integrations', {
          schema: AdminIntegrationsOverviewSchema,
        }),
      updateIntegrations: (body: UpdateConnectorRequest) =>
        http.request<AdminIntegrationsOverview>('PATCH', '/v1/admin/integrations', {
          body,
          schema: AdminIntegrationsOverviewSchema,
        }),
      integrationSyncLogs: (query: SyncLogQuery = {}) =>
        http.request<Paginated<IntegrationSyncLogDto>>('GET', '/v1/admin/integrations/sync-logs', {
          query: { ...query },
          schema: paginated(IntegrationSyncLogDtoSchema),
        }),
      syncScannerConnection: (id: string) =>
        http.request<SyncResult>('POST', `/v1/admin/integrations/connections/${enc(id)}/sync`, {
          schema: SyncResultSchema,
        }),
    },
  };
}
