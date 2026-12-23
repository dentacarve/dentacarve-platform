/**
 * WhatsApp "which clinic?" (Phase 4 polish). A dentist who orders for several
 * clinics and has none pinned gets a numbered list; their files wait in a
 * pending state (per sender, time-limited) until they answer with a number.
 *
 * Pure decision logic (unit tested). The state lives in
 * User.notificationPrefs.whatsappIntake (JSON, no migration) and is read and
 * written under a row lock by WhatsAppIntakeService, so a burst of files
 * can't open two questions.
 */
import type { WaInboundMessage } from './whatsapp-intake.service';
import { t } from './intake-i18n';

/** Held files per question (bounds the JSON; WhatsApp bursts are a handful). */
export const MAX_HELD_MESSAGES = 20;

export interface PendingClinicChoice {
  /** Organisation ids in the order we listed them (1-based in the reply). */
  orgIds: string[];
  /** Messages (files / text) waiting for the answer, oldest first. */
  messages: WaInboundMessage[];
  askedAt: string;
  expiresAt: string;
  /** Invalid answers so far (we re-ask once, then give up). */
  reasks: number;
}

export interface ClinicChoiceState {
  pending?: PendingClinicChoice;
  /** Remembered pick: used without asking until defaultUntil. */
  defaultOrgId?: string;
  defaultUntil?: string;
}

/** Parsed "clinic 2 crown 36" / bare "2" (bare only counts as an answer to a question). */
export interface ClinicPick {
  index: number;
  /** Text after the pick ("crown 36"); '' when the message was only the pick. */
  rest: string;
  /** Said "clinic N" (counts even without an open question). */
  prefixed: boolean;
}

