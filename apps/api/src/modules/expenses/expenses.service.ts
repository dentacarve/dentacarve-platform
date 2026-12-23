/**
 * Founders' expense ledger (the earlier app's admin Expenses, ported to Nest).
 * Every write records an ExpenseEditHistory row ({field, from, to} triples)
 * and an AuditLog entry. Rows are soft-deleted (deletedAt) so the history
 * survives. Receipts go to the same object storage as case files, under
 * expenses/<id>/..., via a presigned PUT then a confirm (HEAD-verified).
 */
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  EXPENSE_OPTION_SEEDS,
  type ExpenseDto,
  type ExpenseFilter,
  type ExpenseImportResult,
  type ExpenseInput,
  type ExpenseList,
  type ExpenseOptionDto,
  type ExpenseOptionInput,
  type ExpenseOptionUpdate,
  type ExpenseSummary,
  type ExpenseUpdate,
  ExpenseFilterSchema,
  ExpenseInputSchema,
  ExpenseUpdateSchema,
  type ExpenseOptionField,
  type ExpenseMarkPaid,
  ExpenseMarkPaidSchema,
} from '@dd/shared';
import { type Expense, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AppError } from '../../common/app-error';
import { logger } from '../../common/logger';
import { PRISMA, type Db } from '../../db/prisma.module';
import { STORAGE, type Storage } from '../../infra/storage/storage';
import { AuditService } from '../audit/audit.service';
import { parseExpenseCsv, summarise, toCsv, type CsvExpense } from './expenses.logic';

const PERMISSION = 'expenses.manage';
const GRANT_TO_ROLES = ['SUPER_ADMIN', 'ADMIN', 'FINANCE'];
const TRACKED: (keyof Expense)[] = [
  'date',
  'category',
  'item',
  'vendor',
  'amountMinor',
  'currency',
  'paidBy',
  'paymentMode',
  'status',
  'dueDate',
  'paidAt',
  'reimbursable',
  'notes',
  'settledAt',
];

/** A PAID expense needs a payer; a PENDING one must not have one yet. */
export function checkStatus(status: 'PENDING' | 'PAID', paidBy: string | null | undefined): void {
  if (status === 'PAID' && !paidBy)
    throw new AppError('VALIDATION_FAILED', 'Choose who paid, or mark the expense as pending');
  if (status === 'PENDING' && paidBy)
    throw new AppError('VALIDATION_FAILED', 'A pending expense has no payer yet; use "Mark as paid"');
}

