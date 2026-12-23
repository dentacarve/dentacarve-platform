/** Phase 4 (reports-infra): admin reports (on screen, CSV/PDF export, background runs) and monthly statements. */
import {
  type AdminReportType,
  type CreateReportRunRequest,
  type CustomerStatement,
  CustomerStatementSchema,
  type DesignerStatement,
  DesignerStatementSchema,
  type ReportCatalog,
  type ReportFormat,
  type ReportQueryInput,
  type ReportResult,
  ReportResultSchema,
  type ReportRunDto,
  ReportRunDtoSchema,
  type ReportRunListQuery,
} from '@dd/shared';
import { z } from 'zod';
import type { HttpClient } from './client';

const enc = encodeURIComponent;
const bin = { responseType: 'arrayBuffer' as const };
const slug = (t: AdminReportType) => t.toLowerCase();

/** Relative paths for downloads opened directly by the browser (web BFF: `/api/bff${path}`). */
export const reportPaths = {
  export: (type: AdminReportType, q: ReportQueryInput, format: ReportFormat) => {
    const p = new URLSearchParams({
      from: q.from,
      to: q.to,
      groupBy: q.groupBy ?? 'month',
      format,
    });
    if (q.currency) p.set('currency', q.currency);
    return `/v1/admin/reports/${slug(type)}/export?${p.toString()}`;
  },
  customerStatementPdf: (month: string) => `/v1/statements/monthly/pdf?month=${enc(month)}`,
  designerStatementPdf: (month: string) => `/v1/designer/statement/pdf?month=${enc(month)}`,
  adminDesignerStatementPdf: (userId: string, month: string) =>
    `/v1/admin/designers/${enc(userId)}/statement/pdf?month=${enc(month)}`,
};

export function createReportsEndpoints(http: HttpClient) {
  return {
    reports: {
      catalog: () => http.request<ReportCatalog>('GET', '/v1/admin/reports'),
      view: (type: AdminReportType, q: ReportQueryInput) =>
        http.request<ReportResult>('GET', `/v1/admin/reports/${slug(type)}`, {
          query: { from: q.from, to: q.to, groupBy: q.groupBy, currency: q.currency },
          schema: ReportResultSchema,
        }),
      exportFile: (type: AdminReportType, q: ReportQueryInput, format: ReportFormat) =>
        http.request<ArrayBuffer>('GET', `/v1/admin/reports/${slug(type)}/export`, {
          query: { from: q.from, to: q.to, groupBy: q.groupBy, currency: q.currency, format },
          ...bin,
        }),
      createRun: (body: CreateReportRunRequest) =>
        http.request<ReportRunDto>('POST', '/v1/admin/report-runs', {
          body,
          schema: ReportRunDtoSchema,
        }),
      runs: (q: ReportRunListQuery = {}) =>
        http.request<ReportRunDto[]>('GET', '/v1/admin/report-runs', {
          query: { mine: q.mine, limit: q.limit },
          schema: z.array(ReportRunDtoSchema),
        }),
      run: (id: string) =>
        http.request<ReportRunDto>('GET', `/v1/admin/report-runs/${enc(id)}`, {
          schema: ReportRunDtoSchema,
        }),
      designerStatement: (userId: string, month: string) =>
        http.request<DesignerStatement>('GET', `/v1/admin/designers/${enc(userId)}/statement`, {
          query: { month },
          schema: DesignerStatementSchema,
        }),
      designerStatementPdf: (userId: string, month: string) =>
        http.request<ArrayBuffer>('GET', `/v1/admin/designers/${enc(userId)}/statement/pdf`, {
          query: { month },
          ...bin,
        }),
    },
    statements: {
      monthly: (month: string) =>
        http.request<CustomerStatement>('GET', '/v1/statements/monthly', {
          query: { month },
          schema: CustomerStatementSchema,
        }),
      monthlyPdf: (month: string) =>
        http.request<ArrayBuffer>('GET', '/v1/statements/monthly/pdf', {
          query: { month },
          ...bin,
        }),
      designer: (month: string) =>
        http.request<DesignerStatement>('GET', '/v1/designer/statement', {
          query: { month },
          schema: DesignerStatementSchema,
        }),
      designerPdf: (month: string) =>
        http.request<ArrayBuffer>('GET', '/v1/designer/statement/pdf', {
          query: { month },
          ...bin,
        }),
    },
  };
}
