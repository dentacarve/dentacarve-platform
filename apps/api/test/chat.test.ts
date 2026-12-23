import { moderateChatMessage, SETTINGS } from '@dd/shared';
import { describe, expect, it, vi } from 'vitest';
import { NoopChatAi, parseVerdict, type ChatAi } from '../src/modules/chat/chat-ai';
import { matchesFilter, sortThreads } from '../src/modules/chat/chat-admin.service';
import {
  attachmentTypeAllowed,
  canSee,
  escalate,
  parseReadMap,
  readAttachments,
  rowFromFilter,
  toDto,
  unreadCount,
  updateReadMap,
  viewerOf,
} from '../src/modules/chat/chat.rules';
import { ChatService } from '../src/modules/chat/chat.service';

const now = new Date('2026-12-22T10:00:00Z');

describe('chat rules: viewer', () => {
  const base = { userId: 'u1', assignedDesignerId: 'd1' };
  it('org members are customers', () => {
    expect(viewerOf({ ...base, isStaff: false, permissions: new Set(['case.view']) })).toBe(
      'customer',
    );
  });
  it('the assigned designer is the designer even with admin rights', () => {
    expect(
      viewerOf({
        ...base,
        userId: 'd1',
        isStaff: true,
        permissions: new Set(['case.view.all', 'chat.moderate']),
      }),
    ).toBe('designer');
  });
  it('other staff with oversight are admins', () => {
    expect(viewerOf({ ...base, isStaff: true, permissions: new Set(['chat.moderate']) })).toBe(
      'admin',
    );
    expect(viewerOf({ ...base, isStaff: true, permissions: new Set(['case.view.all']) })).toBe(
      'admin',
    );
  });
  it('QC (assigned via the guard) are design side', () => {
    expect(viewerOf({ ...base, isStaff: true, permissions: new Set(['case.qc']) })).toBe(
      'designer',
    );
  });
});

describe('chat rules: stored row from the filter', () => {
  it('OK keeps the text and no original', () => {
    const t = 'Reduce 36 by 0.5 mm';
    expect(rowFromFilter(t, moderateChatMessage(t), now)).toEqual({
      body: t,
      originalBody: null,
      moderation: 'OK',
      moderationReasons: [],
      hiddenAt: null,
    });
  });
  it('WARN masks, keeps the original for the admin, stays visible', () => {
    const t = 'see https://example.com/case';
    const r = rowFromFilter(t, moderateChatMessage(t), now);
    expect(r.moderation).toBe('WARN');
    expect(r.body).toBe('see •••');
    expect(r.originalBody).toBe(t);
    expect(r.hiddenAt).toBeNull();
  });
  it('BREACH hides and masks', () => {
    const t = 'call me on 98765 43210, cheaper outside the app';
    const r = rowFromFilter(t, moderateChatMessage(t), now);
    expect(r.moderation).toBe('BREACH');
    expect(r.hiddenAt).toEqual(now);
    expect(r.body).not.toMatch(/98765/);
    expect(r.originalBody).toBe(t);
  });
});

describe('chat rules: AI escalation (only ever up)', () => {
  const v = (verdict: 'ok' | 'warn' | 'breach') => ({
    verdict,
    reasons: ['X'],
    model: 'm',
    at: '',
  });
  it('ok / null change nothing', () => {
    expect(escalate({ moderation: 'OK', reasons: [], hidden: false }, v('ok')).changed).toBe(false);
    expect(escalate({ moderation: 'WARN', reasons: ['URL'], hidden: false }, null).changed).toBe(
      false,
    );
  });
  it('AI breach on a clean message hides it and counts as a new breach', () => {
    const e = escalate({ moderation: 'OK', reasons: [], hidden: false }, v('breach'));
    expect(e).toMatchObject({ changed: true, moderation: 'BREACH', hide: true, newBreach: true });
    expect(e.reasons).toEqual(['AI_FLAG']);
  });
  it('AI breach on an existing breach does not double-strike', () => {
    const e = escalate({ moderation: 'BREACH', reasons: ['PHONE'], hidden: true }, v('breach'));
    expect(e.newBreach).toBe(false);
    expect(e.reasons).toEqual(['PHONE', 'AI_FLAG']);
  });
  it('AI warn raises OK to WARN without hiding', () => {
    expect(escalate({ moderation: 'OK', reasons: [], hidden: false }, v('warn'))).toMatchObject({
      moderation: 'WARN',
      hide: false,
      newBreach: false,
    });
  });
  it('AI cannot lower a BREACH', () => {
    expect(
      escalate({ moderation: 'BREACH', reasons: ['EMAIL'], hidden: true }, v('warn')).moderation,
    ).toBe('BREACH');
  });
});

