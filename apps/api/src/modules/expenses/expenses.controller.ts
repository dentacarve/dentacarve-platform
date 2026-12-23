import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  type ExpenseFilter,
  ExpenseFilterSchema,
  ExpenseImportResultSchema,
  ExpenseImportSchema,
  type ExpenseInput,
  ExpenseInputSchema,
  ExpenseListSchema,
  ExpenseDtoSchema,
  type ExpenseMarkPaid,
  ExpenseMarkPaidSchema,
  type ExpenseOptionInput,
  ExpenseOptionDtoSchema,
  ExpenseOptionInputSchema,
  type ExpenseOptionUpdate,
  ExpenseOptionUpdateSchema,
  ExpenseReceiptConfirmSchema,
  ExpenseReceiptPresignSchema,
  ExpenseSettleSchema,
  ExpenseSummarySchema,
  type ExpenseUpdate,
  ExpenseUpdateSchema,
} from '@dd/shared';
import { type z } from 'zod';
import {
  ApiAuth,
  type AuthContext,
  CurrentAuth,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodQuery, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { ExpensesService } from './expenses.service';

const P = 'expenses.manage';

/** Founders' expense ledger (admin). Every route needs expenses.manage (platform staff). */
@ApiTags('admin-expenses')
@ApiAuth()
@Controller('admin/expenses')
export class ExpensesController {
  constructor(private readonly expenses: ExpensesService) {}

  @Get()
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'List expenses (filters; totals over every matching row)' })
  @ApiZodQuery(ExpenseFilterSchema)
  @ApiZodResponse(ExpenseListSchema)
  list(@Query(new ZodPipe(ExpenseFilterSchema)) q: ExpenseFilter) {
    return this.expenses.list(q);
  }

  @Get('summary')
  @RequirePermission(P, 'platform')
  @ApiOperation({
    summary: 'Paid vs pending totals, by category / month / person, owed-by-company, partner settle-up',
  })
  @ApiZodQuery(ExpenseFilterSchema)
  @ApiZodResponse(ExpenseSummarySchema)
  summary(@Query(new ZodPipe(ExpenseFilterSchema)) q: ExpenseFilter) {
    return this.expenses.summary(q);
  }

  @Get('export.csv')
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'CSV export (same filters; same columns the import accepts)' })
  @ApiProduces('text/csv')
  async export(@Query(new ZodPipe(ExpenseFilterSchema)) q: ExpenseFilter) {
    const csv = await this.expenses.exportCsv(q);
    const stamp = new Date().toISOString().slice(0, 10);
    return new StreamableFile(Buffer.from(`\uFEFF${csv}`, 'utf8'), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="dentacarve-expenses-${stamp}.csv"`,
    });
  }

  @Post('import')
  @HttpCode(200)
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Import a CSV (idempotent; dryRun to preview)' })
  @ApiZodBody(ExpenseImportSchema)
  @ApiZodResponse(ExpenseImportResultSchema)
  import(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(ExpenseImportSchema)) body: z.output<typeof ExpenseImportSchema>,
  ) {
    return this.expenses.importCsv(auth.userId, body.csv, body.dryRun);
  }

  @Post('settle')
  @HttpCode(200)
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Mark reimbursable expenses as paid back (or undo)' })
  @ApiZodBody(ExpenseSettleSchema)
  settle(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(ExpenseSettleSchema)) body: z.output<typeof ExpenseSettleSchema>,
  ) {
    return this.expenses.settle(auth.userId, body.ids, body.settled, body.note);
  }

  // ── Options ──────────────────────────────────────────────────────
  @Get('options')
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Dropdown options: categories, payers (share %), payment modes, vendors' })
  @ApiZodResponse(ExpenseOptionDtoSchema.array())
  options() {
    return this.expenses.options();
  }

  @Post('options')
  @RequirePermission(P, 'platform')
  @ApiZodBody(ExpenseOptionInputSchema)
  @ApiZodResponse(ExpenseOptionDtoSchema)
  createOption(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(ExpenseOptionInputSchema)) body: ExpenseOptionInput,
  ) {
    return this.expenses.createOption(auth.userId, body);
  }

  @Put('options/:optionId')
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Edit an option (a rename also renames it on past expenses)' })
  @ApiZodBody(ExpenseOptionUpdateSchema)
  @ApiZodResponse(ExpenseOptionDtoSchema)
  updateOption(
    @CurrentAuth() auth: AuthContext,
    @Param('optionId') optionId: string,
    @Body(new ZodPipe(ExpenseOptionUpdateSchema)) body: ExpenseOptionUpdate,
  ) {
    return this.expenses.updateOption(auth.userId, optionId, body);
  }

  @Delete('options/:optionId')
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Delete an unused option; a used one is deactivated instead' })
  deleteOption(@CurrentAuth() auth: AuthContext, @Param('optionId') optionId: string) {
    return this.expenses.deleteOption(auth.userId, optionId);
  }

  // ── Single expense ───────────────────────────────────────────────
  @Post()
  @RequirePermission(P, 'platform')
  @ApiZodBody(ExpenseInputSchema)
  @ApiZodResponse(ExpenseDtoSchema)
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(ExpenseInputSchema)) body: ExpenseInput,
  ) {
    return this.expenses.create(auth.userId, body);
  }

  @Get(':expenseId')
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'One expense with its edit history' })
  get(@Param('expenseId') id: string) {
    return this.expenses.get(id);
  }

  @Put(':expenseId')
  @RequirePermission(P, 'platform')
  @ApiZodBody(ExpenseUpdateSchema)
  @ApiZodResponse(ExpenseDtoSchema)
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('expenseId') id: string,
    @Body(new ZodPipe(ExpenseUpdateSchema)) body: ExpenseUpdate,
  ) {
    return this.expenses.update(auth.userId, id, body);
  }

  @Post(':expenseId/mark-paid')
  @HttpCode(200)
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'A pending (committed) expense was paid: who paid, how, when, final amount' })
  @ApiZodBody(ExpenseMarkPaidSchema)
  @ApiZodResponse(ExpenseDtoSchema)
  markPaid(
    @CurrentAuth() auth: AuthContext,
    @Param('expenseId') id: string,
    @Body(new ZodPipe(ExpenseMarkPaidSchema)) body: ExpenseMarkPaid,
  ) {
    return this.expenses.markPaid(auth.userId, id, body);
  }

  @Delete(':expenseId')
  @HttpCode(204)
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Delete (soft; the edit history is kept)' })
  async remove(@CurrentAuth() auth: AuthContext, @Param('expenseId') id: string) {
    await this.expenses.remove(auth.userId, id);
  }

  @Post(':expenseId/receipt/presign')
  @HttpCode(200)
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Presigned PUT for a receipt (then POST …/receipt to attach)' })
  @ApiZodBody(ExpenseReceiptPresignSchema)
  presign(
    @Param('expenseId') id: string,
    @Body(new ZodPipe(ExpenseReceiptPresignSchema))
    body: z.output<typeof ExpenseReceiptPresignSchema>,
  ) {
    return this.expenses.presignReceipt(id, body.fileName, body.contentType);
  }

  @Post(':expenseId/receipt')
  @HttpCode(200)
  @RequirePermission(P, 'platform')
  @ApiZodBody(ExpenseReceiptConfirmSchema)
  @ApiZodResponse(ExpenseDtoSchema)
  confirmReceipt(
    @CurrentAuth() auth: AuthContext,
    @Param('expenseId') id: string,
    @Body(new ZodPipe(ExpenseReceiptConfirmSchema))
    body: z.output<typeof ExpenseReceiptConfirmSchema>,
  ) {
    return this.expenses.confirmReceipt(auth.userId, id, body.key, body.fileName, body.contentType);
  }

  @Get(':expenseId/receipt')
  @RequirePermission(P, 'platform')
  @ApiOperation({ summary: 'Short-lived signed link to the receipt' })
  receipt(@Param('expenseId') id: string) {
    return this.expenses.receiptLink(id);
  }
}
