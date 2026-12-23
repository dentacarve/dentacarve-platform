/** The admin area in the app must offer the same sections, to the same people, as the website. */
const fs = require('fs');
const path = require('path');
const { OPEN_TAPS, REVEAL_TAPS, tapOutcome } = require('../src/admin/tapGate');

const read = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');
function items(source) {
  const re =
    /href: '([^']+)',\s*label: '([^']+)',(?:\s*icon: [^,]+,)?\s*group: '([^']+)',(?:\s*icon: [^,]+,)?\s*permissions: ([^\n]+?),?\n/g;
  return [...source.matchAll(re)].map((m) => ({
    href: m[1],
    label: m[2],
    group: m[3],
    permissions: m[4].replace(/\s/g, ''),
  }));
}

describe('admin menu', () => {
  it('matches the website section by section', () => {
    const web = read('../../web/src/lib/nav.ts');
    const site = items(web.slice(web.indexOf('ADMIN_NAV'), web.indexOf('DESIGNER_NAV')));
    const app = items(read('../src/admin/menu.ts'));
    expect(site.length).toBeGreaterThan(25);
    expect(app).toEqual(site);
  });

  it('has a real screen for every section', () => {
    const dir = path.join(__dirname, '../src/admin/screens');
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.tsx')))
      expect([f, fs.readFileSync(path.join(dir, f), 'utf8').includes('Not built yet')]).toEqual([
        f,
        false,
      ]);
  });
});

describe('hidden entry', () => {
  it('opens after 5 taps on a listed phone only', () => {
    expect(tapOutcome(OPEN_TAPS - 1, true)).toBe('wait');
    expect(tapOutcome(OPEN_TAPS, true)).toBe('open');
    expect(tapOutcome(OPEN_TAPS, false)).toBe('wait');
    expect(tapOutcome(OPEN_TAPS, null)).toBe('wait');
  });
  it('shows the device ID after 12 taps on any other phone', () => {
    expect(tapOutcome(REVEAL_TAPS - 1, false)).toBe('wait');
    expect(tapOutcome(REVEAL_TAPS, false)).toBe('reveal');
    expect(tapOutcome(REVEAL_TAPS, null)).toBe('reveal');
  });
});
