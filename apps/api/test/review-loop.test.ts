/**
 * Review loop (unit, no DB): download permission rules (HTML before approval,
 * STL only after approval + payment), the Draft 1…N timeline builder, the
 * notification triggers, the exocad-HTML-from-ZIP extractor and the
 * generated standalone viewer HTML.
 */
import { describe, expect, it, vi } from 'vitest';
import { type CaseFileDto } from '@dd/shared';
import { buildZip } from '../src/common/zip';
import { checkDownload } from '../src/modules/files/download-rules';
import { sniffContent } from '../src/modules/files/sniff';
import {
  extractHtmlFromZip,
  renderStandaloneViewerHtml,
  scriptString,
} from '../src/modules/cases/design-html';
import {
  buildDraftHistory,
  type DraftHistoryInput,
  type DraftVersionRow,
  reviewLoopNotifications,
} from '../src/modules/cases/review-loop';
import { ReviewLoopService } from '../src/modules/cases/review-loop.service';

const DOCTOR = new Set([
  'case.view',
  'case.approve',
  'case.request_changes',
  'file.download.output',
  'file.download.input',
]);
const DESIGNER = new Set(['case.design', 'file.download.input']);

describe('download rules', () => {
  const doctor = (kind: string, caseStatus: string, versionStatus: string | null = null) =>
    checkDownload({ kind, caseStatus, versionStatus, permissions: DOCTOR, isStaff: false });

  it('lets the doctor download the HTML while the draft awaits approval', () => {
    expect(doctor('DESIGN_HTML', 'PREVIEW_READY', 'PREVIEW_READY')).toBeNull();
    expect(doctor('PREVIEW_MESH', 'PREVIEW_READY', 'PREVIEW_READY')).toBeNull();
  });

  it('keeps the HTML of older drafts the doctor saw (changes requested)', () => {
    const r = checkDownload({
      kind: 'DESIGN_HTML',
      caseStatus: 'IN_DESIGN',
      versionStatus: 'SUPERSEDED',
      versionShownToCustomer: true,
      permissions: DOCTOR,
      isStaff: false,
    });
    expect(r).toBeNull();
  });

  it('hides drafts the doctor has not been shown (QC still gates)', () => {
    expect(doctor('DESIGN_HTML', 'IN_QC', 'SUBMITTED')?.code).toBe('PRECONDITION_FAILED');
    const replaced = checkDownload({
      kind: 'DESIGN_HTML',
      caseStatus: 'IN_DESIGN',
      versionStatus: 'SUPERSEDED',
      versionShownToCustomer: false,
      permissions: DOCTOR,
      isStaff: false,
    });
    expect(replaced?.code).toBe('PRECONDITION_FAILED');
  });

  it('locks the STL until approval + payment', () => {
    for (const s of ['PREVIEW_READY', 'REVISION_REQUESTED', 'APPROVED', 'AWAITING_PAYMENT'])
      expect(doctor('OUTPUT_RESTORATION', s, 'PREVIEW_READY')?.code).toBe('PAYMENT_REQUIRED');
    for (const s of ['PAID', 'FILES_RELEASED', 'COMPLETED'])
      expect(doctor('OUTPUT_RESTORATION', s, 'APPROVED')).toBeNull();
  });

  it('designers producing the case always get their files; outsiders never', () => {
    expect(
      checkDownload({
        kind: 'OUTPUT_MODEL',
        caseStatus: 'IN_DESIGN',
        versionStatus: null,
        permissions: DESIGNER,
        isStaff: true,
      }),
    ).toBeNull();
    expect(
      checkDownload({
        kind: 'DESIGN_HTML',
        caseStatus: 'IN_QC',
        versionStatus: 'SUBMITTED',
        permissions: DESIGNER,
        isStaff: true,
      }),
    ).toBeNull();
    expect(
      checkDownload({
        kind: 'DESIGN_HTML',
        caseStatus: 'PREVIEW_READY',
        versionStatus: 'PREVIEW_READY',
        permissions: new Set<string>(),
        isStaff: false,
      })?.code,
    ).toBe('FORBIDDEN');
    expect(
      checkDownload({
        kind: 'OUTPUT_RESTORATION',
        caseStatus: 'PAID',
        versionStatus: 'APPROVED',
        permissions: new Set(['case.view']),
        isStaff: false,
      })?.code,
    ).toBe('FORBIDDEN');
  });
});

describe('HTML upload sniffing', () => {
  const exocad = Buffer.from(
    '<!--\n* Copyright exocad\n-->\n<!DOCTYPE html><html><body></body></html>',
  );
  it('accepts an exocad webview only for DESIGN_HTML', () => {
    expect(sniffContent('html', exocad, exocad.length, { allowHtml: true })).toEqual({ ok: true });
    expect(sniffContent('html', exocad, exocad.length).ok).toBe(false);
    const doc = Buffer.from('<!doctype html><html></html>');
    expect(sniffContent('stl', doc, doc.length, { allowHtml: true }).ok).toBe(false);
  });
  it('still refuses executables named .html', () => {
    const exe = Buffer.from([0x4d, 0x5a, 0, 0, 0, 0]);
    expect(sniffContent('html', exe, exe.length, { allowHtml: true }).ok).toBe(false);
  });
});

