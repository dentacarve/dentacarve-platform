/**
 * Pure chat rules (unit-tested without a database): who is viewing, what a
 * viewer may see of a message, how the filter result becomes a stored row,
 * and how an AI verdict escalates a saved message.
 */
import {
  type ChatAttachment,
  type ChatAuthorRole,
  type ChatFilterResult,
  type ChatMessageDto,
  type ChatModerationLevel,
  type ChatModerationReason,
  CHAT_MODERATION_REASONS,
} from '@dd/shared';
import type { AiVerdict } from './chat-ai';

export type ChatViewer = 'customer' | 'designer' | 'admin';

/** Which side the caller is on for this case. */
export function viewerOf(input: {
  isStaff: boolean;
  permissions: ReadonlySet<string>;
  userId: string;
  assignedDesignerId: string | null;
}): ChatViewer {
  if (!input.isStaff) return 'customer';
  if (input.assignedDesignerId === input.userId) return 'designer';
  if (input.permissions.has('chat.moderate') || input.permissions.has('case.view.all'))
    return 'admin';
  return 'designer';
}

/** Row fields to store for a new message, from the deterministic filter. */
export function rowFromFilter(
  typed: string,
  r: ChatFilterResult,
  now: Date,
): {
  body: string;
  originalBody: string | null;
  moderation: ChatModerationLevel;
  moderationReasons: ChatModerationReason[];
  hiddenAt: Date | null;
} {
  return {
    body: r.level === 'OK' ? typed : r.masked,
    originalBody: r.level === 'OK' ? null : typed,
    moderation: r.level,
    moderationReasons: [...r.reasons],
    hiddenAt: r.level === 'BREACH' ? now : null,
  };
}

export interface EscalationResult {
  changed: boolean;
  moderation: ChatModerationLevel;
  reasons: ChatModerationReason[];
  hide: boolean;
  /** New BREACH: add a designer strike and alert admins. */
  newBreach: boolean;
}

/** Combine the stored moderation with the AI verdict (the AI can only escalate, never clear). */
export function escalate(
  current: { moderation: string; reasons: readonly string[]; hidden: boolean },
  verdict: AiVerdict | null,
): EscalationResult {
  const reasons = current.reasons.filter((r): r is ChatModerationReason =>
    (CHAT_MODERATION_REASONS as readonly string[]).includes(r),
  );
  const mod = (
    ['OK', 'WARN', 'BREACH'].includes(current.moderation) ? current.moderation : 'OK'
  ) as ChatModerationLevel;
  const same = { changed: false, moderation: mod, reasons, hide: current.hidden, newBreach: false };
  if (!verdict || verdict.verdict === 'ok') return same;
  const withAi = reasons.includes('AI_FLAG') ? reasons : [...reasons, 'AI_FLAG' as const];
  if (verdict.verdict === 'breach') {
    if (mod === 'BREACH') return { ...same, reasons: withAi, changed: withAi !== reasons };
    return { changed: true, moderation: 'BREACH', reasons: withAi, hide: true, newBreach: true };
  }
  // warn
  if (mod === 'OK')
    return { changed: true, moderation: 'WARN', reasons: withAi, hide: false, newBreach: false };
  return { ...same, reasons: withAi, changed: withAi !== reasons };
}

export interface StoredMessage {
  id: string;
  caseId: string;
  authorId: string;
  body: string;
  kind: string;
  moderation: string;
  hiddenAt: Date | null;
  attachments: unknown;
  designVersionId: string | null;
  createdAt: Date;
}

/** May this viewer see the message at all? Hidden (BREACH) ones: only the sender and admins. */
export function canSee(
  m: Pick<StoredMessage, 'authorId' | 'hiddenAt'>,
  viewer: ChatViewer,
  userId: string,
): boolean {
  if (!m.hiddenAt) return true;
  return viewer === 'admin' || m.authorId === userId;
}

/** The chat stores VOICE; change requests store the file's own kind (VOICE_NOTE). */
const isVoice = (a: Record<string, unknown>) =>
  a.kind === 'VOICE' || a.kind === 'VOICE_NOTE' || /^audio\//.test(String(a.contentType ?? ''));

