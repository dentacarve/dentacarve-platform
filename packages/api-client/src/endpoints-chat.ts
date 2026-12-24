/** Case chat (designer ↔ doctor): thread, send, read, unread, attachments, AI helpers, admin review. */
import {
  type AdminChatThread,
  AdminChatThreadSchema,
  type AdminChatThreadSummary,
  AdminChatThreadSummarySchema,
  type AdminChatThreadsQuery,
  type ChatAiClarifyResponse,
  ChatAiClarifyResponseSchema,
  type ChatAiDraftSummaryResponse,
  ChatAiDraftSummaryResponseSchema,
  type ChatAiTranslateResponse,
  ChatAiTranslateResponseSchema,
  type ChatAttachmentLink,
  ChatAttachmentLinkSchema,
  type ChatAttachmentUploadRequest,
  type ChatAttachmentUploadResponse,
  ChatAttachmentUploadResponseSchema,
  type ChatThread,
  ChatThreadSchema,
  type ChatUnread,
  ChatUnreadSchema,
  type ReportChatMessageRequest,
  type ReportChatMessageResponse,
  ReportChatMessageResponseSchema,
  type SendChatMessageRequest,
  type SendChatMessageResponse,
  SendChatMessageResponseSchema,
} from '@dd/shared';
import { z } from 'zod';
import type { HttpClient } from './client';

const enc = encodeURIComponent;

export function createChatEndpoints(http: HttpClient) {
  return {
    chat: {
      thread: (caseId: string, after?: string) =>
        http.request<ChatThread>('GET', `/v1/cases/${enc(caseId)}/chat`, {
          query: { after },
          schema: ChatThreadSchema,
        }),
      send: (caseId: string, body: SendChatMessageRequest) =>
        http.request<SendChatMessageResponse>('POST', `/v1/cases/${enc(caseId)}/chat`, {
          body,
          schema: SendChatMessageResponseSchema,
        }),
      report: (caseId: string, messageId: string, body: ReportChatMessageRequest) =>
        http.request<ReportChatMessageResponse>(
          'POST',
          `/v1/cases/${enc(caseId)}/chat/messages/${enc(messageId)}/report`,
          { body, schema: ReportChatMessageResponseSchema },
        ),
      markRead: (caseId: string) =>
        http.request<{ lastReadAt: string }>('POST', `/v1/cases/${enc(caseId)}/chat/read`, {
          schema: z.object({ lastReadAt: z.string() }),
        }),
      unread: () =>
        http.request<ChatUnread>('GET', '/v1/chat/unread', { schema: ChatUnreadSchema }),
      attachmentUpload: (caseId: string, body: ChatAttachmentUploadRequest) =>
        http.request<ChatAttachmentUploadResponse>(
          'POST',
          `/v1/cases/${enc(caseId)}/chat/attachments`,
          { body, schema: ChatAttachmentUploadResponseSchema },
        ),
      attachmentLink: (fileId: string) =>
        http.request<ChatAttachmentLink>('GET', `/v1/chat/attachments/${enc(fileId)}/link`, {
          schema: ChatAttachmentLinkSchema,
        }),
      clarify: (caseId: string, messageId: string) =>
        http.request<ChatAiClarifyResponse>('POST', `/v1/cases/${enc(caseId)}/chat/ai/clarify`, {
          body: { messageId },
          schema: ChatAiClarifyResponseSchema,
        }),
      translate: (caseId: string, messageId: string, targetLanguage?: string) =>
        http.request<ChatAiTranslateResponse>(
          'POST',
          `/v1/cases/${enc(caseId)}/chat/ai/translate`,
          { body: { messageId, targetLanguage }, schema: ChatAiTranslateResponseSchema },
        ),
      draftSummary: (caseId: string, designVersionId: string) =>
        http.request<ChatAiDraftSummaryResponse>(
          'POST',
          `/v1/cases/${enc(caseId)}/chat/ai/draft-summary`,
          { body: { designVersionId }, schema: ChatAiDraftSummaryResponseSchema },
        ),
    },
    adminChats: {
      list: (q: AdminChatThreadsQuery = {}) =>
        http.request<AdminChatThreadSummary[]>('GET', '/v1/admin/chats', {
          query: { filter: q.filter, q: q.q, limit: q.limit },
          schema: z.array(AdminChatThreadSummarySchema),
        }),
      thread: (caseId: string) =>
        http.request<AdminChatThread>('GET', `/v1/admin/chats/${enc(caseId)}`, {
          schema: AdminChatThreadSchema,
        }),
      review: (caseId: string, messageIds?: string[]) =>
        http.request<AdminChatThread>('POST', `/v1/admin/chats/${enc(caseId)}/review`, {
          body: { messageIds },
          schema: AdminChatThreadSchema,
        }),
    },
  };
}