describe('design HTML', () => {
  it('pulls the exocad .html out of a designer output ZIP', () => {
    const html = '<!-- exocad -->\n<!DOCTYPE html><html>' + 'x'.repeat(5000) + '</html>';
    const zip = buildZip([
      { name: '19b-M/', data: Buffer.alloc(0) },
      { name: '19b-M/19b-M -15-crown_cad.stl', data: Buffer.from('solid a\nendsolid a\n') },
      { name: '19b-M/19b-M.constructionInfo', data: Buffer.from('<ConstructionInfo/>') },
      { name: '19b-M/19b-M.html', data: Buffer.from(html) },
    ]);
    const out = extractHtmlFromZip(zip);
    expect(out?.name).toBe('19b-M.html');
    expect(out?.body.toString()).toBe(html);
    expect(
      extractHtmlFromZip(buildZip([{ name: 'a.stl', data: Buffer.from('solid') }])),
    ).toBeNull();
  });

  it('generates a self-contained viewer page with the mesh inlined', () => {
    const page = renderStandaloneViewerHtml({
      productName: 'DentaCarve',
      reference: 'DC-1001',
      versionNumber: 2,
      format: 'stl',
      mesh: Buffer.from('solid demo\nendsolid demo\n'),
      viewerJs: 'window.dfViewer={};"</script><!--"',
    });
    expect(page).toContain('DC-1001 · Draft 2');
    expect(page).toContain(Buffer.from('solid demo\nendsolid demo\n').toString('base64'));
    // The only closing script tags are our own (viewer JS is escaped twice over).
    expect(page.match(/<\/script>/g)?.length).toBe(1);
    expect(page).not.toMatch(/https?:\/\//);
  });

  it('escapes script-breaking sequences', () => {
    expect(scriptString('</script><!--\u2028')).toBe('"<\\/script><\\!--\\u2028"');
  });
});

describe('notification triggers', () => {
  const base = { customerIds: ['doc', 'presc', 'doc'], designerId: 'des' };
  it('Draft 1 ready → doctor', () => {
    const n = reviewLoopNotifications({ ...base, status: 'PREVIEW_READY', draftNumber: 1 });
    expect(n).toEqual([
      {
        to: 'customer',
        recipients: ['doc', 'presc'],
        event: 'PREVIEW_READY',
        vars: { version: '1' },
      },
    ]);
  });
  it('revised Draft N+1 → doctor', () => {
    const [n] = reviewLoopNotifications({ ...base, status: 'PREVIEW_READY', draftNumber: 3 });
    expect(n).toMatchObject({
      event: 'REVISED_DRAFT_READY',
      vars: { version: '3', previous: '2' },
    });
  });
  it('change request → designer (with categories + attachments) and a receipt to the doctor', () => {
    const n = reviewLoopNotifications({
      ...base,
      status: 'REVISION_REQUESTED',
      draftNumber: 2,
      categories: ['Margin', 'Contacts'],
      attachmentCount: 2,
    });
    expect(n.map((x) => [x.to, x.event])).toEqual([
      ['customer', 'REVISION_REQUESTED'],
      ['designer', 'DESIGNER_CHANGES_REQUESTED'],
    ]);
    expect(n[1]!.recipients).toEqual(['des']);
    expect(n[1]!.vars).toEqual({
      version: '2',
      next: '3',
      categories: 'Margin, Contacts',
      attachments: ' (+2 attachments)',
    });
  });
  it('approved → designer; files released → designer (doctor gets FILES_RELEASED via the workflow)', () => {
    expect(
      reviewLoopNotifications({ ...base, status: 'APPROVED', draftNumber: 2 }).map((x) => x.event),
    ).toEqual(['DESIGNER_DRAFT_APPROVED']);
    expect(
      reviewLoopNotifications({ ...base, status: 'FILES_RELEASED', draftNumber: 2 }).map(
        (x) => x.event,
      ),
    ).toEqual(['DESIGNER_FILES_RELEASED']);
    expect(reviewLoopNotifications({ ...base, status: 'IN_DESIGN', draftNumber: 2 })).toEqual([]);
  });
  it('no designer → only doctor-side events', () => {
    const n = reviewLoopNotifications({
      customerIds: ['doc'],
      designerId: null,
      status: 'APPROVED',
      draftNumber: 1,
    });
    expect(n).toEqual([]);
  });

  it('the status hook sends them through NotificationsService with the case reference', async () => {
    const notifyUsers = vi.fn().mockResolvedValue(undefined);
    const prisma = {
      designVersion: {
        findFirst: vi.fn().mockResolvedValue({ id: 'v2', number: 2, designerId: 'des' }),
      },
      revision: {
        findFirst: vi.fn().mockResolvedValue({
          categories: ['MARGIN'],
          comments: [{ anchor: null, attachments: [{ fileId: 'f1' }, 'f2'] }],
        }),
      },
    };
    const svc = new ReviewLoopService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
      { notifyUsers } as never,
      { onStatus: vi.fn() } as never,
    );
    await svc.notify({
      id: 'c1',
      reference: 'DC-1001',
      status: 'REVISION_REQUESTED',
      organizationId: 'org',
      createdById: 'doc',
      prescriberUserId: null,
      assignedDesignerId: 'des',
    });
    expect(notifyUsers).toHaveBeenCalledTimes(2);
    expect(notifyUsers.mock.calls[1]).toEqual([
      ['des'],
      'DESIGNER_CHANGES_REQUESTED',
      expect.objectContaining({
        caseRef: 'DC-1001',
        version: '2',
        categories: 'Margin',
        attachments: ' (+2 attachments)',
      }),
      expect.objectContaining({ caseId: 'c1', organizationId: null }),
    ]);
  });
});