describe('chat rules: visibility and DTO', () => {
  const msg = {
    id: 'm1',
    caseId: 'c1',
    authorId: 'doc',
    body: 'call ••• please',
    kind: 'TEXT',
    moderation: 'BREACH',
    hiddenAt: now,
    attachments: [
      { fileId: 'f1', kind: 'IMAGE', contentType: 'image/png', sizeBytes: 10 },
      { bad: 1 },
    ],
    designVersionId: null,
    createdAt: now,
  };
  it('hidden messages: sender and admins only', () => {
    expect(canSee(msg, 'customer', 'doc')).toBe(true);
    expect(canSee(msg, 'designer', 'des')).toBe(false);
    expect(canSee(msg, 'admin', 'adm')).toBe(true);
    expect(canSee({ ...msg, hiddenAt: null }, 'designer', 'des')).toBe(true);
  });
  it('no names across the line', () => {
    const forDesigner = toDto(msg, { userId: 'des', authorRole: 'DOCTOR' });
    expect(forDesigner.authorLabel).toBe('Doctor');
    expect(forDesigner.mine).toBe(false);
    const forDoctor = toDto(
      { ...msg, authorId: 'des' },
      { userId: 'doc', authorRole: 'DESIGN_TEAM' },
    );
    expect(forDoctor.authorLabel).toBe('Design team');
    expect(toDto(msg, { userId: 'doc', authorRole: 'DOCTOR' })).toMatchObject({
      mine: true,
      authorLabel: 'You',
      blocked: true,
    });
    expect(JSON.stringify(forDesigner)).not.toMatch(/patient/i);
  });
  it('attachments are sanitised', () => {
    expect(readAttachments(msg.attachments)).toEqual([
      { fileId: 'f1', kind: 'IMAGE', contentType: 'image/png', sizeBytes: 10, durationMs: null },
    ]);
    expect(readAttachments(null)).toEqual([]);
    // A change request stores the file's own kind: its voice note must still play, not show as a picture.
    expect(
      readAttachments([
        { fileId: 'p', kind: 'PHOTO', contentType: 'image/png' },
        { fileId: 'v', kind: 'VOICE_NOTE', contentType: 'audio/x-m4a' },
      ]).map((x) => x.kind),
    ).toEqual(['IMAGE', 'VOICE']);
  });
  it('unread counts others, visible, after the marker', () => {
    const rows = [
      { authorId: 'doc', hiddenAt: null, createdAt: new Date('2026-12-22T09:00:00Z') },
      { authorId: 'doc', hiddenAt: null, createdAt: new Date('2026-12-22T11:00:00Z') },
      { authorId: 'doc', hiddenAt: now, createdAt: new Date('2026-12-22T11:00:00Z') },
      { authorId: 'des', hiddenAt: null, createdAt: new Date('2026-12-22T11:00:00Z') },
    ];
    expect(unreadCount(rows, { userId: 'des', viewer: 'designer', lastReadAt: now })).toBe(1);
    expect(unreadCount(rows, { userId: 'des', viewer: 'designer', lastReadAt: null })).toBe(2);
  });
});

