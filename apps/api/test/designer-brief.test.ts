/** Designer brief mapping + auto-assignment picking (pure parts). */
import { describe, expect, it } from 'vitest';
import {
  approvalStatus,
  attachmentFileIds,
  filesByRevision,
  rxAnswers,
  toBriefFile,
} from '../src/modules/designers/brief.service';
import { type Candidate, DesignersService } from '../src/modules/designers/designers.service';

const file = (over: Partial<Parameters<typeof toBriefFile>[0]> = {}) => ({
  id: 'f1',
  kind: 'VOICE_NOTE',
  slot: null,
  displayName: 'DC-1_voice_note_1.m4a',
  sizeBytes: 1234n,
  contentType: 'audio/mp4',
  uploadStatus: 'UPLOADED',
  createdAt: new Date('2026-12-22T10:00:00Z'),
  meta: null,
  designVersionId: null,
  uploadedById: 'doc',
  ...over,
});

describe('designer brief', () => {
  it('labels Rx answers from the form and option lists', () => {
    const out = rxAnswers(
      { shade: 'A2', material: 'ZIRCONIA', contactTight: true, minThickness: 0.5, extraKey: 'x' },
      [
        { key: 'shade', label: 'Shade', type: 'shade', required: true },
        { key: 'material', label: 'Material', type: 'select', required: true, optionsList: 'MATERIAL' },
        {
          key: 'contactTight',
          label: 'Tight contacts',
          type: 'boolean',
          required: false,
        },
        { key: 'minThickness', label: 'Min thickness', type: 'number', required: false, unit: 'mm' },
        { key: 'unused', label: 'Unused', type: 'text', required: false },
      ],
      new Map([['MATERIAL', new Map([['ZIRCONIA', 'Zirconia (monolithic)']])]]),
    );
    expect(out).toEqual([
      { key: 'shade', label: 'Shade', value: 'A2' },
      { key: 'material', label: 'Material', value: 'Zirconia (monolithic)' },
      { key: 'contactTight', label: 'Tight contacts', value: 'Yes' },
      { key: 'minThickness', label: 'Min thickness', value: '0.5 mm' },
      { key: 'extraKey', label: 'Extra Key', value: 'x' },
    ]);
  });

  it('derives the doctor approval status', () => {
    const base = { status: 'IN_DESIGN', approvedVersionId: null, versions: [], openRevisions: 0 };
    expect(approvalStatus(base)).toBe('NOT_SENT');
    expect(
      approvalStatus({ ...base, status: 'PREVIEW_READY', versions: [{ status: 'PREVIEW_READY' }] }),
    ).toBe('AWAITING_DOCTOR');
    expect(
      approvalStatus({
        ...base,
        status: 'REVISION_REQUESTED',
        versions: [{ status: 'SUPERSEDED' }],
        openRevisions: 1,
      }),
    ).toBe('CHANGES_REQUESTED');
    expect(approvalStatus({ ...base, status: 'PAID', approvedVersionId: 'v1' })).toBe('APPROVED');
  });

  it('groups voice notes / attachments under their change request', () => {
    expect(attachmentFileIds(['a', { fileId: 'b' }, { id: 'c' }, 3, null])).toEqual([
      'a',
      'b',
      'c',
    ]);
    const viaMeta = file({ id: 'v1', meta: { revisionId: 'r1' } });
    const viaComment = file({ id: 'v2' });
    const general = file({ id: 'v3' });
    const { byRevision, general: rest } = filesByRevision(
      [viaMeta, viaComment, general],
      [{ id: 'c1', revisionId: 'r2', attachments: ['v2'] }],
    );
    expect(byRevision.get('r1')?.map((f) => f.id)).toEqual(['v1']);
    expect(byRevision.get('r2')?.map((f) => f.id)).toEqual(['v2']);
    expect(rest.map((f) => f.id)).toEqual(['v3']);
  });

  it('maps files without leaking the upload name; design files get part + teeth', () => {
    const v = toBriefFile(file({ meta: { durationSeconds: 12.5 } }));
    expect(v).toMatchObject({ sizeBytes: 1234, durationSeconds: 12.5, part: null, teeth: [] });
    const crown = toBriefFile(
      file({
        kind: 'OUTPUT_RESTORATION',
        designVersionId: 'dv1',
        displayName: 'DC-1_output_restoration_1.stl',
        originalName: 'CLINIC-LABEL -15-crown_cad.stl',
      }),
    );
    expect(crown).toMatchObject({ part: 'crown', teeth: [15] });
    expect(JSON.stringify(crown)).not.toContain('CLINIC-LABEL');
  });
});

describe('auto-assignment pick', () => {
  const svc = new DesignersService(
    null as never,
    null as never,
    null as never,
    null as never,
    null as never,
  );
  const cand = (
    userId: string,
    active: number,
    p: Partial<NonNullable<Candidate['profile']>> = {},
  ): Candidate => ({
    userId,
    name: userId,
    active,
    profile: {
      userId,
      isFreelancer: false,
      skills: ['crown_bridge'],
      seniority: null,
      timeZone: 'Asia/Kolkata',
      shiftStartMinute: null,
      shiftEndMinute: null,
      capacityPerDay: null,
      maxActiveCases: 4,
      payoutCurrency: null,
      rateCard: null,
      active: true,
      accessExpiresAt: null,
      lastAssignedAt: null,
      chatStrikes: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...p,
    } as NonNullable<Candidate['profile']>,
  });

  it('only designers with the skill, free capacity and an active profile are eligible', () => {
    const pool = [
      cand('full', 4),
      cand('wrong-skill', 0, { skills: ['implant'] }),
      cand('inactive', 0, { active: false }),
      cand('ok', 1),
    ];
    expect(
      svc.eligible(pool, 'crown_bridge', { respectShifts: false }).map((c) => c.userId),
    ).toEqual(['ok']);
  });

  it('SKILL_CAPACITY picks the lowest load, then least recently assigned', () => {
    const a = cand('a', 2); // 50 %
    const b = cand('b', 1, { maxActiveCases: 4, lastAssignedAt: new Date('2026-12-22T09:00:00Z') });
    const c = cand('c', 1, { maxActiveCases: 4, lastAssignedAt: new Date('2026-12-22T08:00:00Z') });
    expect(svc.pick('SKILL_CAPACITY', [a, b, c])?.userId).toBe('c');
    expect(svc.pick('SKILL_CAPACITY', [a, cand('d', 0, { maxActiveCases: 1 })])?.userId).toBe('d');
    expect(svc.pick('ROUND_ROBIN', [a, b, c])?.userId).toBe('a'); // never assigned
    expect(svc.pick('SKILL_CAPACITY', [])).toBeNull();
  });
});