describe('draft timeline', () => {
  const at = (h: number) => new Date(Date.UTC(2026, 11, 20, h));
  const file = (id: string, versionId: string): CaseFileDto => ({
    id,
    kind: 'OUTPUT_RESTORATION',
    slot: null,
    displayName: `${id}.stl`,
    sizeBytes: 10,
    contentType: null,
    uploadStatus: 'UPLOADED',
    processingStatus: 'READY',
    designVersionId: versionId,
    locked: true,
    sha256: null,
    createdAt: at(1).toISOString(),
  });
  const version = (n: number, status: string, extra: Partial<DraftVersionRow> = {}) => ({
    id: `v${n}`,
    number: n,
    status,
    notes: `notes ${n}`,
    submittedAt: at(n * 10),
    designerId: 'des',
    files: [file(`f${n}`, `v${n}`)],
    hasPreview: true,
    html: null,
    hasZip: false,
    ...extra,
  });
  const input = (isStaff: boolean): DraftHistoryInput => ({
    case: { id: 'c1', reference: 'DC-1', status: 'PREVIEW_READY', paidAt: null, releasedAt: null },
    versions: [
      version(3, 'PREVIEW_READY', {
        html: { fileId: 'h3', displayName: 'DC-1_draft3.html', generated: false },
      }),
      version(1, 'SUPERSEDED'),
      version(2, 'SUPERSEDED', { hasPreview: false }),
    ],
    revisions: [
      {
        id: 'r1',
        designVersionId: 'v1',
        requestedById: 'doc',
        categories: ['MARGIN', 'CUSTOM_X'],
        comment: 'Open the contact',
        createdAt: at(12),
        resolvedAt: at(30),
        pins: 2,
        attachments: [
          {
            fileId: 'p1',
            kind: 'PHOTO',
            displayName: 'a.jpg',
            contentType: 'image/jpeg',
            sizeBytes: 5,
          },
        ],
      },
    ],
    approvals: [],
    readyEvents: [at(31), at(11)],
    names: new Map([
      ['doc', 'Dr Rao'],
      ['des', 'Asha'],
    ]),
    categoryLabels: { MARGIN: 'Margin' },
    isStaff,
  });

  it('orders Draft 1…N with change requests, files and status', () => {
    const h = buildDraftHistory(input(true));
    expect(h.entries.map((e) => [e.label, e.status])).toEqual([
      ['Draft 1', 'CHANGES_REQUESTED'],
      ['Draft 2', 'REPLACED'],
      ['Draft 3', 'SUBMITTED'],
    ]);
    const d1 = h.entries[0]!;
    expect(d1.readyAt).toBe(at(11).toISOString());
    expect(d1.changeRequest).toMatchObject({
      comment: 'Open the contact',
      pins: 2,
      requestedByName: 'Dr Rao',
      categories: [
        { code: 'MARGIN', label: 'Margin' },
        { code: 'CUSTOM_X', label: 'custom x' },
      ],
    });
    expect(d1.changeRequest!.attachments[0]!.fileId).toBe('p1');
    expect(d1.designerName).toBe('Asha');
    const d3 = h.entries[2]!;
    expect(d3).toMatchObject({
      isLatest: true,
      canDownloadHtml: true,
      readyAt: at(31).toISOString(),
    });
    expect(d3.html).toEqual({ fileId: 'h3', source: 'DESIGNER', displayName: 'DC-1_draft3.html' });
    expect(h.entries[1]!.canDownloadHtml).toBe(false);
  });

  it('doctors only see drafts that reached them, without designer names', () => {
    const h = buildDraftHistory(input(false));
    expect(h.entries.map((e) => e.number)).toEqual([1, 3]);
    expect(h.entries[0]!.designerName).toBeNull();
    expect(h.entries[1]!.statusLabel).toBe('Awaiting your review');
  });

  it('marks the approved draft', () => {
    const x = input(false);
    x.versions[0] = version(3, 'APPROVED');
    x.approvals = [{ designVersionId: 'v3', approverId: 'doc', createdAt: at(40) }];
    const d3 = buildDraftHistory(x).entries.at(-1)!;
    expect(d3.status).toBe('APPROVED');
    expect(d3.approval).toEqual({ approvedAt: at(40).toISOString(), approverName: 'Dr Rao' });
  });
});
