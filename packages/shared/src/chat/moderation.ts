/**
 * Deterministic chat filter (designer ↔ doctor case chat).
 *
 * Goal: nobody can move a case off the platform from inside the chat. No phone
 * numbers, e-mails, UPI ids, links, social handles or "deal with me directly"
 * offers. Shared so the mobile/web composer can warn BEFORE sending; the API
 * runs the same function and is the one that enforces.
 *
 * Levels:
 *  - OK     — delivered as typed.
 *  - WARN   — delivered with the risky spans masked ("•••"), flagged for the admin.
 *  - BREACH — hidden from the recipient, flagged RED for the admin, designer strike.
 *
 * Dental text must pass untouched: tooth numbers (36, 11-13, "11 12 21 22"),
 * measurements (0.5 mm, 40 µm), shades (A2), case references (DC-10016), dates.
 */

export const CHAT_MASK = '•••';

export const CHAT_MODERATION_LEVELS = ['OK', 'WARN', 'BREACH'] as const;
export type ChatModerationLevel = (typeof CHAT_MODERATION_LEVELS)[number];

export const CHAT_MODERATION_REASONS = [
  /** Phone number (any formatting, +country codes). */
  'PHONE',
  /** Digits spelled out as words (English / Hindi transliteration). */
  'NUMBER_WORDS',
  /** E-mail address, incl. "name at gmail dot com". */
  'EMAIL',
  /** UPI / payment id (name@bank). */
  'UPI',
  /** Link or bare domain. */
  'URL',
  /** @handle. */
  'SOCIAL_HANDLE',
  /** WhatsApp / Telegram / Instagram / Facebook … */
  'CONTACT_APP',
  /** "call me", "my number", "contact me" … */
  'CONTACT_REQUEST',
  /** "outside the app", "cheaper", "pay me directly", "personally" … */
  'OFF_PLATFORM_OFFER',
  /** "my clinic name", "my name is" … */
  'IDENTITY',
  /** Admin-configured extra keyword. */
  'CUSTOM_KEYWORD',
  /** Raised by the AI check after the message was saved. */
  'AI_FLAG',
] as const;
export type ChatModerationReason = (typeof CHAT_MODERATION_REASONS)[number];

/** Reasons that are contact details on their own: always BREACH. */
export const HARD_REASONS: readonly ChatModerationReason[] = [
  'PHONE',
  'NUMBER_WORDS',
  'EMAIL',
  'UPI',
];

export const CHAT_REASON_LABELS: Record<ChatModerationReason, string> = {
  PHONE: 'Phone number',
  NUMBER_WORDS: 'Number spelled out',
  EMAIL: 'E-mail address',
  UPI: 'UPI / payment id',
  URL: 'Link',
  SOCIAL_HANDLE: '@handle',
  CONTACT_APP: 'Messaging / social app',
  CONTACT_REQUEST: 'Asked for contact',
  OFF_PLATFORM_OFFER: 'Off-platform offer',
  IDENTITY: 'Identity details',
  CUSTOM_KEYWORD: 'Blocked keyword',
  AI_FLAG: 'Flagged by AI',
};

export interface ChatFilterOptions {
  /** Extra blocked words/phrases (admin setting), matched case-insensitively as whole words. */
  extraKeywords?: readonly string[];
  /** Domains that may be linked (e.g. our own). Sub-domains included. */
  allowedDomains?: readonly string[];
}

export interface ChatFilterMatch {
  reason: ChatModerationReason;
  start: number;
  end: number;
  text: string;
}

export interface ChatFilterResult {
  level: ChatModerationLevel;
  reasons: ChatModerationReason[];
  /** Text with every masked span replaced by CHAT_MASK. Equals the input when nothing was masked. */
  masked: string;
  matches: ChatFilterMatch[];
}

export const DEFAULT_ALLOWED_DOMAINS = ['dentacarve.com'] as const;

// ── helpers ────────────────────────────────────────────────────────────────

