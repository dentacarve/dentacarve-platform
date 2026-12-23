/** Case chat (designer ↔ doctor) API contract. */
import { z } from 'zod';
import { CHAT_MODERATION_LEVELS, CHAT_MODERATION_REASONS } from './moderation';

export const ChatModerationLevelSchema = z.enum(CHAT_MODERATION_LEVELS);
export const ChatModerationReasonSchema = z.enum(CHAT_MODERATION_REASONS);

export const ChatMessageKindSchema = z.enum(['TEXT', 'VOICE', 'SYSTEM']);
export type ChatMessageKind = z.infer<typeof ChatMessageKindSchema>;

/** Who wrote it, as the viewer may know it (no names across the doctor / designer line). */
export const ChatAuthorRoleSchema = z.enum(['DOCTOR', 'DESIGN_TEAM', 'SYSTEM']);
export type ChatAuthorRole = z.infer<typeof ChatAuthorRoleSchema>;

export const ChatAttachmentKindSchema = z.enum(['IMAGE', 'VOICE']);
export type ChatAttachmentKind = z.infer<typeof ChatAttachmentKindSchema>;

export const ChatAttachmentSchema = z.object({
  fileId: z.string(),
  kind: ChatAttachmentKindSchema,
  contentType: z.string().nullable(),
  sizeBytes: z.number().int(),
  durationMs: z.number().int().nullable().optional(),
});
export type ChatAttachment = z.infer<typeof ChatAttachmentSchema>;

export const ChatMessageDtoSchema = z.object({
  id: z.string(),
  caseId: z.string(),
  kind: ChatMessageKindSchema,
  /** Masked text (what the recipient sees). */
  body: z.string(),
  mine: z.boolean(),
  authorRole: ChatAuthorRoleSchema,
  /** "Doctor" / "Design team" (real names only in the admin view). */
  authorLabel: z.string(),
  moderation: ChatModerationLevelSchema,
  /** BREACH: not delivered (only the sender and admins see it). */
  blocked: z.boolean(),
  attachments: z.array(ChatAttachmentSchema),
  designVersionId: z.string().nullable(),
  createdAt: z.string(),
  /** The viewer reported this message. */
  reported: z.boolean().optional(),
});
export type ChatMessageDto = z.infer<typeof ChatMessageDtoSchema>;

export const ChatThreadSchema = z.object({
  caseId: z.string(),
  reference: z.string(),
  viewer: z.enum(['customer', 'designer', 'admin']),
  /** False when nobody is on the other side yet (no designer assigned). */
  counterpartPresent: z.boolean(),
  canSend: z.boolean(),
  messages: z.array(ChatMessageDtoSchema),
  unread: z.number().int(),
  lastReadAt: z.string().nullable(),
  ai: z.object({ clarify: z.boolean(), summary: z.boolean(), translate: z.boolean() }),
});
export type ChatThread = z.infer<typeof ChatThreadSchema>;

export const ChatListQuerySchema = z.object({
  /** Only messages after this ISO time (polling). */
  after: z.string().datetime().optional(),
});
export type ChatListQuery = z.infer<typeof ChatListQuerySchema>;

export const SendChatMessageRequestSchema = z
  .object({
    body: z.string().trim().max(4000).default(''),
    kind: z.enum(['TEXT', 'VOICE']).default('TEXT'),
    /** Files from POST /cases/:id/chat/attachments (already PUT to storage). */
    attachmentFileIds: z.array(z.string()).max(4).default([]),
    designVersionId: z.string().optional(),
    durationMs: z
      .number()
      .int()
      .min(0)
      .max(10 * 60_000)
      .optional(),
  })
  .refine((b) => b.body.length > 0 || b.attachmentFileIds.length > 0, {
    message: 'Write a message or attach a file',
    path: ['body'],
  });
export type SendChatMessageRequest = z.input<typeof SendChatMessageRequestSchema>;

export const SendChatMessageResponseSchema = z.object({
  message: ChatMessageDtoSchema,
  /** Shown to the sender when the message was masked or blocked. */
  warning: z.string().nullable(),
});
export type SendChatMessageResponse = z.infer<typeof SendChatMessageResponseSchema>;

/** Why somebody reports a chat message to the DentaCarve team. */
export const CHAT_REPORT_REASONS = ['ABUSIVE', 'SPAM', 'PRIVACY', 'OTHER'] as const;
export const ChatReportReasonSchema = z.enum(CHAT_REPORT_REASONS);
export type ChatReportReason = z.infer<typeof ChatReportReasonSchema>;
/** Admin wording (the apps translate their own). */
export const CHAT_REPORT_LABELS: Record<ChatReportReason, string> = {
  ABUSIVE: 'Rude or abusive',
  SPAM: 'Spam or advertising',
  PRIVACY: 'Shares private details',
  OTHER: 'Something else',
};

export const ReportChatMessageRequestSchema = z.object({
  reason: ChatReportReasonSchema,
  note: z.string().trim().max(500).optional(),
});
export type ReportChatMessageRequest = z.input<typeof ReportChatMessageRequestSchema>;
export const ReportChatMessageResponseSchema = z.object({ reported: z.literal(true) });
export type ReportChatMessageResponse = z.infer<typeof ReportChatMessageResponseSchema>;