const PICK =
  /^\s*(?:(clinic|practice)\s*(?:no\.?|number|#)?\s*)?(\d{1,2})(?:\s*[.):,-]?\s+([\s\S]*)|\s*[.)]?\s*)$/i;

export function parseClinicPick(text: string): ClinicPick | null {
  const m = PICK.exec(text ?? '');
  if (!m) return null;
  const index = Number(m[2]);
  if (!Number.isInteger(index) || index < 1) return null;
  const prefixed = Boolean(m[1]);
  const rest = (m[3] ?? '').trim();
  // A bare number followed by more words ("36 crown") is a tooth, not a pick.
  if (!prefixed && rest) return null;
  return { index, rest, prefixed };
}

export function readClinicChoiceState(v: unknown): ClinicChoiceState {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const out: ClinicChoiceState = {};
  const p = o.pending as Partial<PendingClinicChoice> | undefined;
  if (
    p &&
    Array.isArray(p.orgIds) &&
    Array.isArray(p.messages) &&
    typeof p.expiresAt === 'string' &&
    typeof p.askedAt === 'string'
  )
    out.pending = {
      orgIds: p.orgIds.filter((x): x is string => typeof x === 'string'),
      messages: p.messages as WaInboundMessage[],
      askedAt: p.askedAt,
      expiresAt: p.expiresAt,
      reasks: typeof p.reasks === 'number' ? p.reasks : 0,
    };
  if (typeof o.defaultOrgId === 'string') out.defaultOrgId = o.defaultOrgId;
  if (typeof o.defaultUntil === 'string') out.defaultUntil = o.defaultUntil;
  return out;
}

export type ClinicDecision =
  /** Put `held` (oldest first) and then this message (with `text`) into the clinic. */
  | {
      kind: 'deliver';
      orgId: string;
      held: WaInboundMessage[];
      /** This message's text with any "clinic N" prefix removed. */
      text: string;
      /** The sender picked just now (reply says so and that it is remembered). */
      picked: boolean;
      /** Files from an earlier, expired question that were dropped. */
      expiredDropped: number;
    }
  /** Ask "which clinic?" (this message is held). */
  | { kind: 'ask'; orgIds: string[]; expiredDropped: number }
  /** Another file while the question is open: held quietly. */
  | { kind: 'held' }
  /** Answer we couldn't use: ask again (once). */
  | { kind: 'reask'; orgIds: string[] }
  /** Second bad answer, or an answer after the time limit: held files dropped. */
  | { kind: 'expired'; dropped: number; reason: 'invalid' | 'timeout' };

export interface ClinicDecisionInput {
  state: ClinicChoiceState;
  /** Eligible clinics in display order (sorted by name). */
  clinicIds: string[];
  message: WaInboundMessage;
  text: string;
  hasMedia: boolean;
  now: Date;
  cfg: { clinicChoiceMinutes: number; rememberClinicHours: number };
}

export function decideClinic(i: ClinicDecisionInput): {
  decision: ClinicDecision;
  state: ClinicChoiceState;
} {
  const now = i.now.getTime();
  const st: ClinicChoiceState = { ...i.state };
  let expiredDropped = 0;
  if (st.pending && Date.parse(st.pending.expiresAt) <= now) {
    expiredDropped = st.pending.messages.length;
    delete st.pending;
  }
  if (
    st.defaultOrgId &&
    (!st.defaultUntil ||
      Date.parse(st.defaultUntil) <= now ||
      !i.clinicIds.includes(st.defaultOrgId))
  ) {
    delete st.defaultOrgId;
    delete st.defaultUntil;
  }
  const pick = parseClinicPick(i.text);
  const remember = (orgId: string): ClinicChoiceState =>
    i.cfg.rememberClinicHours > 0
      ? {
          ...st,
          pending: undefined,
          defaultOrgId: orgId,
          defaultUntil: new Date(now + i.cfg.rememberClinicHours * 3_600_000).toISOString(),
        }
      : { ...st, pending: undefined };
  const clean = (s: ClinicChoiceState): ClinicChoiceState => {
    const out = { ...s };
    if (!out.pending) delete out.pending;
    return out;
  };

  // One clinic: nothing to ask. Strip a "clinic 1" prefix if they used one.
  if (i.clinicIds.length === 1) {
    const held = st.pending?.messages ?? [];
    delete st.pending;
    return {
      decision: {
        kind: 'deliver',
        orgId: i.clinicIds[0]!,
        held,
        text: pick?.prefixed ? pick.rest : i.text,
        picked: false,
        expiredDropped,
      },
      state: clean(st),
    };
  }

  if (st.pending) {
    const p = st.pending;
    const chosen = pick ? p.orgIds[pick.index - 1] : undefined;
    if (pick && chosen && i.clinicIds.includes(chosen))
      return {
        decision: {
          kind: 'deliver',
          orgId: chosen,
          held: p.messages,
          text: pick.rest,
          picked: true,
          expiredDropped: 0,
        },
        state: clean(remember(chosen)),
      };
    if (i.hasMedia) {
      const messages = [...p.messages, i.message].slice(-MAX_HELD_MESSAGES);
      return { decision: { kind: 'held' }, state: { ...st, pending: { ...p, messages } } };
    }
    if (p.reasks < 1)
      return {
        decision: { kind: 'reask', orgIds: p.orgIds },
        state: { ...st, pending: { ...p, reasks: p.reasks + 1 } },
      };
    delete st.pending;
    return {
      decision: { kind: 'expired', dropped: p.messages.length, reason: 'invalid' },
      state: clean(st),
    };
  }

  // An answer to a question that already timed out: say so, don't start a new one.
  if (expiredDropped && pick && !pick.prefixed && !i.hasMedia)
    return {
      decision: { kind: 'expired', dropped: expiredDropped, reason: 'timeout' },
      state: clean(st),
    };

  if (pick?.prefixed) {
    const chosen = i.clinicIds[pick.index - 1];
    if (chosen)
      return {
        decision: {
          kind: 'deliver',
          orgId: chosen,
          held: [],
          text: pick.rest,
          picked: true,
          expiredDropped,
        },
        state: clean(remember(chosen)),
      };
  }

  if (st.defaultOrgId)
    return {
      decision: {
        kind: 'deliver',
        orgId: st.defaultOrgId,
        held: [],
        text: i.text,
        picked: false,
        expiredDropped,
      },
      state: clean(st),
    };

  const pending: PendingClinicChoice = {
    orgIds: [...i.clinicIds],
    messages: [i.message],
    askedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + i.cfg.clinicChoiceMinutes * 60_000).toISOString(),
    reasks: 0,
  };
  return {
    decision: { kind: 'ask', orgIds: pending.orgIds, expiredDropped },
    state: { ...st, pending },
  };
}

/** "Which clinic is this for? Reply 1, 2 or 3: …" */
export function clinicQuestion(
  names: string[],
  minutes: number,
  again = false,
  locale: string | null = 'en',
): string {
  const list = names.map((n, k) => `${k + 1}. ${n}`).join('\n');
  const nums = names.map((_, k) => String(k + 1));
  const replyWith =
    nums.length > 1
      ? t(locale, 'orJoin', { first: nums.slice(0, -1).join(', '), last: nums[nums.length - 1]! })
      : nums[0]!;
  return again
    ? t(locale, 'clinicAskAgain', { replyWith, list })
    : t(locale, 'clinicAsk', { replyWith, list, minutes });
}