export function readAttachments(v: unknown): ChatAttachment[] {
  if (!Array.isArray(v)) return [];
  const out: ChatAttachment[] = [];
  for (const a of v as Record<string, unknown>[]) {
    if (!a || typeof a !== 'object' || typeof a.fileId !== 'string') continue;
    out.push({
      fileId: a.fileId,
      kind: isVoice(a) ? 'VOICE' : 'IMAGE',
      contentType: typeof a.contentType === 'string' ? a.contentType : null,
      sizeBytes: typeof a.sizeBytes === 'number' ? a.sizeBytes : 0,
      durationMs: typeof a.durationMs === 'number' ? a.durationMs : null,
    });
  }
  return out;
}

const LABEL: Record<ChatAuthorRole, string> = {
  DOCTOR: 'Doctor',
  DESIGN_TEAM: 'Design team',
  SYSTEM: 'DentaCarve',
};

/**
 * The DTO a doctor / designer sees. Names never cross the line: the doctor sees
 * "Design team", the designer sees "Doctor". Body is the stored (masked) text.
 */
export function toDto(
  m: StoredMessage,
  ctx: { userId: string; authorRole: ChatAuthorRole; label?: string; reported?: boolean },
): ChatMessageDto {
  const kind = m.kind === 'VOICE' || m.kind === 'SYSTEM' ? m.kind : 'TEXT';
  const level = (
    ['OK', 'WARN', 'BREACH'].includes(m.moderation) ? m.moderation : 'OK'
  ) as ChatModerationLevel;
  const mine = m.authorId === ctx.userId;
  return {
    id: m.id,
    caseId: m.caseId,
    kind,
    body: m.body,
    mine,
    authorRole: kind === 'SYSTEM' ? 'SYSTEM' : ctx.authorRole,
    authorLabel: mine ? 'You' : (ctx.label ?? LABEL[kind === 'SYSTEM' ? 'SYSTEM' : ctx.authorRole]),
    moderation: level,
    blocked: m.hiddenAt != null,
    attachments: readAttachments(m.attachments),
    designVersionId: m.designVersionId,
    createdAt: m.createdAt.toISOString(),
    ...(ctx.reported ? { reported: true } : {}),
  };
}

/** Unread = visible messages from others newer than the read marker. */
export function unreadCount(
  messages: Pick<StoredMessage, 'authorId' | 'hiddenAt' | 'createdAt'>[],
  ctx: { userId: string; viewer: ChatViewer; lastReadAt: Date | null },
): number {
  return messages.filter(
    (m) =>
      m.authorId !== ctx.userId &&
      canSee(m, ctx.viewer, ctx.userId) &&
      (!ctx.lastReadAt || m.createdAt > ctx.lastReadAt),
  ).length;
}

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
export const AUDIO_TYPES = [
  'audio/m4a',
  'audio/x-m4a',
  'audio/mp4',
  'audio/aac',
  'audio/mpeg',
  'audio/webm',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
];

export function attachmentTypeAllowed(kind: 'IMAGE' | 'VOICE', contentType: string): boolean {
  const ct = contentType.toLowerCase().split(';')[0]!.trim();
  return (kind === 'IMAGE' ? IMAGE_TYPES : AUDIO_TYPES).includes(ct);
}

/** Parse the stored read-marker map ({caseId: iso}). */
export function parseReadMap(v: unknown): Record<string, string> {
  const map: Record<string, string> = {};
  if (v && typeof v === 'object' && !Array.isArray(v))
    for (const [k, x] of Object.entries(v as Record<string, unknown>))
      if (typeof x === 'string' && k) map[k] = x;
  return map;
}

/** Read-marker map stored per user (Setting row 'chat.readState'), capped to the newest N cases. */
export function updateReadMap(
  current: unknown,
  caseId: string,
  at: Date,
  cap = 500,
): Record<string, string> {
  const map = parseReadMap(current);
  const prev = map[caseId];
  if (!prev || new Date(prev) < at) map[caseId] = at.toISOString();
  const entries = Object.entries(map);
  if (entries.length <= cap) return map;
  return Object.fromEntries(entries.sort((a, b) => b[1].localeCompare(a[1])).slice(0, cap));
}
