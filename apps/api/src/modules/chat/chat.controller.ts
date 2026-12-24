import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AdminChatReviewRequestSchema,
  type AdminChatReviewRequest,
  AdminChatThreadSchema,
  AdminChatThreadSummarySchema,
  AdminChatThreadsQuerySchema,
  type AdminChatThreadsQuery,
  ChatAiClarifyRequestSchema,
  type ChatAiClarifyRequest,
  ChatAiClarifyResponseSchema,
  ChatAiDraftSummaryRequestSchema,
  type ChatAiDraftSummaryRequest,
  ChatAiDraftSummaryResponseSchema,
  ChatAiTranslateRequestSchema,
  type ChatAiTranslateRequest,
  ChatAiTranslateResponseSchema,
  ChatAttachmentLinkSchema,
  ChatAttachmentUploadRequestSchema,
  type ChatAttachmentUploadRequest,
  ChatAttachmentUploadResponseSchema,
  ChatListQuerySchema,
  type ChatListQuery,
  ChatThreadSchema,
  ChatUnreadSchema,
  ReportChatMessageRequestSchema,
  type ReportChatMessageRequest,
  ReportChatMessageResponseSchema,
  SendChatMessageRequestSchema,
  type SendChatMessageRequest,
  SendChatMessageResponseSchema,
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
import { ChatAdminService } from './chat-admin.service';
import { ChatService } from './chat.service';

/** Case org members, the assigned designer / QC (guard checks the assignment), and staff with case.view.all. */
const CHAT_PERMS = ['case.view', 'case.view.all', 'case.design', 'case.qc'];

@ApiTags('chat')
@ApiAuth()
@Controller()
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get('cases/:id/chat')
  @RequirePermission(CHAT_PERMS, 'case')
  @ApiOperation({
    summary:
      'Case chat thread (doctor ↔ design team). Masked text; blocked messages only for their sender. Poll every ~4 s with ?after=',
  })
  @ApiZodQuery(ChatListQuerySchema)
  @ApiZodResponse(ChatThreadSchema)
  thread(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Query(new ZodPipe(ChatListQuerySchema)) q: ChatListQuery,
  ) {
    return this.chat.thread(id, auth.userId, access, q.after);
  }

  @Post('cases/:id/chat')
  @RequirePermission(CHAT_PERMS, 'case')
  @RateLimit({ limit: 30, windowSeconds: 60, by: 'user', bucket: 'chat.send' })
  @ApiOperation({
    summary:
      'Send a chat message. Contact details are masked (WARN) or the message is held back (BREACH). Messages cannot be deleted.',
  })
  @ApiZodBody(SendChatMessageRequestSchema)
  @ApiZodResponse(SendChatMessageResponseSchema)
  send(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(SendChatMessageRequestSchema)) body: SendChatMessageRequest,
  ) {
    return this.chat.send(id, auth.userId, access, body);
  }

  @Post('cases/:id/chat/messages/:messageId/report')
  @HttpCode(200)
  @RequirePermission(CHAT_PERMS, 'case')
  @RateLimit({ limit: 10, windowSeconds: 60, by: 'user', bucket: 'chat.report' })
  @ApiOperation({ summary: "Report the other side's message to the DentaCarve team (once each)" })
  @ApiZodBody(ReportChatMessageRequestSchema)
  @ApiZodResponse(ReportChatMessageResponseSchema)
  report(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Param('messageId') messageId: string,
    @Body(new ZodPipe(ReportChatMessageRequestSchema)) body: ReportChatMessageRequest,
  ) {
    return this.chat.report(id, messageId, auth.userId, access, body);
  }

  @Post('cases/:id/chat/read')
  @HttpCode(200)
  @RequirePermission(CHAT_PERMS, 'case')
  @ApiOperation({ summary: 'Mark the thread read (also clears its chat notifications)' })
  @ApiZodResponse(z.object({ lastReadAt: z.string() }))
  read(@CurrentAuth() auth: AuthContext, @Param('id') id: string) {
    return this.chat.markRead(id, auth.userId);
  }

  @Get('chat/unread')
  @ApiOperation({ summary: "Unread chat messages across the caller's cases" })
  @ApiZodResponse(ChatUnreadSchema)
  unread(@CurrentAuth() auth: AuthContext) {
    return this.chat.unread(auth.userId);
  }

  @Post('cases/:id/chat/attachments')
  @RequirePermission(CHAT_PERMS, 'case')
  @RateLimit({ limit: 20, windowSeconds: 60, by: 'user', bucket: 'chat.attach' })
  @ApiOperation({
    summary: 'Start an image / voice-note attachment: returns a presigned PUT URL (≤ 10 MB)',
  })
  @ApiZodBody(ChatAttachmentUploadRequestSchema)
  @ApiZodResponse(ChatAttachmentUploadResponseSchema)
  attach(
    @CurrentAuth() auth: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(ChatAttachmentUploadRequestSchema)) body: ChatAttachmentUploadRequest,
  ) {
    return this.chat.createAttachment(id, auth.userId, body);
  }

  @Get('chat/attachments/:fileId/link')
  @RequirePermission(CHAT_PERMS, 'file')
  @ApiOperation({ summary: 'Short-lived URL for a chat attachment' })
  @ApiZodResponse(ChatAttachmentLinkSchema)
  link(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('fileId') fileId: string,
  ) {
    return this.chat.attachmentLink(fileId, auth.userId, access);
  }

  @Post('cases/:id/chat/ai/clarify')
  @HttpCode(200)
  @RequirePermission(CHAT_PERMS, 'case')
  @RateLimit({ limit: 20, windowSeconds: 60, by: 'user', bucket: 'chat.ai' })
  @ApiOperation({ summary: "AI: turn the doctor's message into a checklist (design team)" })
  @ApiZodBody(ChatAiClarifyRequestSchema)
  @ApiZodResponse(ChatAiClarifyResponseSchema)
  clarify(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(ChatAiClarifyRequestSchema)) body: ChatAiClarifyRequest,
  ) {
    return this.chat.clarify(id, body.messageId, auth.userId, access);
  }

  @Post('cases/:id/chat/ai/translate')
  @HttpCode(200)
  @RequirePermission(CHAT_PERMS, 'case')
  @RateLimit({ limit: 20, windowSeconds: 60, by: 'user', bucket: 'chat.ai' })
  @ApiOperation({ summary: 'AI: translate a message (default: your language)' })
  @ApiZodBody(ChatAiTranslateRequestSchema)
  @ApiZodResponse(ChatAiTranslateResponseSchema)
  translate(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(ChatAiTranslateRequestSchema)) body: ChatAiTranslateRequest,
  ) {
    return this.chat.translate(id, body.messageId, auth.userId, access, body.targetLanguage);
  }

  @Post('cases/:id/chat/ai/draft-summary')
  @HttpCode(200)
  @RequirePermission(CHAT_PERMS, 'case')
  @RateLimit({ limit: 20, windowSeconds: 60, by: 'user', bucket: 'chat.ai' })
  @ApiOperation({ summary: 'AI: one line on what changed since the previous draft' })
  @ApiZodBody(ChatAiDraftSummaryRequestSchema)
  @ApiZodResponse(ChatAiDraftSummaryResponseSchema)
  draftSummary(
    @CurrentAuth() auth: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(ChatAiDraftSummaryRequestSchema)) body: ChatAiDraftSummaryRequest,
  ) {
    return this.chat.draftSummary(id, body.designVersionId, auth.userId, access);
  }
}

