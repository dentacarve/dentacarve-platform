/**
 * Pure expense maths + CSV (no DB), so it is unit-testable.
 *
 * Settlement model (from the earlier app's contributions panel, extended
 * for three partners who share costs):
 *  - Company account spend is already shared; it is shown but never owed.
 *  - Non-reimbursable spend is absorbed by the payer (not split).
 *  - Reimbursable + unsettled spend paid by a person is "owed by the
 *    company" to that person (the earlier app's "to reimburse" figure).
 *  - Until the company pays it back, the same pool is split between the
 *    partners by share % (ExpenseOption.shareBps). net = paid - share; the
 *    fewest transfers that zero every net are "who owes whom".
 *  - PENDING rows (committed, not paid yet, no payer) never enter the paid
 *    totals or the settlement; they are reported as their own total.
 */
import { allocate, money, parseMajor, toDecimalString } from '@dd/shared';
import { createHash } from 'node:crypto';

export interface LedgerRow {
  date: string; // YYYY-MM-DD
  category: string;
  /** Null while pending. */
  paidBy: string | null;
  status: 'PENDING' | 'PAID';
  amountMinor: number;
  reimbursable: boolean;
  settled: boolean;
}

export interface PayerInfo {
  label: string;
  isCompany: boolean;
  shareBps: number;
}

export interface Bucket {
  key: string;
  amountMinor: number;
  count: number;
}

function bucket(rows: LedgerRow[], keyOf: (r: LedgerRow) => string): Map<string, Bucket> {
  const m = new Map<string, Bucket>();
  for (const r of rows) {
    const key = keyOf(r);
    const b = m.get(key) ?? { key, amountMinor: 0, count: 0 };
    b.amountMinor += r.amountMinor;
    b.count += 1;
    m.set(key, b);
  }
  return m;
}

const byAmountDesc = (a: Bucket, b: Bucket) => b.amountMinor - a.amountMinor || a.key.localeCompare(b.key);

export function summarise(all: LedgerRow[], payers: PayerInfo[], currency = 'INR') {
  const pending = all.filter((r) => r.status === 'PENDING');
  const rows = all.filter((r) => r.status === 'PAID' && r.paidBy);
  const company = new Set(payers.filter((p) => p.isCompany).map((p) => p.label));
  const totalMinor = rows.reduce((s, r) => s + r.amountMinor, 0);
  const byCategory = [...bucket(rows, (r) => r.category).values()].sort(byAmountDesc);
  const byMonth = [...bucket(rows, (r) => r.date.slice(0, 7)).values()].sort((a, b) =>
    a.key.localeCompare(b.key),
  );
  const byPerson = [...bucket(rows, (r) => r.paidBy!).values()].sort(byAmountDesc);
  const pool = rows.filter((r) => r.reimbursable && !r.settled && !company.has(r.paidBy!));
  const owedByCompany = [...bucket(pool, (r) => r.paidBy!).values()].sort(byAmountDesc);
  const owedTotalMinor = pool.reduce((s, r) => s + r.amountMinor, 0);
  const companyPaidMinor = rows
    .filter((r) => company.has(r.paidBy!))
    .reduce((s, r) => s + r.amountMinor, 0);
  const balances = partnerBalances(owedByCompany, payers, currency);
  return {
    currency,
    count: rows.length,
    totalMinor,
    pendingCount: pending.length,
    pendingMinor: pending.reduce((s, r) => s + r.amountMinor, 0),
    pendingByCategory: [...bucket(pending, (r) => r.category).values()].sort(byAmountDesc),
    byCategory,
    byMonth,
    byPerson,
    owedByCompany,
    owedTotalMinor,
    companyPaidMinor,
    balances,
    transfers: settleUp(balances),
  };
}

export interface Balance {
  person: string;
  paidMinor: number;
  shareMinor: number;
  netMinor: number;
}

/**
 * Split the owed pool between partners by shareBps (exact: allocate() hands
 * leftover paise to the largest remainders, so shares sum to the pool).
 * People who paid but hold no share (e.g. an employee) are owed in full.
 */
