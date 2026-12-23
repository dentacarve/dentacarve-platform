import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  CreateReportRunRequestSchema,
  CustomerStatementSchema,
  DesignerStatementSchema,
  ReportFormatSchema,
  ReportQuerySchema,
  ReportResultSchema,
  ReportRunDtoSchema,
  ReportRunListQuerySchema,
  StatementQuerySchema,
} from '@dd/shared';
import { z } from 'zod';
import {
  type AccessContext,
  ApiAuth,
  type AuthContext,
  CurrentAccess,
  CurrentAuth,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodQuery, ApiZodResponse } from '../../common/openapi';
import { RateLimit } from '../../common/throttle';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { ReportsService } from './reports.service';
import { StatementsService } from './statements.service';

const REPORT_PERMS = ['report.view', 'report.finance'];
const ExportQuerySchema = ReportQuerySchema.and(z.object({ format: ReportFormatSchema.default('csv') }));
type ExportQ = z.output<typeof ExportQuerySchema>;
type ReportQ = z.output<typeof ReportQuerySchema>;
type StatementQ = z.output<typeof StatementQuerySchema>;

const file = (body: Buffer, name: string, type: string, disposition: 'inline' | 'attachment' = 'attachment') =>
  new StreamableFile(body, {
    type,
    disposition: `${disposition}; filename="${name.replace(/[^\w.-]+/g, '_')}"`,
  });

@ApiTags('reports')
@ApiAuth()
@Controller('admin')
export class AdminReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly statements: StatementsService,
  ) {}

  @Get('reports')
  @ApiOperation({ summary: 'Reports I can run, plus the sync/background threshold' })
  @RequirePermission(REPORT_PERMS, 'platform')
  definitions(@CurrentAccess() access: AccessContext) {
    return this.reports.definitions(access.permissions);
  }

  @Get('reports/:type')
  @ApiOperation({ summary: 'Run a report on screen (ranges up to reports.config.syncMaxDays)' })
  @RequirePermission(REPORT_PERMS, 'platform')
  @ApiZodQuery(ReportQuerySchema)
  @ApiZodResponse(ReportResultSchema)
  view(
    @CurrentAccess() access: AccessContext,
    @Param('type') type: string,
    @Query(new ZodPipe(ReportQuerySchema)) q: ReportQ,
  ) {
    return this.reports.view(type.toUpperCase(), q, access.permissions);
  }

  @Get('reports/:type/export')
  @ApiOperation({ summary: 'Download a report as CSV or PDF (short ranges; long ones use report-runs)' })
  @RequirePermission(REPORT_PERMS, 'platform')
  @RateLimit({ limit: 30, windowSeconds: 60, by: 'user' })
  @ApiZodQuery(ExportQuerySchema)
  @ApiProduces('text/csv', 'application/pdf')
  @Header('cache-control', 'private, no-store')
  async export(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('type') type: string,
    @Query(new ZodPipe(ExportQuerySchema)) q: ExportQ,
  ) {
    const { format, ...query } = q;
    const f = await this.reports.export(type.toUpperCase(), query, format, access.permissions, auth.userId);
    return file(f.body, f.fileName, f.contentType);
  }

  @Post('report-runs')
  @HttpCode(202)
  @ApiOperation({ summary: 'Generate a report in the background (job queue); emailed when ready' })
  @RequirePermission(REPORT_PERMS, 'platform')
  @RateLimit({ limit: 20, windowSeconds: 60, by: 'user' })
  @ApiZodBody(CreateReportRunRequestSchema)
  @ApiZodResponse(ReportRunDtoSchema)
  createRun(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(CreateReportRunRequestSchema)) body: z.output<typeof CreateReportRunRequestSchema>,
  ) {
    return this.reports.createRun(body, access.permissions, auth.userId);
  }

  @Get('report-runs')
  @ApiOperation({ summary: 'Recent background runs (mine=true for my own)' })
  @RequirePermission(REPORT_PERMS, 'platform')
  @ApiZodQuery(ReportRunListQuerySchema)
  @ApiZodResponse(z.array(ReportRunDtoSchema))
  runs(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Query(new ZodPipe(ReportRunListQuerySchema)) q: z.output<typeof ReportRunListQuerySchema>,
  ) {
    return this.reports.listRuns(auth.userId, access.permissions, q.mine, q.limit);
  }

  @Get('report-runs/:id')
  @ApiOperation({ summary: 'One run, with a short-lived download link when READY' })
  @RequirePermission(REPORT_PERMS, 'platform')
  @ApiZodResponse(ReportRunDtoSchema)
  run(@CurrentAccess() access: AccessContext, @Param('id') id: string) {
    return this.reports.getRun(id, access.permissions);
  }

  @Get('designers/:userId/statement')
  @ApiOperation({ summary: "A designer's monthly earnings statement" })
  @RequirePermission(['designer.manage', 'payment.view', 'report.finance'], 'platform')
  @ApiZodQuery(StatementQuerySchema)
  @ApiZodResponse(DesignerStatementSchema)
  designerStatement(
    @Param('userId') userId: string,
    @Query(new ZodPipe(StatementQuerySchema)) q: StatementQ,
  ) {
    return this.statements.designer(userId, q.month);
  }
}