function findAll(
  text: string,
  re: RegExp,
  reason: ChatModerationReason,
  accept: (m: RegExpExecArray) => boolean = () => true,
  group = 0,
): ChatFilterMatch[] {
  const out: ChatFilterMatch[] = [];
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  let m: RegExpExecArray | null;
  while ((m = g.exec(text))) {
    if (m[0].length === 0) {
      g.lastIndex++;
      continue;
    }
    if (!accept(m)) continue;
    const t = m[group] ?? m[0];
    const start = m.index + (group ? m[0].indexOf(t) : 0);
    out.push({ reason, start, end: start + t.length, text: t });
  }
  return out;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whole-word / whole-phrase matcher; spaces in the phrase match any run of spaces / punctuation. */
function phraseRe(phrases: readonly string[]): RegExp {
  const body = phrases
    .map((p) =>
      p
        .trim()
        .split(/\s+/)
        .map((w) => (w.startsWith('re:') ? w.slice(3) : escapeRe(w)))
        .join('[\\s\\-_.,]+'),
    )
    .join('|');
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${body})(?![\\p{L}\\p{N}])`, 'giu');
}

// ── vocabularies ───────────────────────────────────────────────────────────

const CONTACT_APPS = [
  'whatsapp',
  'whats app',
  'whatsap',
  'watsapp',
  'watsap',
  'whtsapp',
  'wtsapp',
  'wtsp',
  'wapp',
  'wa.me',
  'telegram',
  'tele gram',
  't.me',
  'insta',
  'instagram',
  'ig handle',
  'facebook',
  'fb',
  'messenger',
  'snapchat',
  'snap chat',
  'linkedin',
  'skype',
  'wechat',
  'gmail',
  'hotmail',
  'yahoo mail',
  'outlook.com',
  'gpay',
  'google pay',
  'phonepe',
  'phone pe',
  'paytm',
];

const CONTACT_REQUESTS = [
  'call me',
  'ring me',
  'text me',
  'message me',
  'msg me',
  'ping me',
  'dm me',
  'mail me',
  'email me',
  'e-mail me',
  'contact me',
  'reach me',
  'reach out to me',
  'reach out directly',
  'my number',
  'my mobile',
  'my cell',
  'my phone',
  'my contact',
  'my email',
  'my e-mail',
  'my mail',
  'my mail id',
  'my id',
  'your number',
  'ur number',
  'your mobile',
  'your phone',
  'your email',
  'your e-mail',
  'your contact',
  'your whatsapp',
  'phone number',
  'phone no',
  'mobile number',
  'mobile no',
  'contact number',
  'contact details',
  'contact info',
  'send me your',
  'give me your',
  'share your number',
  'share your contact',
  // Hindi / Hinglish
  'apna number',
  'number do',
  'number de',
  'number dedo',
  'number bhejo',
  'number bhej',
  're:call\\s+kar(?:o|na|ein|en|iye|ke)',
  're:baat\\s+kar(?:o|na|ein|en|te|iye)',
  're:phone\\s+kar(?:o|na|ein|en|iye)',
];

const OFF_PLATFORM = [
  'outside the app',
  'outside this app',
  'outside of the app',
  'outside the platform',
  'outside this platform',
  'outside dentacarve',
  'off the platform',
  'off platform',
  'off-platform',
  'off the app',
  'without the app',
  'without this app',
  'without dentacarve',
  'bypass',
  'cheaper',
  'cheap rate',
  'cheaper rate',
  'lower price',
  'lower rate',
  'better price',
  'better rate',
  'discount',
  'personally',
  'in private',
  'privately',
  'pay me',
  'pay directly',
  'pay me directly',
  'paid directly',
  'deal directly',
  'deal direct',
  'direct deal',
  'work directly',
  'work direct',
  'contact directly',
  'contact me directly',
  'directly with me',
  'direct with me',
  'side work',
  'side deal',
  'side job',
  'my own rate',
  'my rate',
  'no commission',
  'without commission',
  'commission free',
  // Hindi / Hinglish
  'sasta',
  'saste',
  'sasti',
  'app ke bahar',
  'bahar se',
  'bahar milo',
];

const IDENTITY = [
  'my clinic name',
  'clinic name is',
  'our clinic name',
  'my clinic is',
  'my name is',
  'my full name',
  'i am dr',
  "i'm dr",
  'this is dr',
  'my lab name',
  'my lab is',
  'my address',
  'my office address',
  'my company',
  'my website',
  'my firm',
  'mera naam',
];

/** Spoken digits. Ambiguous English words ("do", "no", "sat", "tin", "che", "ek") only count inside a run. */
const NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  // Hindi transliteration
  shunya: 0,
  shoonya: 0,
  sunya: 0,
  sifar: 0,
  ek: 1,
  do: 2,
  teen: 3,
  tin: 3,
  char: 4,
  chaar: 4,
  chār: 4,
  paanch: 5,
  panch: 5,
  pach: 5,
  chhe: 6,
  chhah: 6,
  chah: 6,
  che: 6,
  chhai: 6,
  saat: 7,
  sat: 7,
  aath: 8,
  aat: 8,
  ath: 8,
  nau: 9,
  nao: 9,
};
/** "double five" = 55, "triple nine" = 999. */
const MULTIPLIERS: Record<string, number> = { double: 2, triple: 3 };

/** Messaging / social domains: a link to one is a BREACH. */
const CONTACT_DOMAINS = [
  'wa.me',
  'whatsapp.com',
  't.me',
  'telegram.me',
  'telegram.org',
  'instagram.com',
  'instagr.am',
  'facebook.com',
  'fb.com',
  'fb.me',
  'm.me',
  'linkedin.com',
  'snapchat.com',
  'skype.com',
];

const TLDS =
  'com|in|net|org|io|co|me|app|link|ly|gg|info|biz|xyz|dev|ai|us|uk|ca|au|site|online|store|shop|tech|page|clinic|dental|health|care';

/** Valid FDI tooth numbers (permanent 11–48, primary 51–85). */
function isFdi(n: string): boolean {
  if (!/^\d{2}$/.test(n)) return false;
  const q = Number(n[0]);
  const t = Number(n[1]);
  if (q >= 1 && q <= 4) return t >= 1 && t <= 8;
  if (q >= 5 && q <= 8) return t >= 1 && t <= 5;
  return false;
}

// ── detectors ──────────────────────────────────────────────────────────────

const EMAIL_RE =
  /[a-z0-9][a-z0-9._%+-]*\s*(?:@|\(\s*at\s*\)|\[\s*at\s*\]|\{\s*at\s*\}|\s+at\s+)\s*[a-z0-9-]+(?:\s*(?:\.|\(\s*dot\s*\)|\[\s*dot\s*\]|\{\s*dot\s*\}|\s+dot\s+)\s*[a-z0-9-]+)*\s*(?:\.|\(\s*dot\s*\)|\[\s*dot\s*\]|\{\s*dot\s*\}|\s+dot\s+)\s*(?:com|in|net|org|co|io|me|edu|gov|info|biz|uk|us|ai|app)(?![a-z])/gi;

function detectEmails(text: string): ChatFilterMatch[] {
  return findAll(text, EMAIL_RE, 'EMAIL', (m) => {
    // " at " / " dot " spelled forms must include a mail-ish provider or a real "@"/"(at)" marker,
    // so "look at the margin dot in 36" does not trip it.
    const s = m[0].toLowerCase();
    if (/@|\(\s*at|\[\s*at|\{\s*at/.test(s)) return true;
    return (
      /\b(?:gmail|yahoo|hotmail|outlook|rediff|icloud|proton|live|mail|ymail|aol)\b/.test(s) ||
      /\s+dot\s+/.test(s)
    );
  });
}

/** name@bank (no TLD): UPI ids. Runs after e-mails; overlaps are merged later. */
const UPI_RE =
  /(?<![\w@])[a-z0-9][a-z0-9._-]{1,}@[a-z][a-z0-9]{1,}(?![\w.@]*\.[a-z]{2,})(?![\w@])/gi;
function detectUpi(text: string): ChatFilterMatch[] {
  return findAll(text, UPI_RE, 'UPI');
}

const HANDLE_RE = /(?<![\w@.])@[a-z0-9_](?:[a-z0-9_.]{1,28}[a-z0-9_])?(?![\w@])/gi;
function detectHandles(text: string): ChatFilterMatch[] {
  return findAll(text, HANDLE_RE, 'SOCIAL_HANDLE');
}

function hostOf(url: string): string {
  return url
    .replace(/^[a-z]+:\/\//i, '')
    .replace(/^www\./i, '')
    .split(/[/?#:\s]/)[0]!
    .toLowerCase();
}

function domainAllowed(host: string, allowed: readonly string[]): boolean {
  return allowed.some((d) => host === d || host.endsWith(`.${d}`));
}

function detectUrls(text: string, allowed: readonly string[]): ChatFilterMatch[] {
  const out: ChatFilterMatch[] = [];
  const re = new RegExp(
    `(?:\\b(?:https?:\\/\\/|www\\.)[^\\s<>"']+)|(?<![\\w@.-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:${TLDS})(?![a-z0-9-])(?:\\/[^\\s<>"']*)?`,
    'gi',
  );
  for (const m of findAll(text, re, 'URL')) {
    const host = hostOf(m.text);
    if (domainAllowed(host, allowed)) continue;
    out.push(m);
    if (CONTACT_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`)))
      out.push({ ...m, reason: 'CONTACT_APP' });
  }
  return out;
}

const DATE_RE = /^(?:\d{1,2}[-.]\d{1,2}[-.]\d{2,4}|\d{4}[-.]\d{1,2}[-.]\d{1,2})$/;

/** Digit runs with phone-style separators (space - . ( ) ) and 7–15 digits. */
function detectPhones(text: string): ChatFilterMatch[] {
  const re = /(?<![\p{L}\p{N}])\+?\(?\d[\d\s\-.()]{4,}\d(?![\p{L}\p{N}])/gu;
  return findAll(text, re, 'PHONE', (m) => {
    const tokens = m[0].trim().split(/\s+/).filter(Boolean);
    // Dates ("22-12-2026") and decimal measurements ("0.55") inside the run don't count.
    const rest = tokens.filter((t) => !DATE_RE.test(t) && !/^\(?\d{1,3}\.\d{1,3}\)?$/.test(t));
    const digits = rest.join('').replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) return false;
    // "11 12 21 22" / "11-13-14-15": a list of tooth numbers.
    const groups = rest
      .join(' ')
      .split(/[\s\-.()]+/)
      .filter(Boolean);
    if (groups.length >= 2 && groups.every(isFdi)) return false;
    return true;
  });
}

interface Tok {
  word: string;
  start: number;
  end: number;
}

/** Runs of spoken digits ("nine eight seven …", "nau aath saat", "98765 four three two one"). */
function detectNumberWords(text: string): ChatFilterMatch[] {
  const toks: Tok[] = [];
  const re = /[\p{L}\p{N}]+/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) toks.push({ word: m[0], start: m.index, end: m.index + m[0].length });
  const out: ChatFilterMatch[] = [];
  let i = 0;
  while (i < toks.length) {
    let j = i;
    let digits = 0;
    let words = 0;
    let pendingMult = 0;
    while (j < toks.length) {
      const t = toks[j]!;
      // Only spaces / commas / dashes / dots between tokens keep the run going.
      if (j > i) {
        const gap = text.slice(toks[j - 1]!.end, t.start);
        if (!/^[\s,\-.]*$/.test(gap)) break;
      }
      const w = t.word.toLowerCase();
      if (/^\d+$/.test(w)) {
        if (w.length > 10) break;
        digits += w.length * (pendingMult || 1);
        pendingMult = 0;
      } else if (w in NUMBER_WORDS) {
        digits += pendingMult || 1;
        words++;
        pendingMult = 0;
      } else if (w in MULTIPLIERS) {
        pendingMult = MULTIPLIERS[w]!;
        words++;
      } else break;
      j++;
    }
    // At least 4 spoken digits and 7+ digit-equivalents in total: someone is dictating a number.
    if (j > i && words >= 4 && digits >= 7) {
      const start = toks[i]!.start;
      const end = toks[j - 1]!.end;
      out.push({ reason: 'NUMBER_WORDS', start, end, text: text.slice(start, end) });
      i = j;
    } else i = Math.max(i + 1, i);
  }
  return out;
}

function detectPhrases(
  text: string,
  phrases: readonly string[],
  reason: ChatModerationReason,
): ChatFilterMatch[] {
  if (phrases.length === 0) return [];
  return findAll(text, phraseRe(phrases), reason);
}

// ── main ───────────────────────────────────────────────────────────────────

/** Reasons whose matched text is masked. Phrases ("call me", "cheaper") stay readable for context. */
const MASKED: ReadonlySet<ChatModerationReason> = new Set([
  'PHONE',
  'NUMBER_WORDS',
  'EMAIL',
  'UPI',
  'URL',
  'SOCIAL_HANDLE',
  'CONTACT_APP',
]);

function maskText(text: string, matches: ChatFilterMatch[]): string {
  const spans = matches
    .filter((m) => MASKED.has(m.reason))
    .map((m) => [m.start, m.end] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const s of spans) {
    const last = merged[merged.length - 1];
    if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]);
    else merged.push([s[0], s[1]]);
  }
  let out = '';
  let pos = 0;
  for (const [a, b] of merged) {
    out += text.slice(pos, a) + CHAT_MASK;
    pos = b;
  }
  return out + text.slice(pos);
}

/** Decide the level from the reason set (also used when the AI adds reasons). */
export function levelFor(reasons: readonly ChatModerationReason[]): ChatModerationLevel {
  if (reasons.length === 0) return 'OK';
  const r = new Set(reasons);
  if (HARD_REASONS.some((h) => r.has(h))) return 'BREACH';
  const contact = r.has('CONTACT_REQUEST') || r.has('CONTACT_APP') || r.has('SOCIAL_HANDLE');
  if (r.has('OFF_PLATFORM_OFFER') && contact) return 'BREACH';
  if (r.has('CONTACT_APP') && r.has('CONTACT_REQUEST')) return 'BREACH';
  if (r.has('URL') && r.has('CONTACT_APP')) return 'BREACH';
  if (r.has('IDENTITY') && contact) return 'BREACH';
  return 'WARN';
}

/** Run the deterministic filter over one chat message. */
export function moderateChatMessage(input: string, opts: ChatFilterOptions = {}): ChatFilterResult {
  const text = input ?? '';
  const allowed = opts.allowedDomains ?? DEFAULT_ALLOWED_DOMAINS;
  const emails = detectEmails(text);
  const urls = detectUrls(text, allowed).filter(
    // "dr.rao@gmail.com" → the e-mail, not "gmail.com" as a link.
    (u) => !emails.some((e) => u.start >= e.start && u.end <= e.end),
  );
  const upi = detectUpi(text).filter(
    (u) => !emails.some((e) => u.start < e.end && e.start < u.end),
  );
  const handles = detectHandles(text);
  const phones = detectPhones(text);
  const spoken = detectNumberWords(text);
  const matches: ChatFilterMatch[] = [
    ...phones,
    ...spoken,
    ...emails,
    ...upi,
    ...urls,
    ...handles,
    ...detectPhrases(text, CONTACT_APPS, 'CONTACT_APP'),
    ...detectPhrases(text, CONTACT_REQUESTS, 'CONTACT_REQUEST'),
    ...detectPhrases(text, OFF_PLATFORM, 'OFF_PLATFORM_OFFER'),
    ...detectPhrases(text, IDENTITY, 'IDENTITY'),
    ...detectPhrases(
      text,
      (opts.extraKeywords ?? []).map((k) => k.trim()).filter((k) => k.length >= 2),
      'CUSTOM_KEYWORD',
    ),
  ].sort((a, b) => a.start - b.start);
  const reasons = CHAT_MODERATION_REASONS.filter((r) => matches.some((m) => m.reason === r));
  const level = levelFor(reasons);
  return { level, reasons, masked: level === 'OK' ? text : maskText(text, matches), matches };
}

/** Short user-facing explanation for the composer warning / sender banner. */
export function chatWarningText(
  result: Pick<ChatFilterResult, 'level' | 'reasons'>,
): string | null {
  if (result.level === 'OK') return null;
  if (result.level === 'BREACH')
    return "Contact details aren't allowed in chat. Keep the conversation about the case. This message won't be delivered.";
  return 'Contact details, links and off-platform offers are hidden. Keep the conversation about the case.';
}
