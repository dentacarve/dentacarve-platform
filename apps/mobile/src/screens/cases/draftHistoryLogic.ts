/**
 * Review loop — pure helpers for the Draft 1…N timeline on the case screen
 * (tested in __tests__/draftHistory.test.ts) + the mock-mode timeline.
 */
import type { DraftAttachment, DraftEntry, DraftHistory, DraftStatus } from '@dd/shared';
import type { Tone } from '../../theme/tones';
import { getLocale, t, tDynamic, type TKey } from '../../i18n/core';

export const DRAFT_TONE: Record<DraftStatus, Tone> = {
  IN_QC: 'neutral',
  SUBMITTED: 'review',
  CHANGES_REQUESTED: 'warning',
  APPROVED: 'success',
  REPLACED: 'neutral',
};

export type AttachmentKind = 'image' | 'voice' | 'file';

export function attachmentKind(a: Pick<DraftAttachment, 'kind' | 'contentType' | 'displayName'>) {
  if (a.kind === 'VOICE_NOTE' || a.contentType?.startsWith('audio/')) return 'voice';
  if (
    a.kind === 'PHOTO' ||
    a.contentType?.startsWith('image/') ||
    /\.(jpe?g|png|heic|webp)$/i.test(a.displayName)
  )
    return 'image';
  return 'file';
}

/** "2 photos · 1 voice note · 1 file" */
export function attachmentSummary(list: DraftAttachment[]): string {
  const n = { image: 0, voice: 0, file: 0 };
  for (const a of list) n[attachmentKind(a)]++;
  const part = (k: number, one: TKey, many: TKey) =>
    k ? t(k === 1 ? one : many, { count: k }) : '';
  return [
    part(n.image, 'cases.drafts.photoOne', 'cases.drafts.photoMany'),
    part(n.voice, 'cases.drafts.voiceOne', 'cases.drafts.voiceMany'),
    part(n.file, 'cases.drafts.fileOne', 'cases.drafts.fileMany'),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Newest draft first on a phone (the current one is what the doctor cares about). */
export function orderedForPhone(h: DraftHistory | undefined): DraftEntry[] {
  return [...(h?.entries ?? [])].sort((a, b) => b.number - a.number);
}

/** One-line headline under "Draft N". */
export function draftHeadline(e: DraftEntry): string {
  if (e.status === 'APPROVED') return t('cases.drafts.headlineApproved');
  if (e.status === 'CHANGES_REQUESTED') return t('cases.drafts.headlineChanges');
  if (e.status === 'SUBMITTED')
    return e.isLatest ? t('cases.drafts.headlineReady') : t('cases.drafts.headlineSent');
  return draftStatusLabel(e);
}

/** "Draft 2" in the active language (server labels are English). */
export function draftLabel(e: Pick<DraftEntry, 'number' | 'label'>): string {
  return getLocale() === 'en' ? e.label : t('cases.draftN', { n: e.number });
}

/** Draft status chip: server label in English, dictionary otherwise. */
export function draftStatusLabel(e: Pick<DraftEntry, 'status' | 'statusLabel'>): string {
  if (getLocale() === 'en') return e.statusLabel;
  return tDynamic(`cases.drafts.status.${e.status}`) ?? e.statusLabel;
}

/** Change-request category chip: admin label in English, dictionary otherwise. */
export function categoryLabel(c: { code: string; label: string }): string {
  if (getLocale() === 'en') return c.label;
  return tDynamic(`cases.qcReason.${c.code}`) ?? c.label;
}

/** Safe local file name for the HTML download. */
export function htmlFileName(reference: string, draft: number, serverName?: string | null) {
  const base =
    serverName && /\.html?$/i.test(serverName) ? serverName : `${reference}_draft${draft}.html`;
  return base.replace(/[^\w.-]+/g, '_');
}

/** Mock mode: a believable history derived from the case's versions. */
export function mockDraftHistory(c: {
  id: string;
  reference: string;
  status: string;
  designVersions: { id: string; number: number; status: string; submittedAt: string | null }[];
}): DraftHistory {
  const latest = c.designVersions.at(-1)?.number;
  return {
    caseId: c.id,
    reference: c.reference,
    caseStatus: c.status,
    paidAt: null,
    releasedAt: null,
    entries: c.designVersions.map((v) => {
      const status: DraftStatus =
        v.status === 'APPROVED'
          ? 'APPROVED'
          : v.number !== latest
            ? 'CHANGES_REQUESTED'
            : c.status === 'REVISION_REQUESTED'
              ? 'CHANGES_REQUESTED'
              : 'SUBMITTED';
      return {
        versionId: v.id,
        number: v.number,
        label: `Draft ${v.number}`,
        status,
        statusLabel:
          status === 'APPROVED'
            ? 'Approved'
            : status === 'CHANGES_REQUESTED'
              ? 'Changes requested'
              : 'Awaiting your review',
        versionStatus: v.status,
        submittedAt: v.submittedAt,
        readyAt: v.submittedAt,
        designerName: null,
        designerNotes: 'Crown designed to the Rx. Contacts set light, occlusion checked.',
        files: [],
        hasPreview: true,
        html: null,
        canDownloadHtml: true,
        changeRequest:
          status === 'CHANGES_REQUESTED'
            ? {
                revisionId: `rev_${v.id}`,
                requestedAt: v.submittedAt ?? new Date().toISOString(),
                requestedByName: 'You',
                categories: [{ code: 'CONTACTS', label: 'Contacts' }],
                comment: 'Open the distal contact slightly.',
                pins: 0,
                attachments: [],
                resolvedAt: null,
              }
            : null,
        approval: null,
        isLatest: v.number === latest,
      };
    }),
  };
}
