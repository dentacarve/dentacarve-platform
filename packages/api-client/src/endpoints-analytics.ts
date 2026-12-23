/** Event layer: first-party event ingest and admin analytics. */
import {
  type AnalyticsAcquisition,
  AnalyticsAcquisitionSchema,
  type AnalyticsEventsPage,
  AnalyticsEventsPageSchema,
  type AnalyticsEventsQuery,
  type AnalyticsOverview,
  AnalyticsOverviewSchema,
  type AnalyticsRangeQuery,
  type AnalyticsTop,
  AnalyticsTopSchema,
  type IngestEventsRequest,
  type IngestEventsResponse,
} from '@dd/shared';
import type { HttpClient } from './client';

/** Relative paths for files the browser downloads directly (web BFF: `/api/bff${path}`). */
export const analyticsPaths = {
  eventsCsv: (q: AnalyticsEventsQuery) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(q))
      if (v !== undefined && v !== null && v !== '' && k !== 'cursor' && k !== 'limit')
        p.set(k, String(v));
    return `/v1/admin/analytics/events/export?${p.toString()}`;
  },
};

const range = (q: AnalyticsRangeQuery) => ({ from: q.from, to: q.to, platform: q.platform });

export function createAnalyticsEndpoints(http: HttpClient) {
  return {
    events: {
      /** Batched ingest (max 50). Works signed out; a session attaches userId/orgId. */
      ingest: (body: IngestEventsRequest) =>
        http.request<IngestEventsResponse>('POST', '/v1/events', { body }),
    },
    analytics: {
      overview: (q: AnalyticsRangeQuery) =>
        http.request<AnalyticsOverview>('GET', '/v1/admin/analytics/overview', {
          query: range(q),
          schema: AnalyticsOverviewSchema,
        }),
      acquisition: (q: AnalyticsRangeQuery) =>
        http.request<AnalyticsAcquisition>('GET', '/v1/admin/analytics/acquisition', {
          query: range(q),
          schema: AnalyticsAcquisitionSchema,
        }),
      top: (q: AnalyticsRangeQuery) =>
        http.request<AnalyticsTop>('GET', '/v1/admin/analytics/top', {
          query: range(q),
          schema: AnalyticsTopSchema,
        }),
      events: (q: AnalyticsEventsQuery) =>
        http.request<AnalyticsEventsPage>('GET', '/v1/admin/analytics/events', {
          query: { ...q },
          schema: AnalyticsEventsPageSchema,
        }),
    },
  };
}
