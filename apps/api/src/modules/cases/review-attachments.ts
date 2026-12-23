/** Review loop: change-request attachments (images, files, voice notes). */
import { REVIEW_ATTACHMENT_KINDS } from '@dd/shared';
import { AppError } from '../../common/app-error';
import { type Db } from '../../db/prisma.module';
import { type DraftRevisionRow } from './review-loop';

export type StoredAttachment = DraftRevisionRow['attachments'][number];

/** Validate files the doctor uploaded for a change request → JSON for Comment.attachments. */
export async function resolveReviewAttachments(
  prisma: Pick<Db, 'caseFile'>,
  caseId: string,
  userId: string,
  fileIds: string[],
): Promise<StoredAttachment[]> {
  const ids = [...new Set(fileIds)];
  if (!ids.length) return [];
  const files = await prisma.caseFile.findMany({
    where: { id: { in: ids }, caseId, deletedAt: null, uploadStatus: 'UPLOADED' },
  });
  if (files.length !== ids.length)
    throw new AppError('VALIDATION_FAILED', 'An attachment is missing or still uploading', [
      { path: 'attachmentFileIds', message: 'Unknown or unfinished file' },
    ]);
  for (const f of files) {
    if (!REVIEW_ATTACHMENT_KINDS.includes(f.kind as never) || f.designVersionId)
      throw new AppError('VALIDATION_FAILED', `${f.displayName} cannot be attached`, [
        { path: 'attachmentFileIds', message: 'Not an image / file / voice note' },
      ]);
    if (f.uploadedById && f.uploadedById !== userId)
      throw new AppError('FORBIDDEN', `${f.displayName} was uploaded by someone else`);
  }
  return ids.map((id) => {
    const f = files.find((x) => x.id === id)!;
    return {
      fileId: f.id,
      kind: f.kind,
      displayName: f.displayName,
      contentType: f.contentType,
      sizeBytes: Number(f.sizeBytes),
    };
  });
}