export const ChatAttachmentUploadRequestSchema = z.object({
  kind: ChatAttachmentKindSchema,
  fileName: z.string().min(1).max(200),
  contentType: z.string().max(100),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(10 * 1024 * 1024),
});
export type ChatAttachmentUploadRequest = z.infer<typeof ChatAttachmentUploadRequestSchema>;

export const ChatAttachmentUploadResponseSchema = z.object({
  fileId: z.string(),
  uploadUrl: z.string(),
  headers: z.record(z.string()),
  expiresAt: z.string(),
});
export type ChatAttachmentUploadResponse = z.infer<typeof ChatAttachmentUploadResponseSchema>;

export const ChatAttachmentLinkSchema = z.object({ url: z.string(), expiresAt: z.string() });
export type ChatAttachmentLink = z.infer<typeof ChatAttachmentLinkSchema>;

export const ChatUnreadSchema = z.object({
  total: z.number().int(),
  byCase: z.array(z.object({ caseId: z.string(), unread: z.number().int() })),
});
export type ChatUnread = z.infer<typeof ChatUnreadSchema>;

// ── AI helpers ──
export const ChatAiClarifyRequestSchema = z.object({ messageId: z.string() });
export type ChatAiClarifyRequest = z.infer<typeof ChatAiClarifyRequestSchema>;
export const ChatAiClarifyResponseSchema = z.object({ checklist: z.array(z.string()) });
export type ChatAiClarifyResponse = z.infer<typeof ChatAiClarifyResponseSchema>;

export const ChatAiTranslateRequestSchema = z.object({
  messageId: z.string(),
  /** BCP-47 / language name, e.g. "en", "hi", "Spanish". Default: the viewer's locale. */
  targetLanguage: z.string().min(2).max(40).optional(),
});
export type ChatAiTranslateRequest = z.infer<typeof ChatAiTranslateRequestSchema>;
export const ChatAiTranslateResponseSchema = z.object({ text: z.string(), language: z.string() });
export type ChatAiTranslateResponse = z.infer<typeof ChatAiTranslateResponseSchema>;

export const ChatAiDraftSummaryRequestSchema = z.object({
  /** Newer design version; compared with the one before it. */
  designVersionId: z.string(),
});
export type ChatAiDraftSummaryRequest = z.infer<typeof ChatAiDraftSummaryRequestSchema>;
export const ChatAiDraftSummaryResponseSchema = z.object({ summary: z.string() });
export type ChatAiDraftSummaryResponse = z.infer<typeof ChatAiDraftSummaryResponseSchema>;

// ── admin ──
export const AdminChatFilterSchema = z.enum(['BREACH', 'WARN', 'ALL', 'UNREVIEWED', 'REPORTED']);
export type AdminChatFilter = z.infer<typeof AdminChatFilterSchema>;

export const AdminChatThreadsQuerySchema = z.object({
  filter: AdminChatFilterSchema.default('ALL'),
  q: z.string().max(60).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
export type AdminChatThreadsQuery = z.input<typeof AdminChatThreadsQuerySchema>;

export const AdminChatThreadSummarySchema = z.object({
  caseId: z.string(),
  reference: z.string(),
  organizationName: z.string().nullable(),
  designerName: z.string().nullable(),
  designerUserId: z.string().nullable(),
  designerStrikes: z.number().int().nullable(),
  messages: z.number().int(),
  breaches: z.number().int(),
  warnings: z.number().int(),
  /** Messages somebody reported. */
  reports: z.number().int().optional(),
  unreviewed: z.number().int(),
  /** RED: at least one unreviewed BREACH or report. */
  red: z.boolean(),
  lastMessageAt: z.string().nullable(),
  lastFlagAt: z.string().nullable(),
});
export type AdminChatThreadSummary = z.infer<typeof AdminChatThreadSummarySchema>;

export const AdminChatMessageSchema = ChatMessageDtoSchema.extend({
  authorId: z.string(),
  authorName: z.string().nullable(),
  originalBody: z.string().nullable(),
  moderationReasons: z.array(ChatModerationReasonSchema),
  aiVerdict: z
    .object({
      verdict: z.enum(['ok', 'warn', 'breach']),
      reasons: z.array(z.string()),
      model: z.string().optional(),
      at: z.string().optional(),
    })
    .nullable(),
  hiddenAt: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  reviewedByName: z.string().nullable(),
  reports: z
    .array(
      z.object({
        id: z.string(),
        reason: ChatReportReasonSchema,
        note: z.string().nullable(),
        reporterName: z.string().nullable(),
        createdAt: z.string(),
        reviewedAt: z.string().nullable(),
        reviewedByName: z.string().nullable(),
      }),
    )
    .optional(),
});
export type AdminChatMessage = z.infer<typeof AdminChatMessageSchema>;

export const AdminChatThreadSchema = z.object({
  summary: AdminChatThreadSummarySchema,
  messages: z.array(AdminChatMessageSchema),
});
export type AdminChatThread = z.infer<typeof AdminChatThreadSchema>;

export const AdminChatReviewRequestSchema = z.object({
  /** Mark these messages reviewed; omitted = every flagged message in the thread. */
  messageIds: z.array(z.string()).max(500).optional(),
});
export type AdminChatReviewRequest = z.infer<typeof AdminChatReviewRequestSchema>;
