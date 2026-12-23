import type { DraftAttachment, DraftEntry } from '@dd/shared';
import {
  attachmentKind,
  attachmentSummary,
  draftHeadline,
  htmlFileName,
  mockDraftHistory,
  orderedForPhone,
} from '../src/screens/cases/draftHistoryLogic';

const att = (
  kind: string,
  displayName: string,
  contentType: string | null = null,
): DraftAttachment => ({
  fileId: displayName,
  kind,
  displayName,
  contentType,
  sizeBytes: 1,
});

describe('draft history (mobile)', () => {
  it('classifies change-request attachments', () => {
    expect(attachmentKind(att('PHOTO', 'a.jpg'))).toBe('image');
    expect(attachmentKind(att('ATTACHMENT', 'b.HEIC'))).toBe('image');
    expect(attachmentKind(att('VOICE_NOTE', 'v.m4a'))).toBe('voice');
    expect(attachmentKind(att('ATTACHMENT', 'x.pdf', 'application/pdf'))).toBe('file');
    expect(
      attachmentSummary([att('PHOTO', 'a.jpg'), att('PHOTO', 'b.png'), att('VOICE_NOTE', 'v.m4a')]),
    ).toBe('2 photos · 1 voice note');
  });

  it('puts the newest draft first and words the headline for the doctor', () => {
    const h = mockDraftHistory({
      id: 'c1',
      reference: 'DC-1',
      status: 'PREVIEW_READY',
      designVersions: [
        { id: 'v1', number: 1, status: 'SUPERSEDED', submittedAt: '2026-12-20T10:00:00.000Z' },
        { id: 'v2', number: 2, status: 'PREVIEW_READY', submittedAt: '2026-12-21T10:00:00.000Z' },
      ],
    });
    const list = orderedForPhone(h);
    expect(list.map((e) => e.label)).toEqual(['Draft 2', 'Draft 1']);
    expect(draftHeadline(list[0]!)).toBe('Ready for your review');
    expect(draftHeadline(list[1]!)).toBe('You asked for changes');
    expect(draftHeadline({ ...list[0]!, status: 'APPROVED' } as DraftEntry)).toBe(
      'You approved this draft',
    );
  });

  it('builds a safe HTML file name', () => {
    expect(htmlFileName('DC-1', 2)).toBe('DC-1_draft2.html');
    expect(htmlFileName('DC-1', 2, '19b M.html')).toBe('19b_M.html');
    expect(htmlFileName('DC-1', 3, 'weird.exe')).toBe('DC-1_draft3.html');
  });
});
