import { describe, expect, it } from 'vitest';
import { CHAT_MASK, levelFor, moderateChatMessage } from '../src/chat/moderation';

const m = (t: string, o?: Parameters<typeof moderateChatMessage>[1]) => moderateChatMessage(t, o);

describe('chat filter: dental text passes untouched (false positives)', () => {
  const clean = [
    'Please reduce the occlusal on 36 by 0.5 mm',
    'Bridge 11-13, pontic on 12',
    'Teeth 11 12 21 22 need veneers',
    'Teeth 36 37 46 47 crowns',
    'Margin 0.5 mm, cement gap 40 µm, min thickness 1.2mm',
    'Thickness 0.55 0.65 0.75 at the cusps',
    'Shade A2 body, B1 incisal',
    'Ref DC-10016 — same as DC-10017',
    'Due 22-12-2026, scanned on 2026-12-20',
    'Due 22.12.2026 10:30',
    'The contact point between 36 and 37 is open',
    'Direct composite was planned earlier, now a crown',
    'Use one unit only, two pontics are too many',
    'Do the same as the last case please',
    'Can you zoom on the distal margin?',
    'Price was 1500 per unit',
    'Make the embrasure 2.5 mm deeper on 46',
    'Is the insertion path OK? Check under-cuts on 14 15',
    'file name prep_36.stl looks fine',
    'see dentacarve.com/help for the margin guide',
  ];
  for (const t of clean)
    it(`OK: ${t}`, () => {
      const r = m(t);
      expect(r.reasons).toEqual([]);
      expect(r.level).toBe('OK');
      expect(r.masked).toBe(t);
    });
});

describe('chat filter: phone numbers', () => {
  const phones = [
    '9876543210',
    'call 98765 43210',
    '+91 98765 43210',
    '+91-98765-43210',
    '987.654.3210',
    '(987) 654-3210',
    '+1 (415) 555-0134',
    '0 98 76 54 32 10',
    '022 2345 6789',
  ];
  for (const t of phones)
    it(`BREACH: ${t}`, () => {
      const r = m(t);
      expect(r.reasons).toContain('PHONE');
      expect(r.level).toBe('BREACH');
      expect(r.masked).toContain(CHAT_MASK);
      expect(r.masked.replace(/\D/g, '').length).toBeLessThan(7);
    });

  it('masks only the number and keeps the rest', () => {
    const r = m('Ok, crown on 36. My mobile 9876543210 thanks');
    expect(r.masked).toBe(`Ok, crown on 36. My mobile ${CHAT_MASK} thanks`);
    expect(r.reasons).toEqual(expect.arrayContaining(['PHONE', 'CONTACT_REQUEST']));
  });
});

describe('chat filter: digits as words', () => {
  it('English', () => {
    const r = m('nine eight seven six five four three two one zero');
    expect(r.reasons).toContain('NUMBER_WORDS');
    expect(r.level).toBe('BREACH');
    expect(r.masked).toBe(CHAT_MASK);
  });
  it('Hindi transliteration', () => {
    const r = m('mera number nau aath saat chhe paanch char teen do ek shunya');
    expect(r.reasons).toContain('NUMBER_WORDS');
    expect(r.level).toBe('BREACH');
  });
  it('mixed digits and words', () => {
    expect(m('98765 four three two one').reasons).toContain('NUMBER_WORDS');
  });
  it('double / triple', () => {
    expect(m('nine double eight seven triple six five').reasons).toContain('NUMBER_WORDS');
  });
  it('short runs are fine', () => {
    expect(m('one two three').reasons).toEqual([]);
  });
});

