/**
 * Founders' expense ledger (admin /admin/expenses). Copied from the earlier
 * app's Expenses dashboard: free-text dropdown values backed by
 * admin-editable ExpenseOption rows, an edit history per row, and a
 * "who is owed what" panel. Money is integer minor units + currency.
 */
import { z } from 'zod';

export const ExpenseStatusSchema = z.enum(['PENDING', 'PAID']);
export type ExpenseStatus = z.infer<typeof ExpenseStatusSchema>;

export const ExpenseOptionFieldSchema = z.enum(['CATEGORY', 'PAID_BY', 'PAYMENT_MODE', 'VENDOR']);
export type ExpenseOptionField = z.infer<typeof ExpenseOptionFieldSchema>;

const DateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const Currency = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/);

export const ExpenseDtoSchema = z.object({
  id: z.string(),
  date: DateOnly,
  category: z.string(),
  item: z.string(),
  vendor: z.string().nullable(),
  amountMinor: z.number().int(),
  currency: z.string(),
  /** Null while PENDING. */
  paidBy: z.string().nullable(),
  paymentMode: z.string().nullable(),
  status: ExpenseStatusSchema,
  dueDate: DateOnly.nullable(),
  paidAt: z.string().nullable(),
  reimbursable: z.boolean(),
  settledAt: z.string().nullable(),
  settledNote: z.string().nullable(),
  notes: z.string().nullable(),
  receipt: z
    .object({ name: z.string(), contentType: z.string().nullable(), size: z.number().nullable() })
    .nullable(),
  source: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ExpenseDto = z.infer<typeof ExpenseDtoSchema>;

/** POST /v1/admin/expenses, PUT /v1/admin/expenses/:id (all fields optional on PUT). */
export const ExpenseInputSchema = z.object({
  date: DateOnly,
  category: z.string().trim().min(1).max(100),
  item: z.string().trim().min(1).max(300),
  vendor: z.string().trim().max(200).nullish(),
  /** Minor units (paise). ₹10 crore typo guard, as in the earlier app. */
  amountMinor: z.number().int().positive().max(10_00_00_000_00),
  currency: Currency.default('INR'),
  /** Required when status is PAID (checked server-side); empty while PENDING. */
  paidBy: z.string().trim().max(100).nullish(),
  paymentMode: z.string().trim().max(100).nullish(),
  /** PENDING = committed / booked but not paid yet (e.g. the expo stall). */
  status: ExpenseStatusSchema.default('PAID'),
  dueDate: DateOnly.nullish(),
  reimbursable: z.boolean().default(true),
  notes: z.string().trim().max(2000).nullish(),
});
export type ExpenseInput = z.input<typeof ExpenseInputSchema>;
export const ExpenseUpdateSchema = ExpenseInputSchema.partial();
export type ExpenseUpdate = z.input<typeof ExpenseUpdateSchema>;

const boolQuery = z
  .enum(['true', 'false'])
  .transform((v) => v === 'true')
  .optional();

/** GET /v1/admin/expenses, /summary and /export.csv share these filters. */
export const ExpenseFilterSchema = z.object({
  from: DateOnly.optional(),
  to: DateOnly.optional(),
  category: z.string().optional(),
  paidBy: z.string().optional(),
  paymentMode: z.string().optional(),
  currency: z.string().optional(),
  status: ExpenseStatusSchema.optional(),
  reimbursable: boolQuery,
  settled: boolQuery,
  q: z.string().max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(200).default(50),
});
export type ExpenseFilter = z.input<typeof ExpenseFilterSchema>;

export const ExpenseListSchema = z.object({
  items: z.array(ExpenseDtoSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
  /** Sum over every matching row (not just this page), per currency. */
  totals: z.array(z.object({ currency: z.string(), amountMinor: z.number().int() })),
});
export type ExpenseList = z.infer<typeof ExpenseListSchema>;

const Bucket = z.object({ key: z.string(), amountMinor: z.number().int(), count: z.number().int() });
export type ExpenseBucket = z.infer<typeof Bucket>;

export const ExpenseBalanceSchema = z.object({
  person: z.string(),
  paidMinor: z.number().int(),
  shareMinor: z.number().int(),
  /** paid - share: positive = is owed money, negative = owes money. */
  netMinor: z.number().int(),
});
export type ExpenseBalance = z.infer<typeof ExpenseBalanceSchema>;

export const ExpenseTransferSchema = z.object({
  from: z.string(),
  to: z.string(),
  amountMinor: z.number().int(),
});
export type ExpenseTransfer = z.infer<typeof ExpenseTransferSchema>;

/** GET /v1/admin/expenses/summary (one currency; default INR). */
export const ExpenseSummarySchema = z.object({
  currency: z.string(),
  currencies: z.array(z.string()),
  /** Counts / totals below cover PAID rows only; pending is reported separately. */
  count: z.number().int(),
  totalMinor: z.number().int(),
  pendingCount: z.number().int(),
  pendingMinor: z.number().int(),
  pendingByCategory: z.array(Bucket),
  byCategory: z.array(Bucket),
  byMonth: z.array(Bucket),
  byPerson: z.array(Bucket),
  /** Reimbursable + unsettled, paid by a person (not the company account). */
  owedByCompany: z.array(Bucket),
  owedTotalMinor: z.number().int(),
  companyPaidMinor: z.number().int(),
  /** Partner split of the unsettled reimbursable pool, by share %. */
  balances: z.array(ExpenseBalanceSchema),
  /** Fewest transfers that square the partners up. */
  transfers: z.array(ExpenseTransferSchema),
});
export type ExpenseSummary = z.infer<typeof ExpenseSummarySchema>;

export const ExpenseOptionDtoSchema = z.object({
  id: z.string(),
  field: ExpenseOptionFieldSchema,
  label: z.string(),
  isActive: z.boolean(),
  sortOrder: z.number().int(),
  isCompany: z.boolean(),
  shareBps: z.number().int(),
});
export type ExpenseOptionDto = z.infer<typeof ExpenseOptionDtoSchema>;

export const ExpenseOptionInputSchema = z.object({
  field: ExpenseOptionFieldSchema,
  label: z.string().trim().min(1).max(100),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  isCompany: z.boolean().optional(),
  shareBps: z.number().int().min(0).max(10_000).optional(),
});
export type ExpenseOptionInput = z.input<typeof ExpenseOptionInputSchema>;
export const ExpenseOptionUpdateSchema = ExpenseOptionInputSchema.omit({ field: true }).partial();
export type ExpenseOptionUpdate = z.input<typeof ExpenseOptionUpdateSchema>;

/** POST /v1/admin/expenses/settle */
export const ExpenseSettleSchema = z.object({
  ids: z.array(z.string()).min(1).max(500),
  settled: z.boolean().default(true),
  note: z.string().trim().max(500).optional(),
});
export type ExpenseSettle = z.input<typeof ExpenseSettleSchema>;

/** POST /v1/admin/expenses/:id/mark-paid — a PENDING expense was paid. */
export const ExpenseMarkPaidSchema = z.object({
  paidBy: z.string().trim().min(1).max(100),
  paymentMode: z.string().trim().max(100).nullish(),
  /** Defaults to today. Also becomes the expense date. */
  paidOn: DateOnly.optional(),
  /** Final amount if it differs from the estimate. */
  amountMinor: z.number().int().positive().max(10_00_00_000_00).optional(),
  reimbursable: z.boolean().optional(),
  note: z.string().trim().max(500).optional(),
});
export type ExpenseMarkPaid = z.input<typeof ExpenseMarkPaidSchema>;

/** POST /v1/admin/expenses/import (CSV text, same columns as the export). */
export const ExpenseImportSchema = z.object({
  csv: z.string().min(1).max(5_000_000),
  dryRun: z.boolean().default(false),
});
export const ExpenseImportResultSchema = z.object({
  created: z.number().int(),
  skipped: z.number().int(),
  errors: z.array(z.object({ line: z.number().int(), message: z.string() })),
  newOptions: z.array(z.object({ field: ExpenseOptionFieldSchema, label: z.string() })),
});
export type ExpenseImportResult = z.infer<typeof ExpenseImportResultSchema>;

/** POST /v1/admin/expenses/:id/receipt/presign */
export const ExpenseReceiptPresignSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  contentType: z.string().max(100).default('application/octet-stream'),
  size: z
    .number()
    .int()
    .positive()
    .max(20 * 1024 * 1024),
});
export const ExpenseReceiptConfirmSchema = z.object({
  key: z.string().min(1),
  fileName: z.string().trim().min(1).max(200),
  contentType: z.string().max(100).optional(),
});

/** Column order of the CSV export and import (docs/finance/expenses.csv). */
export const EXPENSE_CSV_COLUMNS = [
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
] as const;

/** Defaults; every one is editable on /admin/expenses → Options. */
export const EXPENSE_OPTION_SEEDS: Array<{
  field: ExpenseOptionField;
  label: string;
  isCompany?: boolean;
  shareBps?: number;
}> = [
  // Partners share joint costs equally (3334 + 3333 + 3333 = 100%).
  { field: 'PAID_BY', label: 'Partner 1', shareBps: 3334 },
  { field: 'PAID_BY', label: 'Partner 2', shareBps: 3333 },
  { field: 'PAID_BY', label: 'Partner 3', shareBps: 3333 },
  { field: 'PAID_BY', label: 'Company account', isCompany: true },
  { field: 'CATEGORY', label: 'Domain & hosting' },
  { field: 'CATEGORY', label: 'Software & subscriptions' },
  { field: 'CATEGORY', label: 'Marketing & events' },
  { field: 'CATEGORY', label: 'Legal & compliance' },
  { field: 'CATEGORY', label: 'Hardware & equipment' },
  { field: 'CATEGORY', label: 'Travel' },
  { field: 'CATEGORY', label: 'Office & admin' },
  { field: 'CATEGORY', label: 'Other' },
  { field: 'PAYMENT_MODE', label: 'UPI' },
  { field: 'PAYMENT_MODE', label: 'Card' },
  { field: 'PAYMENT_MODE', label: 'Bank transfer' },
  { field: 'PAYMENT_MODE', label: 'Cash' },
];
