import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CaseFileDtoSchema,
  CompleteUploadRequestSchema,
  type CompleteUploadRequest,
  DownloadLinkResponseSchema,
  IntakeLimitsSchema,
  PresignUploadRequestSchema,
  type PresignUploadRequest,
  PresignUploadResponseSchema,
} from '@dd/shared';
import { z } from 'zod';
import {
  type AccessContext,
  ApiAuth,
  type AuthContext,
  CurrentAccess,
  CurrentAuth,
  PhiAccess,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { FilesService } from './files.service';

const PartsBody = z.object({ partNumbers: z.array(z.number().int().min(1)).min(1).max(1000) });
const CompleteBody = CompleteUploadRequestSchema.omit({ fileId: true }).extend({
  fileId: z.string().optional(),
});
const PartsResponse = z.object({
  parts: z.array(z.object({ partNumber: z.number().int(), url: z.string().url() })),
  expiresAt: z.string(),
});

@ApiTags('files')
@ApiAuth()
@Controller('files')
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Get('intake-limits')
  @ApiOperation({
    summary: 'New-case upload limits (scan / other attachments / voice note), from files.intake',
    description:
      'Any signed-in user. Sizes are already capped by files.rules.maxFileBytes; the apps fall back to the shared defaults when offline.',
  })
  @ApiZodResponse(IntakeLimitsSchema)
  intakeLimits() {
    return this.files.intakeLimits();
  }

  @Post(['presign', 'uploads'])
  @RequirePermission(['file.upload', 'case.design'], 'case')
  @ApiOperation({
    summary:
      'Start an upload: validates type (STL/PLY/OBJ/ZIP/DCM/JPG/PNG/PDF) and size, returns presigned part URLs',
    description:
      'PUT each part to its URL, keep the ETag response headers, then call /complete. Local dev URLs point at this API.',
  })
  @ApiZodBody(PresignUploadRequestSchema)
  @ApiZodResponse(PresignUploadResponseSchema)
  presign(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Body(new ZodPipe(PresignUploadRequestSchema)) body: PresignUploadRequest,
  ) {
    return this.files.presign(auth.userId, access, body);
  }

  @Post('uploads/:fileId/parts')
  @HttpCode(200)
  @RequirePermission(['file.upload', 'case.design'], 'file')
  @ApiOperation({ summary: 'Re-sign parts (resume after a network drop or URL expiry)' })
  @ApiZodBody(PartsBody)
  @ApiZodResponse(PartsResponse)
  parts(
    @Param('fileId') fileId: string,
    @Body(new ZodPipe(PartsBody)) body: z.infer<typeof PartsBody>,
  ) {
    return this.files.presignParts(fileId, body.partNumbers);
  }

  @Post(['uploads/:fileId/complete', ':fileId/complete'])
  @HttpCode(200)
  @RequirePermission(['file.upload', 'case.design'], 'file')
  @ApiOperation({ summary: 'Finish the upload: verifies size and SHA-256, returns the case file' })
  @ApiZodBody(CompleteBody)
  @ApiZodResponse(CaseFileDtoSchema)
  complete(
    @CurrentAuth() auth: AuthContext,
    @Param('fileId') fileId: string,
    @Body(new ZodPipe(CompleteBody)) body: z.infer<typeof CompleteBody>,
  ) {
    return this.files.complete(auth.userId, fileId, { ...body, fileId } as CompleteUploadRequest);
  }

  @Delete('uploads/:fileId')
  @HttpCode(204)
  @RequirePermission(['file.upload', 'case.design'], 'file')
  @ApiOperation({ summary: 'Abort an unfinished upload' })
  async abort(@CurrentAuth() auth: AuthContext, @Param('fileId') fileId: string): Promise<void> {
    await this.files.abort(auth.userId, fileId);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('file.upload', 'file')
  @ApiOperation({ summary: 'Remove an input file from a draft / on-hold case' })
  async remove(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
  ): Promise<void> {
    await this.files.remove(auth.userId, id, access);
  }

  @Get(':id/download-link')
  @RequirePermission(
    ['case.view', 'case.view.all', 'file.download.input', 'file.download.output'],
    'file',
  )
  @PhiAccess('FILE_LINK')
  @ApiOperation({
    summary: 'Short-lived signed download URL (final design files: 402 until the case is paid)',
  })
  @ApiZodResponse(DownloadLinkResponseSchema)
  downloadGet(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
  ) {
    return this.files.downloadLink(auth.userId, id, access);
  }

  @Post(':id/download-link')
  @HttpCode(200)
  @RequirePermission(
    ['case.view', 'case.view.all', 'file.download.input', 'file.download.output'],
    'file',
  )
  @PhiAccess('FILE_LINK')
  @ApiOperation({ summary: 'Same as GET (kept for the api-client)' })
  @ApiZodResponse(DownloadLinkResponseSchema)
  downloadPost(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
  ) {
    return this.files.downloadLink(auth.userId, id, access);
  }
}