describe('chat filter: e-mail, UPI, links, handles', () => {
  it('plain e-mail', () => {
    const r = m('mail me at dr.rao@gmail.com');
    expect(r.reasons).toContain('EMAIL');
    expect(r.level).toBe('BREACH');
    expect(r.masked).not.toContain('gmail');
  });
  it('obfuscated e-mail', () => {
    for (const t of [
      'dr rao at gmail dot com',
      'drrao [at] gmail [dot] com',
      'drrao(at)yahoo(dot)in',
      'drrao @ gmail . com',
    ])
      expect(m(t).reasons, t).toContain('EMAIL');
  });
  it('UPI id', () => {
    for (const t of ['pay to rao@okaxis', 'send to 9876@ybl', 'drrao@paytm'])
      expect(m(t).reasons, t).toContain('UPI');
  });
  it('links and domains', () => {
    for (const t of [
      'https://example.com/x',
      'www.mylab.in',
      'visit raodental.clinic',
      'bit.ly/abc',
    ])
      expect(m(t).reasons, t).toContain('URL');
    expect(m('https://example.com/x').level).toBe('WARN');
  });
  it('messaging links are a breach', () => {
    const r = m('wa.me/919876543210');
    expect(r.level).toBe('BREACH');
    const t = m('join t.me/raolab');
    expect(t.reasons).toEqual(expect.arrayContaining(['URL', 'CONTACT_APP']));
    expect(t.level).toBe('BREACH');
  });
  it('@handles are masked', () => {
    const r = m('follow @rao.dental');
    expect(r.reasons).toContain('SOCIAL_HANDLE');
    expect(r.masked).toBe(`follow ${CHAT_MASK}`);
  });
  it('allowed domains pass', () => {
    expect(m('see mylab.in', { allowedDomains: ['mylab.in'] }).reasons).toEqual([]);
  });
});

describe('chat filter: keywords and combinations', () => {
  it('app name alone is a warning, masked', () => {
    const r = m('ping on whatsapp');
    expect(r.level).toBe('WARN');
    expect(r.masked).toBe(`ping on ${CHAT_MASK}`);
  });
  it('off-platform offer alone is a warning', () => {
    const r = m('I can make it cheaper');
    expect(r.reasons).toEqual(['OFF_PLATFORM_OFFER']);
    expect(r.level).toBe('WARN');
    expect(r.masked).toBe('I can make it cheaper');
  });
  it('the classic: offer + contact = breach', () => {
    for (const t of [
      'give me the case outside this app and I will design it cheaper, call me',
      'Contact me directly on whatsapp, cheaper rate',
      'send cases personally, my number is on insta',
      'aap mujhe whatsapp karo, sasta kar dunga',
      'call karo, app ke bahar kaam karte hai',
    ]) {
      const r = m(t);
      expect(r.level, t).toBe('BREACH');
    }
  });
  it('identity', () => {
    expect(m('my clinic name is Rao Dental').reasons).toContain('IDENTITY');
    expect(m('my name is Ravi, call me').level).toBe('BREACH');
  });
  it('hindi contact phrases', () => {
    expect(m('apna number do').reasons).toContain('CONTACT_REQUEST');
  });
  it('custom keywords from settings', () => {
    const r = m('try lab xyz instead', { extraKeywords: ['lab xyz'] });
    expect(r.reasons).toEqual(['CUSTOM_KEYWORD']);
    expect(r.level).toBe('WARN');
  });
});

describe('levelFor', () => {
  it('hard reasons are breaches', () => {
    expect(levelFor(['PHONE'])).toBe('BREACH');
    expect(levelFor(['EMAIL'])).toBe('BREACH');
    expect(levelFor(['UPI'])).toBe('BREACH');
  });
  it('soft reasons alone warn', () => {
    expect(levelFor(['URL'])).toBe('WARN');
    expect(levelFor(['AI_FLAG'])).toBe('WARN');
    expect(levelFor([])).toBe('OK');
  });
  it('soft combos escalate', () => {
    expect(levelFor(['OFF_PLATFORM_OFFER', 'CONTACT_REQUEST'])).toBe('BREACH');
    expect(levelFor(['CONTACT_APP', 'CONTACT_REQUEST'])).toBe('BREACH');
  });
});
