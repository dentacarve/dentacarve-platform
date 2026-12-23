import { config } from '@dd/config/eslint';

export default [
  ...config,
  {
    rules: {
      // Nest DI reads constructor param types via emitDecoratorMetadata:
      // `import type` would erase them and break injection.
      '@typescript-eslint/consistent-type-imports': 'off',
    },
  },
];