export function partnerBalances(paid: Bucket[], payers: PayerInfo[], currency = 'INR'): Balance[] {
  const partners = payers.filter((p) => !p.isCompany && p.shareBps > 0);
  const poolMinor = paid.reduce((s, b) => s + b.amountMinor, 0);
  const paidBy = new Map(paid.map((b) => [b.key, b.amountMinor]));
  const shares =
    partners.length && poolMinor > 0
      ? allocate(
          money(poolMinor, currency),
          partners.map((p) => p.shareBps),
        ).map((m) => m.amountMinor)
      : partners.map(() => 0);
  const out = new Map<string, Balance>();
  partners.forEach((p, i) => {
    const paidMinor = paidBy.get(p.label) ?? 0;
    out.set(p.label, {
      person: p.label,
      paidMinor,
      shareMinor: shares[i]!,
      netMinor: paidMinor - shares[i]!,
    });
  });
  for (const [person, paidMinor] of paidBy) {
    if (!out.has(person)) out.set(person, { person, paidMinor, shareMinor: 0, netMinor: paidMinor });
  }
  return [...out.values()].sort((a, b) => b.netMinor - a.netMinor || a.person.localeCompare(b.person));
}

/** Greedy min-cash-flow: largest debtor pays largest creditor until all nets are 0. */
export function settleUp(
  balances: Pick<Balance, 'person' | 'netMinor'>[],
): { from: string; to: string; amountMinor: number }[] {
  const creditors = balances
    .filter((b) => b.netMinor > 0)
    .map((b) => ({ ...b }))
    .sort((a, b) => b.netMinor - a.netMinor);
  const debtors = balances
    .filter((b) => b.netMinor < 0)
    .map((b) => ({ person: b.person, netMinor: -b.netMinor }))
    .sort((a, b) => b.netMinor - a.netMinor);
  const transfers: { from: string; to: string; amountMinor: number }[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i]!;
    const c = creditors[j]!;
    const amt = Math.min(d.netMinor, c.netMinor);
    if (amt > 0) transfers.push({ from: d.person, to: c.person, amountMinor: amt });
    d.netMinor -= amt;
    c.netMinor -= amt;
    if (d.netMinor === 0) i++;
    if (c.netMinor === 0) j++;
  }
  return transfers;
}

// ── CSV ──────────────────────────────────────────────────────────────

/** RFC 4180 parser: quoted fields, "" escapes, CRLF/LF, embedded newlines. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Formula-injection guard (same rule as reports' csvSafe). */
const safe = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
const field = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export interface CsvExpense {
  date: string;
  category: string;
  item: string;
  vendor: string | null;
  amountMinor: number;
  currency: string;
  paidBy: string | null;
  paymentMode: string | null;
  reimbursable: boolean;
  notes: string | null;
  status: 'PENDING' | 'PAID';
  dueDate?: string | null;
  settledAt?: string | null;
}

export const CSV_HEADER = [
  'date',
  'category',
  'item',
  'vendor_or_detail',
  'amount',
  'currency',
  'paid_by',
  'payment_mode',
  'reimbursable',
  'notes',
  'status',
  'due_date',
  'settled_on',
];

export function toCsv(rows: CsvExpense[]): string {
  const lines = [CSV_HEADER.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.date,
        r.category,
        r.item,
        r.vendor ?? '',
        toDecimalString(money(r.amountMinor, r.currency)),
        r.currency,
        r.paidBy ?? '',
        r.paymentMode ?? '',
        r.reimbursable ? 'yes' : 'no',
        r.notes ?? '',
        r.status === 'PENDING' ? 'pending' : 'paid',
        r.dueDate ?? '',
        r.settledAt ? r.settledAt.slice(0, 10) : '',
      ]
        .map((v) => field(safe(String(v))))
        .join(','),
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}

const ALIASES: Record<string, string> = {
  vendor: 'vendor_or_detail',
  detail: 'vendor_or_detail',
  description: 'item',
  sub: 'item',
  spent_type: 'category',
  done_by: 'paid_by',
  paidby: 'paid_by',
  type: 'payment_mode',
  payment_type: 'payment_mode',
  note: 'notes',
};
const norm = (h: string) => {
  const k = h
    .trim()
    .toLowerCase()
    .replace(/=.*$/, '') // the earlier app's "Amount = 4167977" header
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return ALIASES[k] ?? k;
};

const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
/** YYYY-MM-DD, DD/MM/YYYY (Indian order) or "Jan 26, 2026" (the earlier app sheet). */
export function parseDate(raw: string): string | null {
  const s = raw.trim();
  let y: number, m: number, d: number;
  let mt = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (mt) [y, m, d] = [+mt[1]!, +mt[2]!, +mt[3]!];
  else if ((mt = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) [d, m, y] = [+mt[1]!, +mt[2]!, +mt[3]!];
  else if ((mt = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})$/.exec(s))) {
    m = MONTHS.indexOf(mt[1]!.toLowerCase()) + 1;
    [d, y] = [+mt[2]!, +mt[3]!];
  } else return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