describe('chat rules: read map and attachments', () => {
  it('keeps the newest marker and caps size', () => {
    let m = updateReadMap({}, 'c1', now);
    m = updateReadMap(m, 'c1', new Date('2026-01-01'));
    expect(m.c1).toBe(now.toISOString());
    const big: Record<string, string> = {};
    for (let i = 0; i < 10; i++) big[`c${i}`] = new Date(2026, 0, i + 1).toISOString();
    expect(Object.keys(updateReadMap(big, 'new', now, 5))).toHaveLength(5);
    expect(parseReadMap([1, 2])).toEqual({});
  });
  it('attachment types', () => {
    expect(attachmentTypeAllowed('IMAGE', 'image/jpeg')).toBe(true);
    expect(attachmentTypeAllowed('IMAGE', 'application/pdf')).toBe(false);
    expect(attachmentTypeAllowed('VOICE', 'audio/m4a')).toBe(true);
    expect(attachmentTypeAllowed('VOICE', 'image/png')).toBe(false);
  });
});

describe('chat AI', () => {
  it('parses JSON verdicts defensively', () => {
    expect(parseVerdict('{"verdict":"breach","reasons":["PHONE"]}', 'm')).toMatchObject({
      verdict: 'breach',
      reasons: ['PHONE'],
    });
    expect(parseVerdict('sure: {"verdict":"OK","reasons":[]}', 'm')?.verdict).toBe('ok');
    expect(parseVerdict('{"verdict":"maybe"}', 'm')).toBeNull();
    expect(parseVerdict('not json', 'm')).toBeNull();
  });
  it('no key → no-op', async () => {
    const ai = new NoopChatAi();
    expect(ai.configured).toBe(false);
    expect(await ai.moderate()).toBeNull();
  });
  it('settings default to Haiku 5.5', () => {
    expect(SETTINGS['chat.ai'].default.model).toBe('claude-haiku-5-5');
  });
});

describe('admin chat list', () => {
  const t = (
    o: Partial<{
      red: boolean;
      unreviewed: number;
      lastFlagAt: string | null;
      lastMessageAt: string | null;
      id: string;
    }>,
  ) => ({
    red: false,
    unreviewed: 0,
    lastFlagAt: null,
    lastMessageAt: null,
    id: '',
    ...o,
  });
  it('RED first, then unreviewed, then recent', () => {
    const rows = sortThreads([
      t({ id: 'old', lastMessageAt: '2026-12-01' }),
      t({ id: 'warn', unreviewed: 1, lastFlagAt: '2026-12-02' }),
      t({ id: 'red', red: true, unreviewed: 1, lastFlagAt: '2026-11-01' }),
      t({ id: 'new', lastMessageAt: '2026-12-20' }),
    ]);
    expect(rows.map((r) => r.id)).toEqual(['red', 'warn', 'new', 'old']);
  });
  it('filters', () => {
    const x = { breaches: 1, warnings: 0, unreviewed: 0, reports: 0 };
    expect(matchesFilter(x, 'REPORTED')).toBe(false);
    expect(matchesFilter({ ...x, reports: 1 }, 'REPORTED')).toBe(true);
    expect(matchesFilter(x, 'BREACH')).toBe(true);
    expect(matchesFilter(x, 'WARN')).toBe(false);
    expect(matchesFilter(x, 'UNREVIEWED')).toBe(false);
    expect(matchesFilter(x, 'ALL')).toBe(true);
  });
});

// ── service rules with an in-memory Prisma fake ─────────────────────────────

