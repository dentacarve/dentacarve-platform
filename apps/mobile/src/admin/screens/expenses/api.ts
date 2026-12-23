/** /v1/admin/expenses (needs expenses.manage). */
import { File } from 'expo-file-system';
import type {
  ExpenseDto,
  ExpenseFilter,
  ExpenseImportResult,
  ExpenseInput,
  ExpenseList,
  ExpenseMarkPaid,
  ExpenseOptionDto,
  ExpenseOptionField,
  ExpenseOptionInput,
  ExpenseOptionUpdate,
  ExpenseSummary,
  ExpenseUpdate,
} from '@dd/shared';
import { reachableUrl } from '../../../lib/api';
import { shareApiFile, shareBytes } from '../../kit';
import { adminApi } from '../../session';

const BASE = '/v1/admin/expenses';
const one = (id: string) => `${BASE}/${encodeURIComponent(id)}`;
export const EXPENSES = ['admin', 'expenses'];
/** Most rows the settle route takes at once. */
const SETTLE_BATCH = 500;
export const RECEIPT_MAX_BYTES = 20 * 1024 * 1024;

type Query = Record<string, string | number | boolean | undefined>;
const r = <D>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  opts: { query?: Query; body?: unknown } = {},
) => adminApi().http.request<D>(method, path, opts);

export interface ExpenseHistoryEntry {
  id: string;
  editType: string;
  actorName: string | null;
  changes: { field: string; from: unknown; to: unknown }[];
  note: string | null;
  createdAt: string;
}
export type ExpenseDetail = ExpenseDto & { history: ExpenseHistoryEntry[] };

export interface PickedReceipt {
  uri: string;
  name: string;
  size: number;
  contentType: string;
}

function filterQuery(f: ExpenseFilter): Query {
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== ''));
}

export const expensesApi = {
  list: (f: ExpenseFilter) => r<ExpenseList>('GET', BASE, { query: filterQuery(f) }),
  summary: (f: ExpenseFilter) =>
    r<ExpenseSummary>('GET', `${BASE}/summary`, { query: filterQuery(f) }),
  get: (id: string) => r<ExpenseDetail>('GET', one(id)),
  create: (body: ExpenseInput) => r<ExpenseDto>('POST', BASE, { body }),
  update: (id: string, body: ExpenseUpdate) => r<ExpenseDto>('PUT', one(id), { body }),
  remove: (id: string) => r<void>('DELETE', one(id)),
  markPaid: (id: string, body: ExpenseMarkPaid) =>
    r<ExpenseDto>('POST', `${one(id)}/mark-paid`, { body }),
  async settle(ids: string[], settled: boolean, note?: string) {
    for (let i = 0; i < ids.length; i += SETTLE_BATCH)
      await r<{ updated: number }>('POST', `${BASE}/settle`, {
        body: { ids: ids.slice(i, i + SETTLE_BATCH), settled, note },
      });
  },
  importCsv: (csv: string, dryRun: boolean) =>
    r<ExpenseImportResult>('POST', `${BASE}/import`, { body: { csv, dryRun } }),
  options: () => r<ExpenseOptionDto[]>('GET', `${BASE}/options`),
  createOption: (body: ExpenseOptionInput) =>
    r<ExpenseOptionDto>('POST', `${BASE}/options`, { body }),
  updateOption: (id: string, body: ExpenseOptionUpdate) =>
    r<ExpenseOptionDto>('PUT', `${BASE}/options/${encodeURIComponent(id)}`, { body }),
  deleteOption: (id: string) =>
    r<{ deleted: boolean; deactivated: boolean }>(
      'DELETE',
      `${BASE}/options/${encodeURIComponent(id)}`,
    ),

  /** Straight to storage with a signed link, then attached (the API checks it arrived). */
  async uploadReceipt(id: string, f: PickedReceipt) {
    const p = await r<{ key: string; url: string; headers: Record<string, string> }>(
      'POST',
      `${one(id)}/receipt/presign`,
      { body: { fileName: f.name, contentType: f.contentType, size: f.size } },
    );
    const task = new File(f.uri).createUploadTask(reachableUrl(p.url), {
      httpMethod: 'PUT',
      headers: p.headers,
    } as Parameters<File['createUploadTask']>[1]);
    const res = await task.uploadAsync();
    if (!res || res.status < 200 || res.status >= 300)
      throw new Error(`Receipt upload failed (${res?.status ?? 'network'})`);
    return r<ExpenseDto>('POST', `${one(id)}/receipt`, {
      body: { key: p.key, fileName: f.name, contentType: f.contentType },
    });
  },

  async shareReceipt(e: ExpenseDto) {
    const { url } = await r<{ url: string }>('GET', `${one(e.id)}/receipt`);
    const res = await fetch(reachableUrl(url));
    if (!res.ok) throw new Error(`The receipt could not be downloaded (${res.status})`);
    await shareBytes(
      new Uint8Array(await res.arrayBuffer()),
      e.receipt?.name ?? 'receipt',
      e.receipt?.contentType ?? 'application/octet-stream',
    );
  },

  exportCsv: (f: ExpenseFilter, day: string) =>
    shareApiFile(
      `${BASE}/export.csv`,
      `dentacarve-expenses-${day}.csv`,
      'text/csv',
      filterQuery({ ...f, page: undefined, pageSize: undefined }),
    ),
};

/** Active labels of one list; `keep` stays offered when an old row still uses it. */
export function optionList(
  options: ExpenseOptionDto[] | undefined,
  field: ExpenseOptionField,
  keep?: string | null,
) {
  const list = (options ?? []).filter((o) => o.field === field && o.isActive).map((o) => o.label);
  if (keep && !list.includes(keep)) list.push(keep);
  return list.map((l) => ({ value: l, label: l }));
}

/** Everything still owed back in one currency, over every page. */
export async function allOwed(
  filter: ExpenseFilter,
  currency: string,
  options: ExpenseOptionDto[],
): Promise<ExpenseDto[]> {
  const company = new Set(
    options.filter((o) => o.field === 'PAID_BY' && o.isCompany).map((o) => o.label),
  );
  const rows: ExpenseDto[] = [];
  for (let page = 1; ; page++) {
    const res = await expensesApi.list({
      ...filter,
      currency,
      status: 'PAID',
      reimbursable: 'true',
      settled: 'false',
      page,
      pageSize: 200,
    });
    rows.push(...res.items);
    if (!res.items.length || page * res.pageSize >= res.total) break;
  }
  return rows.filter((e) => !company.has(e.paidBy ?? ''));
}