const YES = new Set(['yes', 'y', 'true', '1']);
const NO = new Set(['no', 'n', 'false', '0']);

export interface ParsedImport {
  rows: Array<CsvExpense & { line: number; importKey: string }>;
  errors: Array<{ line: number; message: string }>;
}

/** Parse an expenses CSV (our export, the interim docs/finance log, or the earlier app's sheet columns). */
export function parseExpenseCsv(text: string, defaultCurrency = 'INR'): ParsedImport {
  const table = parseCsv(text);
  const out: ParsedImport = { rows: [], errors: [] };
  if (!table.length) return { rows: [], errors: [{ line: 1, message: 'File is empty' }] };
  const header = table[0]!.map(norm);
  const idx = (k: string) => header.indexOf(k);
  for (const req of ['date', 'item', 'amount']) {
    if (idx(req) < 0) out.errors.push({ line: 1, message: `Missing column "${req}"` });
  }
  if (out.errors.length) return out;
  const get = (r: string[], k: string) => (idx(k) >= 0 ? (r[idx(k)] ?? '').trim() : '');
  table.slice(1).forEach((r, i) => {
    const line = i + 2;
    const date = parseDate(get(r, 'date'));
    if (!date) return out.errors.push({ line, message: `Bad date "${get(r, 'date')}"` });
    const currency = (get(r, 'currency') || defaultCurrency).toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) return out.errors.push({ line, message: `Bad currency "${currency}"` });
    let amountMinor: number;
    try {
      amountMinor = parseMajor(get(r, 'amount').replace(/[₹$€£\s]/g, ''), currency).amountMinor;
    } catch (e) {
      return out.errors.push({ line, message: (e as Error).message });
    }
    if (amountMinor <= 0) return out.errors.push({ line, message: 'Amount must be positive' });
    const item = get(r, 'item');
    const paidBy = get(r, 'paid_by');
    if (!item) return out.errors.push({ line, message: 'Item is empty' });
    // No payer = not paid yet (e.g. the expo stall booking), unless status says otherwise.
    const st = get(r, 'status').toLowerCase();
    if (st && !['pending', 'paid', 'unpaid', 'committed'].includes(st))
      return out.errors.push({ line, message: `Status must be paid/pending, got "${st}"` });
    const status: 'PENDING' | 'PAID' = st ? (st === 'paid' ? 'PAID' : 'PENDING') : paidBy ? 'PAID' : 'PENDING';
    if (status === 'PAID' && !paidBy) return out.errors.push({ line, message: 'Paid by is empty for a paid expense' });
    const due = get(r, 'due_date');
    const dueDate = due ? parseDate(due) : null;
    if (due && !dueDate) return out.errors.push({ line, message: `Bad due date "${due}"` });
    const reimb = get(r, 'reimbursable').toLowerCase();
    if (reimb && !YES.has(reimb) && !NO.has(reimb))
      return out.errors.push({ line, message: `Reimbursable must be yes/no, got "${reimb}"` });
    const settled = get(r, 'settled_on');
    const row: CsvExpense = {
      date,
      category: get(r, 'category') || 'Other',
      item,
      vendor: get(r, 'vendor_or_detail') || null,
      amountMinor,
      currency,
      paidBy: paidBy || null,
      paymentMode: get(r, 'payment_mode') || null,
      status,
      dueDate,
      reimbursable: reimb ? YES.has(reimb) : true,
      notes: get(r, 'notes') || null,
      settledAt: settled ? parseDate(settled) : null,
    };
    out.rows.push({ ...row, line, importKey: importKeyOf(row) });
  });
  return out;
}

/** Identity of an imported row: same date/item/amount/payer/vendor = same expense. */
export function importKeyOf(r: Pick<CsvExpense, 'date' | 'item' | 'amountMinor' | 'currency' | 'paidBy' | 'vendor'>): string {
  const basis = [r.date, r.item.toLowerCase(), r.amountMinor, r.currency, (r.paidBy ?? '').toLowerCase(), (r.vendor ?? '').toLowerCase()];
  return createHash('sha256').update(JSON.stringify(basis)).digest('hex').slice(0, 32);
}
