/**
 * Copy the offline 3D viewer bundle (three.js + loaders, built from
 * apps/mobile/viewer/main.js by apps/mobile/scripts/build-viewer.js) into
 * apps/api/assets/viewer/viewer.min.js. The API inlines it into the
 * standalone "Design HTML" file it generates for doctors (review loop).
 *
 *   pnpm --filter @dd/api viewer:asset
 *
 * Same viewer as the app and docs/sample-viewer.html — one source of truth.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const src = path.resolve(__dirname, '../../mobile/src/features/viewer/viewer-bundle.generated.ts');
const out = path.resolve(__dirname, '../assets/viewer/viewer.min.js');
const ts = readFileSync(src, 'utf8');
const m = /export const VIEWER_JS: string = (".*");\s*$/s.exec(ts);
if (!m) throw new Error(`VIEWER_JS not found in ${src} — run the mobile build-viewer script first`);
const js = JSON.parse(m[1]!) as string;
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, js);
console.log(
  `[viewer:asset] wrote ${(js.length / 1024).toFixed(0)} KB → ${path.relative(process.cwd(), out)}`,
);