function fakeService(opts: { ai?: ChatAi; assignedDesignerId?: string | null } = {}) {
  const comments: Record<string, unknown>[] = [];
  const strikes = new Map<string, number>([['des', 0]]);
  const notified: { users: string[]; event: string }[] = [];
  const reports: Record<string, unknown>[] = [];
  const kase = {
    id: 'c1',
    reference: 'DC-10016',
    status: 'IN_DESIGN',
    organizationId: 'org',
    assignedDesignerId: opts.assignedDesignerId === undefined ? 'des' : opts.assignedDesignerId,
    createdById: 'doc',
    prescriberUserId: null,
  };
  const prisma = {
    case: { findUnique: vi.fn(async () => kase) },
    designVersion: { findFirst: vi.fn(async () => null) },
    comment: {
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: `m${comments.length + 1}`,
          attachments: null,
          designVersionId: null,
          aiVerdict: null,
          createdAt: new Date(),
          ...data,
        };
        comments.push(row);
        return row;
      }),
      findUnique: vi.fn(
        async ({ where }: { where: { id: string } }) =>
          comments.find((c) => c.id === where.id) ?? null,
      ),
      findFirst: vi.fn(
        async ({ where }: { where: { id: string; caseId: string } }) =>
          comments.find((c) => c.id === where.id && c.caseId === where.caseId) ?? null,
      ),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const c = comments.find((x) => x.id === where.id)!;
          Object.assign(c, data);
          return c;
        },
      ),
    },
    commentReport: {
      createMany: vi.fn(async ({ data }: { data: Record<string, unknown>[] }) => {
        const fresh = data.filter(
          (d) => !reports.some((r) => r.commentId === d.commentId && r.reporterId === d.reporterId),
        );
        reports.push(...fresh);
        return { count: fresh.length };
      }),
    },
    designerProfile: {
      updateMany: vi.fn(async ({ where }: { where: { userId: string } }) => {
        if (!strikes.has(where.userId)) return { count: 0 };
        strikes.set(where.userId, strikes.get(where.userId)! + 1);
        return { count: 1 };
      }),
    },
    membership: {
      findMany: vi.fn(
        async (q: { where: { organizationId?: string; userId?: { in: string[] } } }) => {
          if (q.where.organizationId)
            return (q.where.userId?.in ?? [])
              .filter((u) => u === 'doc')
              .map((userId) => ({ userId }));
          return [{ userId: 'admin1' }];
        },
      ),
    },
    notification: { count: vi.fn(async () => 0) },
  };
  const settings = {
    get: vi.fn(async (k: string) => (SETTINGS as Record<string, { default: unknown }>)[k]!.default),
  };
  const notifications = {
    notifyUsers: vi.fn(async (users: string[], event: string) => {
      notified.push({ users, event });
    }),
  };
  const audit = { record: vi.fn(async () => undefined) };
  const svc = new ChatService(
    prisma as never,
    {} as never,
    opts.ai ?? new NoopChatAi(),
    settings as never,
    notifications as never,
    audit as never,
  );
  return { svc, comments, reports, strikes, notified, audit };
}

const designerAccess = { orgId: 'org', isStaff: true, permissions: new Set(['case.design']) };
const doctorAccess = { orgId: 'org', isStaff: false, permissions: new Set(['case.view']) };

