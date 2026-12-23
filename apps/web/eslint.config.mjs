import { config as base } from '@dd/config/eslint';
import next from 'eslint-config-next';

export default [
  ...base,
  ...next,
  {
    rules: {
      // The base config already enforces these through typescript-eslint.
      'react/no-unescaped-entities': 'off',
    },
  },
  { ignores: ['.next/**', 'playwright-report/**', 'test-results/**', 'next-env.d.ts'] },
];