const dateOnly = (s: string) => new Date(`${s}T00:00:00.000Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);
const cmp = (v: unknown) => (v instanceof Date ? v.toISOString() : (v ?? null));

export function diffExpense(before: Partial<Expense>, after: Partial<Expense>) {
  const changes: { field: string; from: unknown; to: unknown }[] = [];
  for (const k of TRACKED) {
    if (!(k in after)) continue;
    const from = cmp(before[k]);
    const to = cmp(after[k]);
    if (from !== to) changes.push({ field: k, from, to });
  }
  return changes;
}

function toDto(e: Expense): ExpenseDto {
  return {
    id: e.id,
    date: iso(e.date),
    category: e.category,
    item: e.item,
    vendor: e.vendor,
    amountMinor: e.amountMinor,
    currency: e.currency,
    paidBy: e.paidBy,
    paymentMode: e.paymentMode,
    status: e.status,
    dueDate: e.dueDate ? iso(e.dueDate) : null,
    paidAt: e.paidAt?.toISOString() ?? null,
    reimbursable: e.reimbursable,
    settledAt: e.settledAt?.toISOString() ?? null,
    settledNote: e.settledNote,
    notes: e.notes,
    receipt: e.receiptKey
      ? { name: e.receiptName ?? 'receipt', contentType: e.receiptType, size: e.receiptSize }
      : null,
    source: e.source,
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}

@Injectable()
export class ExpensesService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    private readonly audit: AuditService,
  ) {}

  /**
   * Idempotent bootstrap so the feature works without re-running the full
   * seed: the permission + module rows, role grants, and default dropdown
   * options (only for a field that has none yet, so admin deletions stick).
   */
  async onModuleInit(): Promise<void> {
    try {
      await this.ensureBootstrap();
    } catch (e) {
      logger().warn(`expenses bootstrap skipped: ${(e as Error).message}`, 'ExpensesService');
    }
  }

  async ensureBootstrap(): Promise<void> {
    await this.prisma.module.upsert({
      where: { code: 'expenses' },
      update: {},
      create: { code: 'expenses', name: 'Expenses (founders ledger)', core: true, phase: 'MVP', dependsOn: [] },
    });
    const perm = await this.prisma.permission.upsert({
      where: { code: PERMISSION },
      update: {},
      create: {
        code: PERMISSION,
        description: 'Record, edit, settle, import and export company expenses',
        moduleCode: 'expenses',
      },
    });
    const roles = await this.prisma.role.findMany({ where: { code: { in: GRANT_TO_ROLES } } });
    if (roles.length)
      await this.prisma.rolePermission.createMany({
        data: roles.map((r) => ({ roleId: r.id, permissionId: perm.id })),
        skipDuplicates: true,
      });
    const existing = await this.prisma.expenseOption.groupBy({ by: ['field'], _count: true });
    const seeded = new Set(existing.map((e) => e.field));
    const fresh = EXPENSE_OPTION_SEEDS.filter((s) => !seeded.has(s.field));
    if (fresh.length)
      await this.prisma.expenseOption.createMany({
        data: fresh.map((s, i) => ({
          field: s.field,
          label: s.label,
          isCompany: s.isCompany ?? false,
          shareBps: s.shareBps ?? 0,
          sortOrder: (i + 1) * 10,
        })),
        skipDuplicates: true,
      });
  }

  // ── Queries ────────────────────────────────────────────────────────

  /** One WHERE for list, summary and export (the earlier app: they must agree exactly). */
  private where(f: ReturnType<typeof ExpenseFilterSchema.parse>): Prisma.ExpenseWhereInput {
    const w: Prisma.ExpenseWhereInput = { deletedAt: null };
    if (f.from || f.to)
      w.date = { ...(f.from && { gte: dateOnly(f.from) }), ...(f.to && { lte: dateOnly(f.to) }) };
    if (f.category) w.category = f.category;
    if (f.paidBy) w.paidBy = f.paidBy;
    if (f.paymentMode) w.paymentMode = f.paymentMode;
    if (f.currency) w.currency = f.currency.toUpperCase();
    if (f.status) w.status = f.status;
    if (f.reimbursable !== undefined) w.reimbursable = f.reimbursable;
    if (f.settled !== undefined) w.settledAt = f.settled ? { not: null } : null;
    if (f.q)
      w.OR = (['item', 'vendor', 'notes', 'category'] as const).map((k) => ({
        [k]: { contains: f.q, mode: 'insensitive' },
      }));
    return w;
  }

  async list(raw: ExpenseFilter): Promise<ExpenseList> {
    const f = ExpenseFilterSchema.parse(raw);
    const where = this.where(f);
    const [rows, total, sums] = await Promise.all([
      this.prisma.expense.findMany({
        where,
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        skip: (f.page - 1) * f.pageSize,
        take: f.pageSize,
      }),
      this.prisma.expense.count({ where }),
      this.prisma.expense.groupBy({ by: ['currency'], where, _sum: { amountMinor: true } }),
    ]);
    return {
      items: rows.map(toDto),
      total,
      page: f.page,
      pageSize: f.pageSize,
      totals: sums.map((s) => ({ currency: s.currency, amountMinor: s._sum.amountMinor ?? 0 })),
    };
  }

  async summary(raw: ExpenseFilter): Promise<ExpenseSummary> {
    const f = ExpenseFilterSchema.parse(raw);
    const base = this.where({ ...f, currency: undefined });
    const currencies = (
      await this.prisma.expense.groupBy({ by: ['currency'], where: base, orderBy: { currency: 'asc' } })
    ).map((c) => c.currency);
    const currency = (f.currency ?? (currencies.includes('INR') ? 'INR' : currencies[0]) ?? 'INR').toUpperCase();
    const [rows, payers] = await Promise.all([
      this.prisma.expense.findMany({
        where: { ...base, currency },
        select: {
          date: true,
          category: true,
          paidBy: true,
          status: true,
          amountMinor: true,
          reimbursable: true,
          settledAt: true,
        },
      }),
      this.prisma.expenseOption.findMany({ where: { field: 'PAID_BY' }, orderBy: { sortOrder: 'asc' } }),
    ]);
    const ledger = rows.map((r) => ({
      date: iso(r.date),
      category: r.category,
      paidBy: r.paidBy,
      status: r.status,
      amountMinor: r.amountMinor,
      reimbursable: r.reimbursable,
      settled: r.settledAt !== null,
    }));
    // Inactive partners still keep their share of past costs.
    return {
      ...summarise(
        ledger,
        payers.map((p) => ({ label: p.label, isCompany: p.isCompany, shareBps: p.shareBps })),
        currency,
      ),
      currencies,
    };
  }

  async get(id: string) {
    const e = await this.prisma.expense.findFirst({
      where: { id, deletedAt: null },
      include: { editHistory: { orderBy: { createdAt: 'desc' }, take: 100 } },
    });
    if (!e) throw new AppError('NOT_FOUND', 'Expense not found');
    return {
      ...toDto(e),
      history: e.editHistory.map((h) => ({
        id: h.id,
        editType: h.editType,
        actorName: h.actorName,
        changes: h.changes,
        note: h.note,
        createdAt: h.createdAt.toISOString(),
      })),
    };
  }

  // ── Writes ─────────────────────────────────────────────────────────

  private async actorName(userId: string | null): Promise<string | null> {
    if (!userId) return null;
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
    return u?.name ?? null;
  }

  async create(userId: string, input: ExpenseInput): Promise<ExpenseDto> {
    const d = ExpenseInputSchema.parse(input);
    checkStatus(d.status, d.paidBy);
    const actorName = await this.actorName(userId);
    const e = await this.prisma.$transaction(async (tx) => {
      const row = await tx.expense.create({
        data: {
          date: dateOnly(d.date),
          category: d.category,
          item: d.item,
          vendor: d.vendor || null,
          amountMinor: d.amountMinor,
          currency: d.currency,
          paidBy: d.paidBy || null,
          paymentMode: d.paymentMode || null,
          status: d.status,
          dueDate: d.dueDate ? dateOnly(d.dueDate) : null,
          paidAt: d.status === 'PAID' ? new Date() : null,
          reimbursable: d.reimbursable,
          notes: d.notes || null,
          createdById: userId,
          updatedById: userId,
        },
      });
      await tx.expenseEditHistory.create({
        data: {
          expenseId: row.id,
          actorId: userId,
          actorName,
          editType: 'CREATED',
          changes: diffExpense({}, row) as Prisma.InputJsonValue,
        },
      });
      await this.audit.record(
        { action: 'expense.create', entityType: 'Expense', entityId: row.id, actorUserId: userId, after: row },
        tx,
      );
      return row;
    });
    return toDto(e);
  }

  async update(userId: string, id: string, input: ExpenseUpdate): Promise<ExpenseDto> {
    const d = ExpenseUpdateSchema.parse(input);
    const before = await this.prisma.expense.findFirst({ where: { id, deletedAt: null } });
    if (!before) throw new AppError('NOT_FOUND', 'Expense not found');
    const status = d.status ?? before.status;
    const paidBy = d.paidBy !== undefined ? d.paidBy || null : status === 'PENDING' ? null : before.paidBy;
    checkStatus(status, paidBy);
    const data: Prisma.ExpenseUpdateInput = {
      ...(d.date !== undefined && { date: dateOnly(d.date) }),
      ...(d.category !== undefined && { category: d.category }),
      ...(d.item !== undefined && { item: d.item }),
      ...(d.vendor !== undefined && { vendor: d.vendor || null }),
      ...(d.amountMinor !== undefined && { amountMinor: d.amountMinor }),
      ...(d.currency !== undefined && { currency: d.currency }),
      paidBy,
      status,
      ...(status !== before.status && { paidAt: status === 'PAID' ? new Date() : null }),
      ...(d.dueDate !== undefined && { dueDate: d.dueDate ? dateOnly(d.dueDate) : null }),
      ...(d.paymentMode !== undefined && { paymentMode: d.paymentMode || null }),
      ...(d.reimbursable !== undefined && { reimbursable: d.reimbursable }),
      ...(d.notes !== undefined && { notes: d.notes || null }),
      updatedById: userId,
    };
    const actorName = await this.actorName(userId);
    const e = await this.prisma.$transaction(async (tx) => {
      const after = await tx.expense.update({ where: { id }, data });
      const changes = diffExpense(before, after);
      if (changes.length) {
        await tx.expenseEditHistory.create({
          data: { expenseId: id, actorId: userId, actorName, editType: 'UPDATED', changes: changes as Prisma.InputJsonValue },
        });
        await this.audit.record(
          { action: 'expense.update', entityType: 'Expense', entityId: id, actorUserId: userId, before, after },
          tx,
        );
      }
      return after;
    });
    return toDto(e);
  }

  async remove(userId: string, id: string): Promise<void> {
    const before = await this.prisma.expense.findFirst({ where: { id, deletedAt: null } });
    if (!before) throw new AppError('NOT_FOUND', 'Expense not found');
    const actorName = await this.actorName(userId);
    await this.prisma.$transaction(async (tx) => {
      await tx.expense.update({ where: { id }, data: { deletedAt: new Date(), updatedById: userId } });
      await tx.expenseEditHistory.create({
        data: { expenseId: id, actorId: userId, actorName, editType: 'DELETED', changes: [] },
      });
      await this.audit.record(
        { action: 'expense.delete', entityType: 'Expense', entityId: id, actorUserId: userId, before },
        tx,
      );
    });
  }

  /** Mark rows reimbursed (or undo). Only reimbursable rows can be settled. */
  async settle(userId: string, ids: string[], settled: boolean, note?: string): Promise<{ updated: number }> {
    const rows = await this.prisma.expense.findMany({
      where: { id: { in: ids }, deletedAt: null, reimbursable: true, status: 'PAID' },
    });
    const actorName = await this.actorName(userId);
    const at = settled ? new Date() : null;
    await this.prisma.$transaction(async (tx) => {
      for (const r of rows) {
        if ((r.settledAt !== null) === settled) continue;
        await tx.expense.update({
          where: { id: r.id },
          data: { settledAt: at, settledNote: settled ? (note ?? null) : null, updatedById: userId },
        });
        await tx.expenseEditHistory.create({
          data: {
            expenseId: r.id,
            actorId: userId,
            actorName,
            editType: settled ? 'SETTLED' : 'UNSETTLED',
            changes: [{ field: 'settledAt', from: cmp(r.settledAt), to: cmp(at) }] as Prisma.InputJsonValue,
            note: note ?? null,
          },
        });
      }
      await this.audit.record(
        { action: settled ? 'expense.settle' : 'expense.unsettle', entityType: 'Expense', actorUserId: userId, after: { ids: rows.map((r) => r.id), note } },
        tx,
      );
    });
    return { updated: rows.filter((r) => (r.settledAt !== null) !== settled).length };
  }

  /** A PENDING (committed) expense was paid: record who paid, how, when and the final amount. */
  async markPaid(userId: string, id: string, input: ExpenseMarkPaid): Promise<ExpenseDto> {
    const d = ExpenseMarkPaidSchema.parse(input);
    const before = await this.mustExist(id);
    if (before.status === 'PAID') throw new AppError('CONFLICT', 'This expense is already paid');
    const paidOn = d.paidOn ?? iso(new Date());
    const actorName = await this.actorName(userId);
    const e = await this.prisma.$transaction(async (tx) => {
      const after = await tx.expense.update({
        where: { id },
        data: {
          status: 'PAID',
          paidBy: d.paidBy,
          paymentMode: d.paymentMode || null,
          paidAt: dateOnly(paidOn),
          date: dateOnly(paidOn),
          ...(d.amountMinor !== undefined && { amountMinor: d.amountMinor }),
          ...(d.reimbursable !== undefined && { reimbursable: d.reimbursable }),
          updatedById: userId,
        },
      });
      await tx.expenseEditHistory.create({
        data: {
          expenseId: id,
          actorId: userId,
          actorName,
          editType: 'PAID',
          changes: diffExpense(before, after) as Prisma.InputJsonValue,
          note: d.note ?? null,
        },
      });
      await this.audit.record(
        { action: 'expense.mark_paid', entityType: 'Expense', entityId: id, actorUserId: userId, before, after },
        tx,
      );
      return after;
    });
    return toDto(e);
  }

  // ── CSV ────────────────────────────────────────────────────────────

  async exportCsv(raw: ExpenseFilter): Promise<string> {
    const f = ExpenseFilterSchema.parse(raw);
    const rows = await this.prisma.expense.findMany({
      where: this.where(f),
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
      take: 50_000,
    });
    return toCsv(
      rows.map(
        (r): CsvExpense => ({
          date: iso(r.date),
          category: r.category,
          item: r.item,
          vendor: r.vendor,
          amountMinor: r.amountMinor,
          currency: r.currency,
          paidBy: r.paidBy,
          paymentMode: r.paymentMode,
          reimbursable: r.reimbursable,
          notes: r.notes,
          status: r.status,
          dueDate: r.dueDate ? iso(r.dueDate) : null,
          settledAt: r.settledAt?.toISOString() ?? null,
        }),
      ),
    );
  }

  /**
   * Import a CSV. Idempotent: each row's importKey (date/item/amount/payer/
   * vendor hash) is unique, so re-importing the same file creates nothing.
   * Unknown category / payer / payment-mode labels become new options.
   */
  async importCsv(userId: string | null, csv: string, dryRun = false): Promise<ExpenseImportResult> {
    const parsed = parseExpenseCsv(csv);
    const existing = new Set(
      (
        await this.prisma.expense.findMany({
          where: { importKey: { in: parsed.rows.map((r) => r.importKey) } },
          select: { importKey: true },
        })
      ).map((e) => e.importKey),
    );
    const todo = parsed.rows.filter((r) => !existing.has(r.importKey));
    const options = await this.prisma.expenseOption.findMany({ select: { field: true, label: true } });
    const known = new Set(options.map((o) => `${o.field}:${o.label.toLowerCase()}`));
    const newOptions: { field: ExpenseOptionField; label: string }[] = [];
    const want = (field: ExpenseOptionField, label: string | null) => {
      if (!label) return;
      const k = `${field}:${label.toLowerCase()}`;
      if (known.has(k)) return;
      known.add(k);
      newOptions.push({ field, label });
    };
    for (const r of todo) {
      want('CATEGORY', r.category);
      want('PAID_BY', r.paidBy);
      want('PAYMENT_MODE', r.paymentMode);
    }
    const result = { created: todo.length, skipped: parsed.rows.length - todo.length, errors: parsed.errors, newOptions };
    if (dryRun || (!todo.length && !newOptions.length)) return result;
    const actorName = await this.actorName(userId);
    await this.prisma.$transaction(async (tx) => {
      if (newOptions.length)
        await tx.expenseOption.createMany({
          data: newOptions.map((o) => ({ ...o, sortOrder: 1000 })),
          skipDuplicates: true,
        });
      for (const r of todo) {
        const row = await tx.expense.create({
          data: {
            date: dateOnly(r.date),
            category: r.category,
            item: r.item,
            vendor: r.vendor,
            amountMinor: r.amountMinor,
            currency: r.currency,
            paidBy: r.paidBy,
            paymentMode: r.paymentMode,
            status: r.status,
            dueDate: r.dueDate ? dateOnly(r.dueDate) : null,
            paidAt: r.status === 'PAID' ? dateOnly(r.date) : null,
            reimbursable: r.reimbursable,
            notes: r.notes,
            settledAt: r.settledAt ? dateOnly(r.settledAt) : null,
            source: 'CSV',
            importKey: r.importKey,
            createdById: userId,
            updatedById: userId,
          },
        });
        await tx.expenseEditHistory.create({
          data: {
            expenseId: row.id,
            actorId: userId,
            actorName,
            editType: 'CREATED',
            changes: diffExpense({}, row) as Prisma.InputJsonValue,
            note: `CSV import, line ${r.line}`,
          },
        });
      }
      await this.audit.record(
        { action: 'expense.import', entityType: 'Expense', actorUserId: userId, after: { created: todo.length, skipped: result.skipped } },
        tx,
      );
    });
    return result;
  }

  // ── Options (admin-editable dropdowns) ─────────────────────────────

  async options(): Promise<ExpenseOptionDto[]> {
    const rows = await this.prisma.expenseOption.findMany({
      orderBy: [{ field: 'asc' }, { sortOrder: 'asc' }, { label: 'asc' }],
    });
    return rows.map(({ createdAt: _c, updatedAt: _u, ...o }) => o);
  }

  async createOption(userId: string, input: ExpenseOptionInput): Promise<ExpenseOptionDto> {
    const dup = await this.prisma.expenseOption.findUnique({
      where: { field_label: { field: input.field, label: input.label.trim() } },
    });
    if (dup) throw new AppError('CONFLICT', `"${input.label}" already exists`);
    const o = await this.prisma.expenseOption.create({
      data: {
        field: input.field,
        label: input.label.trim(),
        isActive: input.isActive ?? true,
        sortOrder: input.sortOrder ?? 500,
        isCompany: input.field === 'PAID_BY' ? (input.isCompany ?? false) : false,
        shareBps: input.field === 'PAID_BY' ? (input.shareBps ?? 0) : 0,
      },
    });
    await this.audit.record({ action: 'expense.option.create', entityType: 'ExpenseOption', entityId: o.id, actorUserId: userId, after: o });
    const { createdAt: _c, updatedAt: _u, ...dto } = o;
    return dto;
  }

  /**
   * Renaming an option also renames it on every expense that uses it, so
   * filters and totals keep matching (labels are stored, not ids).
   */
  async updateOption(userId: string, id: string, input: ExpenseOptionUpdate): Promise<ExpenseOptionDto> {
    const before = await this.prisma.expenseOption.findUnique({ where: { id } });
    if (!before) throw new AppError('NOT_FOUND', 'Option not found');
    const label = input.label?.trim();
    const column = ({ CATEGORY: 'category', PAID_BY: 'paidBy', PAYMENT_MODE: 'paymentMode', VENDOR: 'vendor' } as const)[
      before.field
    ];
    const o = await this.prisma.$transaction(async (tx) => {
      const after = await tx.expenseOption.update({
        where: { id },
        data: {
          ...(label !== undefined && { label }),
          ...(input.isActive !== undefined && { isActive: input.isActive }),
          ...(input.sortOrder !== undefined && { sortOrder: input.sortOrder }),
          ...(before.field === 'PAID_BY' && input.isCompany !== undefined && { isCompany: input.isCompany }),
          ...(before.field === 'PAID_BY' && input.shareBps !== undefined && { shareBps: input.shareBps }),
        },
      });
      if (label && label !== before.label)
        await tx.expense.updateMany({ where: { [column]: before.label }, data: { [column]: label } });
      await this.audit.record(
        { action: 'expense.option.update', entityType: 'ExpenseOption', entityId: id, actorUserId: userId, before, after },
        tx,
      );
      return after;
    });
    const { createdAt: _c, updatedAt: _u, ...dto } = o;
    return dto;
  }

  /** Delete only if unused; otherwise deactivate (the earlier app rule: never orphan history). */
  async deleteOption(userId: string, id: string): Promise<{ deleted: boolean; deactivated: boolean }> {
    const o = await this.prisma.expenseOption.findUnique({ where: { id } });
    if (!o) throw new AppError('NOT_FOUND', 'Option not found');
    const column = ({ CATEGORY: 'category', PAID_BY: 'paidBy', PAYMENT_MODE: 'paymentMode', VENDOR: 'vendor' } as const)[o.field];
    const used = await this.prisma.expense.count({ where: { [column]: o.label, deletedAt: null } });
    if (used) {
      await this.prisma.expenseOption.update({ where: { id }, data: { isActive: false } });
    } else {
      await this.prisma.expenseOption.delete({ where: { id } });
    }
    await this.audit.record({ action: 'expense.option.delete', entityType: 'ExpenseOption', entityId: id, actorUserId: userId, before: o });
    return { deleted: !used, deactivated: used > 0 };
  }

  // ── Receipts ───────────────────────────────────────────────────────

  async presignReceipt(id: string, fileName: string, contentType: string) {
    await this.mustExist(id);
    const safe = fileName.replace(/[^\w.-]+/g, '_').slice(-120);
    const key = `expenses/${id}/${randomUUID()}-${safe}`;
    const url = await this.storage.presignPut({ key, contentType, expiresInSeconds: 15 * 60 });
    return { key, url, method: 'PUT' as const, headers: { 'Content-Type': contentType } };
  }

  async confirmReceipt(userId: string, id: string, key: string, fileName: string, contentType?: string) {
    const before = await this.mustExist(id);
    if (!key.startsWith(`expenses/${id}/`)) throw new AppError('VALIDATION_FAILED', 'Receipt key does not belong to this expense');
    const head = await this.storage.head(key);
    if (!head) throw new AppError('VALIDATION_FAILED', 'Upload not found; PUT the file to the presigned URL first');
    const actorName = await this.actorName(userId);
    const e = await this.prisma.$transaction(async (tx) => {
      const after = await tx.expense.update({
        where: { id },
        data: {
          receiptKey: key,
          receiptName: fileName,
          receiptType: contentType ?? head.contentType ?? null,
          receiptSize: head.sizeBytes,
          updatedById: userId,
        },
      });
      await tx.expenseEditHistory.create({
        data: {
          expenseId: id,
          actorId: userId,
          actorName,
          editType: 'UPDATED',
          changes: [{ field: 'receipt', from: before.receiptName, to: fileName }],
        },
      });
      return after;
    });
    if (before.receiptKey && before.receiptKey !== key)
      await this.storage.delete(before.receiptKey).catch(() => undefined);
    return toDto(e);
  }

  async receiptLink(id: string): Promise<{ url: string }> {
    const e = await this.mustExist(id);
    if (!e.receiptKey) throw new AppError('NOT_FOUND', 'No receipt attached');
    const url = await this.storage.presignGet({
      key: e.receiptKey,
      expiresInSeconds: 10 * 60,
      downloadFileName: e.receiptName ?? undefined,
    });
    return { url };
  }

  private async mustExist(id: string): Promise<Expense> {
    const e = await this.prisma.expense.findFirst({ where: { id, deletedAt: null } });
    if (!e) throw new AppError('NOT_FOUND', 'Expense not found');
    return e;
  }
}
