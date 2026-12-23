import path from 'node:path';
import type { NextConfig } from 'next';

const root = path.resolve(__dirname, '../..');
/**
 * @dd/* packages are consumed from their TypeScript source (the `@dd/source`
 * export condition — see README "How the packages are consumed"), so edits in
 * packages/* show up without a rebuild. Turbopack ignores `resolveAlias` for these
 * workspace packages, so the mapping lives in tsconfig `paths` (Turbopack honours
 * those); the webpack alias below covers `next build --webpack`.
 */
const src = (pkg: string, file = 'index.ts') => path.join(root, 'packages', pkg, 'src', file);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@dd/shared', '@dd/api-client', '@dd/design-tokens'],
  outputFileTracingRoot: root,
  turbopack: {
    root,
  },
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      '@dd/shared$': src('shared'),
      '@dd/api-client$': src('api-client'),
      '@dd/design-tokens$': src('design-tokens'),
    };
    return config;
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
