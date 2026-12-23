/** Writes dist/tokens.css, dist/theme.css (Tailwind v4) and dist/tokens.json. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tailwindV4ThemeCss, tokensCss, tokensJson } from '../src/css';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
mkdirSync(dist, { recursive: true });
writeFileSync(join(dist, 'tokens.css'), tokensCss());
writeFileSync(join(dist, 'theme.css'), tailwindV4ThemeCss());
writeFileSync(join(dist, 'tokens.json'), JSON.stringify(tokensJson(), null, 2) + '\n');
console.info('design-tokens: wrote dist/tokens.css, dist/theme.css, dist/tokens.json');
