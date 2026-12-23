/**
 * Every literal t('ns.key') used in the app exists in the English source
 * (JS so it can read the source tree without @types/node in the TS project).
 */
const fs = require('fs');
const path = require('path');
const { hasKey, DICTIONARIES } = require('../src/i18n/core');

test('every literal t("…") key used in the app exists in English', () => {
  const root = path.join(__dirname, '../src');
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) {
        if (e.name !== 'locales' && e.name !== 'mock') walk(p);
      } else if (/\.tsx?$/.test(e.name)) files.push(p);
    }
  };
  walk(root);
  const namespaces = new Set(Object.keys(DICTIONARIES.en));
  const missing = [];
  let checked = 0;
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) {
      const key = m[1];
      if (!key.includes('.') || !namespaces.has(key.split('.')[0])) continue;
      checked++;
      if (!hasKey(key, 'en')) missing.push(`${path.relative(root, f)}: ${key}`);
    }
  }
  expect(checked).toBeGreaterThan(200);
  expect(missing).toEqual([]);
});
