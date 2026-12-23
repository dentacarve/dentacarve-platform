import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DesignHtmlLinkResponseSchema, DraftHistorySchema } from '@dd/shared';
import {
  type AccessContext,
  ApiAuth,
  type AuthContext,
  CurrentAccess,
  CurrentAuth,
  PhiAccess,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodResponse } from '../../common/openapi';
import { ReviewLoopService } from './review-loop.service';

/** Review loop: draft timeline + the HTML 3D file per draft. */
@ApiTags('cases')
@ApiAuth()
@Controller()
export class ReviewLoopController {
  constructor(private readonly review: ReviewLoopService) {}

  @Get('cases/:id/drafts')
  @RequirePermission(['case.view', 'case.view.all', 'case.design', 'case.qc'], 'case')
  @ApiOperation({
    summary:
      'Draft 1…N timeline: files, designer notes, change requests (categories, comment, attachments), approval',
  })
  @ApiZodResponse(DraftHistorySchema)
  drafts(@CurrentAccess() access: AccessContext, @Param('id') id: string) {
    return this.review.drafts(id, access);
  }

  @Post('cases/:id/design-versions/:versionId/html')
  @HttpCode(200)
  @RequirePermission(['case.view', 'case.view.all', 'case.design', 'case.qc'], 'case')
  @PhiAccess('PREVIEW_VIEW')
  @ApiOperation({
    summary:
      'Signed link to the draft’s HTML 3D file (exocad webview upload, else extracted from the output ZIP, else generated from the protected preview). Allowed while the draft awaits approval; STLs stay locked until paid.',
  })
  @ApiZodResponse(DesignHtmlLinkResponseSchema)
  html(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Param('versionId') versionId: string,
  ) {
    return this.review.htmlLink(auth.userId, id, versionId, access);
  }
}
