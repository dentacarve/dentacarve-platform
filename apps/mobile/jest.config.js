/**
 * Unit tests for pure logic (formatting, upload planning, env, order rules).
 * Runs in node with babel-preset-expo; workspace packages resolve to their TS
 * source through the `@dd/source` export condition.
 */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/__tests__'],
  transform: { '^.+\\.[jt]sx?$': ['babel-jest', { configFile: './babel.config.js' }] },
  transformIgnorePatterns: ['/node_modules/(?!(@dd)/)'],
  testEnvironmentOptions: { customExportConditions: ['@dd/source', 'require', 'default'] },
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
};
