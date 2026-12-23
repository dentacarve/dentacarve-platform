import { config } from '@dd/config/eslint';

export default [
  ...config,
  {
    ignores: [
      'ios/**',
      'android/**',
      'viewer/**',
      'scripts/**',
      '**/*.generated.ts',
      'index.js',
      '*.config.js',
    ],
  },
  { languageOptions: { globals: { __DEV__: 'readonly' } } },
];