describe('ChatService.send', () => {
  it('clean message: delivered, counterpart notified, no strike', async () => {
    const f = fakeService();
    const r = await f.svc.send('c1', 'doc', doctorAccess, { body: 'Reduce 36 occlusal by 0.5 mm' });
    expect(r.warning).toBeNull();
    expect(r.message).toMatchObject({
      moderation: 'OK',
      blocked: false,
      authorRole: 'DOCTOR',
      mine: true,
    });
    expect(f.notified).toEqual([{ users: ['des'], event: 'CHAT_MESSAGE' }]);
  });

  it('designer BREACH: hidden, strike, admins alerted, recipient not notified', async () => {
    const f = fakeService();
    const r = await f.svc.send('c1', 'des', designerAccess, {
      body: 'send me the case outside this app, cheaper. whatsapp 98765 43210',
    });
    expect(r.message.blocked).toBe(true);
    expect(r.warning).toMatch(/aren't allowed/);
    expect(r.message.body).not.toMatch(/98765/);
    expect(f.strikes.get('des')).toBe(1);
    expect(f.notified).toEqual([{ users: ['admin1'], event: 'CHAT_BREACH' }]);
    expect(f.comments[0]).toMatchObject({
      originalBody: expect.stringContaining('98765'),
      moderation: 'BREACH',
    });
    expect(f.audit.record).toHaveBeenCalledWith(expect.objectContaining({ action: 'chat.breach' }));
  });

  it('doctor BREACH: hidden, no designer strike', async () => {
    const f = fakeService();
    await f.svc.send('c1', 'doc', doctorAccess, { body: 'my email dr.rao@gmail.com' });
    expect(f.strikes.get('des')).toBe(0);
    expect(f.comments[0]).toMatchObject({ moderation: 'BREACH' });
  });

  it('WARN: delivered masked and the counterpart is notified', async () => {
    const f = fakeService();
    const r = await f.svc.send('c1', 'doc', doctorAccess, { body: 'see https://example.com/case' });
    expect(r.message).toMatchObject({ moderation: 'WARN', blocked: false, body: 'see •••' });
    expect(f.notified[0]?.event).toBe('CHAT_MESSAGE');
  });

  it('no designer yet: nobody to notify', async () => {
    const f = fakeService({ assignedDesignerId: null });
    await f.svc.send('c1', 'doc', doctorAccess, { body: 'hello' });
    expect(f.notified).toEqual([]);
  });

  it('AI check escalates a clean-looking message to a RED breach', async () => {
    const ai: ChatAi = {
      configured: true,
      moderate: vi.fn(async () => ({
        verdict: 'breach' as const,
        reasons: ['OFF_PLATFORM_OFFER'],
        model: 'claude-haiku-5-5',
        at: '',
      })),
      clarify: vi.fn(),
      draftSummary: vi.fn(),
      translate: vi.fn(),
    };
    const f = fakeService({ ai });
    await f.svc.send('c1', 'des', designerAccess, {
      body: 'I can do your future work for less if we talk elsewhere',
    });
    await Promise.all([...f.svc.pending]);
    expect(ai.moderate).toHaveBeenCalled();
    expect(f.comments[0]).toMatchObject({
      moderation: 'BREACH',
      moderationReasons: expect.arrayContaining(['AI_FLAG']),
      aiVerdict: expect.objectContaining({ verdict: 'breach' }),
    });
    expect(f.comments[0]!.hiddenAt).toBeInstanceOf(Date);
    expect(f.strikes.get('des')).toBe(1);
  });
});

describe('ChatService.report', () => {
  const send = async (from: 'doc' | 'des', body: string) => {
    const f = fakeService();
    const r = await f.svc.send('c1', from, from === 'doc' ? doctorAccess : designerAccess, {
      body,
    });
    f.notified.length = 0;
    return { ...f, id: r.message.id };
  };

  it('saves the report, alerts moderators once, and a repeat changes nothing', async () => {
    const f = await send('des', 'You have no idea what you are doing');
    const body = { reason: 'ABUSIVE' as const, note: '  not nice ' };
    expect(await f.svc.report('c1', f.id, 'doc', doctorAccess, body)).toEqual({ reported: true });
    expect(await f.svc.report('c1', f.id, 'doc', doctorAccess, body)).toEqual({ reported: true });
    expect(f.reports).toEqual([
      { commentId: f.id, reporterId: 'doc', reason: 'ABUSIVE', note: 'not nice' },
    ]);
    expect(f.notified).toEqual([{ users: ['admin1'], event: 'CHAT_REPORT' }]);
    expect(f.audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'chat.reported' }),
    );
  });

  it('the designer can report the doctor too', async () => {
    const f = await send('doc', 'Rude words');
    await f.svc.report('c1', f.id, 'des', designerAccess, { reason: 'OTHER' });
    expect(f.reports).toHaveLength(1);
  });

  it('your own message cannot be reported', async () => {
    const f = await send('doc', 'Hello');
    await expect(
      f.svc.report('c1', f.id, 'doc', doctorAccess, { reason: 'SPAM' }),
    ).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
  });

  it('a hidden, missing or other-case message is "not found"', async () => {
    const f = await send('des', 'call me on 98765 43210');
    for (const id of [f.id, 'nope'])
      await expect(
        f.svc.report('c1', id, 'doc', doctorAccess, { reason: 'SPAM' }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(f.reports).toEqual([]);
  });
});
