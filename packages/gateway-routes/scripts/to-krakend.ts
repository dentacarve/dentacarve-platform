/**
 * Writes infra/krakend/krakend.json from the neutral routes + the API route
 * manifest (generated/api-routes.json, refreshed by `pnpm --filter @dd/api gateway:routes`).
 *
 *   pnpm --filter @dd/gateway-routes krakend                 # origin/secret from env at runtime
 *   pnpm --filter @dd/gateway-routes krakend --stdout        # print instead of writing
 *   CORS_ORIGINS=https://app.example.com pnpm … krakend      # bake CORS origins in
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { type ApiRoute, toKrakend } from '../src/krakend';

const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(readFileSync(path.join(root, 'generated/api-routes.json'), 'utf8')) as {
  routes: ApiRoute[];
};
const corsOrigins = (process.env.CORS_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const config = toKrakend({ corsOrigins, gatewaySecretFromEnv: true }, manifest.routes);
const json = JSON.stringify(config, null, 2) + '\n';
if (process.argv.includes('--stdout')) process.stdout.write(json);
else {
  const out = path.resolve(root, '../../infra/krakend/krakend.json');
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, json);
  process.stdout.write(
    `wrote ${path.relative(process.cwd(), out)} (${(config.endpoints as unknown[]).length} endpoints)\n`,
  );
}