@ApiTags('admin')
@ApiAuth()
@Controller('admin/chats')
export class ChatAdminController {
  constructor(private readonly admin: ChatAdminService) {}

  @Get()
  @RequirePermission('chat.moderate', 'platform')
  @ApiOperation({ summary: 'All case chats, RED (unreviewed breach) first' })
  @ApiZodQuery(AdminChatThreadsQuerySchema)
  @ApiZodResponse(z.array(AdminChatThreadSummarySchema))
  list(@Query(new ZodPipe(AdminChatThreadsQuerySchema)) q: AdminChatThreadsQuery) {
    const p = AdminChatThreadsQuerySchema.parse(q);
    return this.admin.threads(p);
  }

  @Get(':caseId')
  @RequirePermission('chat.moderate', 'platform')
  @ApiOperation({ summary: 'One chat, unmasked, with reasons and AI verdicts' })
  @ApiZodResponse(AdminChatThreadSchema)
  thread(@Param('caseId') caseId: string) {
    return this.admin.thread(caseId);
  }

  @Post(':caseId/review')
  @HttpCode(200)
  @RequirePermission('chat.moderate', 'platform')
  @ApiOperation({
    summary: 'Mark flagged messages reviewed (all flagged when messageIds is omitted)',
  })
  @ApiZodBody(AdminChatReviewRequestSchema)
  @ApiZodResponse(AdminChatThreadSchema)
  review(
    @CurrentAuth() auth: AuthContext,
    @Param('caseId') caseId: string,
    @Body(new ZodPipe(AdminChatReviewRequestSchema)) body: AdminChatReviewRequest,
  ) {
    return this.admin.review(caseId, auth.userId, body.messageIds);
  }
}
