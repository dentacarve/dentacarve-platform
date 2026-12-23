'use client';
/** WIRED /v1/admin/expenses/* (needs expenses.manage). */
import type {
  ExpenseDto,
  ExpenseFilter,
  ExpenseImportResult,
  ExpenseInput,
  ExpenseList,
  ExpenseMarkPaid,
  ExpenseOptionDto,
  ExpenseOptionInput,
  ExpenseOptionUpdate,
  ExpenseSummary,
  ExpenseUpdate,
} from '@dd/shared';
import { api } from '@/lib/api/client';
import { BFF_BASE } from '@/lib/config';

const BASE = '/v1/admin/expenses';
const enc = encodeURIComponent;
type Q = Record<string, string | number | boolean | undefined>;
const r = <D>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  opts: { query?: Q; body?: unknown } = {},
) => api.http.request<D>(method, path, opts);

export interface ExpenseHistoryEntry {
  id: string;
  editType: string;
  actorName: string | null;
  changes: { field: string; from: unknown; to: unknown }[];
  note: string | null;
  createdAt: string;
}

export function filterQuery(f: ExpenseFilter): Q {
  const q: Q = {};
  for (const [k, v] of Object.entries(f))
    if (v !== undefined && v !== '' && v !== null) q[k] = v as never;
  return q;
}

export const expensesApi = {
  list: (f: ExpenseFilter) => r<ExpenseList>('GET', BASE, { query: filterQuery(f) }),
  summary: (f: ExpenseFilter) =>
    r<ExpenseSummary>('GET', `${BASE}/summary`, { query: filterQuery(f) }),
  get: (id: string) =>
    r<ExpenseDto & { history: ExpenseHistoryEntry[] }>('GET', `${BASE}/${enc(id)}`),
  create: (b: ExpenseInput) => r<ExpenseDto>('POST', BASE, { body: b }),
  update: (id: string, b: ExpenseUpdate) => r<ExpenseDto>('PUT', `${BASE}/${enc(id)}`, { body: b }),
  remove: (id: string) => r<void>('DELETE', `${BASE}/${enc(id)}`),
  markPaid: (id: string, b: ExpenseMarkPaid) =>
    r<ExpenseDto>('POST', `${BASE}/${enc(id)}/mark-paid`, { body: b }),
  settle: (ids: string[], settled: boolean, note?: string) =>
    r<{ updated: number }>('POST', `${BASE}/settle`, { body: { ids, settled, note } }),
  importCsv: (csv: string, dryRun: boolean) =>
    r<ExpenseImportResult>('POST', `${BASE}/import`, { body: { csv, dryRun } }),
  options: () => r<ExpenseOptionDto[]>('GET', `${BASE}/options`),
  createOption: (b: ExpenseOptionInput) =>
    r<ExpenseOptionDto>('POST', `${BASE}/options`, { body: b }),
  updateOption: (id: string, b: ExpenseOptionUpdate) =>
    r<ExpenseOptionDto>('PUT', `${BASE}/options/${enc(id)}`, { body: b }),
  deleteOption: (id: string) =>
    r<{ deleted: boolean; deactivated: boolean }>('DELETE', `${BASE}/options/${enc(id)}`),
  receiptLink: (id: string) => r<{ url: string }>('GET', `${BASE}/${enc(id)}/receipt`),
  /** Presigned PUT straight to storage, then attach (server HEAD-checks it). */
  async uploadReceipt(id: string, file: File) {
    const contentType = file.type || 'application/octet-stream';
    const p = await r<{ key: string; url: string; headers: Record<string, string> }>(
      'POST',
      `${BASE}/${enc(id)}/receipt/presign`,
      { body: { fileName: file.name, contentType, size: file.size } },
    );
    const put = await fetch(p.url, { method: 'PUT', body: file, headers: p.headers });
    if (!put.ok) throw new Error(`Receipt upload failed (${put.status})`);
    return r<ExpenseDto>('POST', `${BASE}/${enc(id)}/receipt`, {
      body: { key: p.key, fileName: file.name, contentType },
    });
  },
  exportUrl: (f: ExpenseFilter) => {
    const qs = new URLSearchParams(
      Object.entries(filterQuery({ ...f, page: undefined, pageSize: undefined })).map(([k, v]) => [
        k,
        String(v),
      ]),
    ).toString();
    return `${BFF_BASE}${BASE}/export.csv${qs ? `?${qs}` : ''}`;
  },
};
