/**
 * Regenerates the procedural demo STL fixtures (no patient data — synthetic
 * geometry). Run: pnpm --filter @dd/api exec tsx prisma/fixtures/generate.ts
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { generateToothStl } from '../../src/modules/cases/stl';

const dir = __dirname;
const files: Record<string, Buffer> = {
  'sample-tooth-crown.stl': generateToothStl({
    seed: 1,
    header: 'DentaCarve demo: designed crown (synthetic)',
  }),
  'sample-prep-scan.stl': generateToothStl({
    seed: 2,
    header: 'DentaCarve demo: prep scan (synthetic)',
  }),
  'sample-opposing-scan.stl': generateToothStl({
    seed: 3,
    header: 'DentaCarve demo: opposing scan (synthetic)',
  }),
  'sample-bite-scan.stl': generateToothStl({
    seed: 4,
    header: 'DentaCarve demo: bite scan (synthetic)',
  }),
};
for (const [name, buf] of Object.entries(files)) {
  writeFileSync(path.join(dir, name), buf);
  console.info(`${name}: ${buf.length} bytes`);
}
