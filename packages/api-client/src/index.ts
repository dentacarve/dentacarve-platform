import { type ApiClientOptions, HttpClient } from './client';
import { createEndpoints, type Endpoints } from './endpoints';

export * from './client';
export * from './errors';
export { fetchAllPages } from './paging';
export type { ClientErrorEvent, Endpoints, PresignedPartsResponse } from './endpoints';
export type { RuleSetQuery } from './endpoints-phase2';
export type {
  SimulateWhatsAppRequest,
  SimulateWhatsAppResponse,
} from './endpoints-phase4-payments-messaging';
export type { SyncLogQuery } from './endpoints-phase4-integrations-ai';
export { reportPaths } from './endpoints-phase4-reports';
export { analyticsPaths } from './endpoints-analytics';

export type ApiClient = Endpoints & { http: HttpClient };

/** Create the API client. Apps must use this — never raw fetch. */
export function createApiClient(opts: ApiClientOptions): ApiClient {
  const http = new HttpClient(opts);
  return Object.assign(createEndpoints(http), { http });
}