@ApiTags('reports')
@ApiAuth()
@Controller()
export class StatementsController {
  constructor(private readonly statements: StatementsService) {}

  @Get('statements/monthly')
  @ApiOperation({ summary: "My organisation's monthly statement: cases, spend, credits" })
  @RequirePermission(['payment.view', 'payment.pay'])
  @ApiZodQuery(StatementQuerySchema)
  @ApiZodResponse(CustomerStatementSchema)
  customer(@CurrentAccess() access: AccessContext, @Query(new ZodPipe(StatementQuerySchema)) q: StatementQ) {
    return this.statements.customer(access.orgId!, q.month);
  }

  @Get('statements/monthly/pdf')
  @ApiOperation({ summary: 'Monthly statement PDF' })
  @RequirePermission(['payment.view', 'payment.pay'])
  @ApiZodQuery(StatementQuerySchema)
  @ApiProduces('application/pdf')
  @Header('cache-control', 'private, no-store')
  async customerPdf(@CurrentAccess() access: AccessContext, @Query(new ZodPipe(StatementQuerySchema)) q: StatementQ) {
    const f = await this.statements.customerPdf(access.orgId!, q.month);
    return file(f.body, `${f.fileName}.pdf`, 'application/pdf', 'inline');
  }

  @Get('designer/statement')
  @ApiOperation({ summary: 'My monthly earnings statement' })
  @RequirePermission('case.design', 'platform')
  @ApiZodQuery(StatementQuerySchema)
  @ApiZodResponse(DesignerStatementSchema)
  designer(@CurrentAuth() auth: AuthContext, @Query(new ZodPipe(StatementQuerySchema)) q: StatementQ) {
    return this.statements.designer(auth.userId, q.month);
  }

  @Get('designer/statement/pdf')
  @ApiOperation({ summary: 'My monthly earnings statement (PDF)' })
  @RequirePermission('case.design', 'platform')
  @ApiZodQuery(StatementQuerySchema)
  @ApiProduces('application/pdf')
  @Header('cache-control', 'private, no-store')
  async designerPdf(@CurrentAuth() auth: AuthContext, @Query(new ZodPipe(StatementQuerySchema)) q: StatementQ) {
    const f = await this.statements.designerPdf(auth.userId, q.month);
    return file(f.body, `${f.fileName}.pdf`, 'application/pdf', 'inline');
  }

  @Get('admin/designers/:userId/statement/pdf')
  @ApiOperation({ summary: "A designer's monthly earnings statement (PDF)" })
  @RequirePermission(['designer.manage', 'payment.view', 'report.finance'], 'platform')
  @ApiZodQuery(StatementQuerySchema)
  @ApiProduces('application/pdf')
  @Header('cache-control', 'private, no-store')
  async adminDesignerPdf(@Param('userId') userId: string, @Query(new ZodPipe(StatementQuerySchema)) q: StatementQ) {
    const f = await this.statements.designerPdf(userId, q.month);
    return file(f.body, `${f.fileName}.pdf`, 'application/pdf', 'inline');
  }
}
