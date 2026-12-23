import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts', native: 'src/native.ts', tailwind: 'src/tailwind.ts' },
  format: ['cjs', 'esm'],
  dts: true,
  sourcemap: true,
  clean: true,
  target: 'es2020',
  // `clean` wipes dist on every (watch) rebuild, so regenerate the CSS/JSON
  // assets each time — otherwise `pnpm dev` deletes dist/theme.css and the web
  // build fails.
  onSuccess: 'tsx scripts/build-assets.ts',
});
