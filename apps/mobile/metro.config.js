const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

// Stamp git branch + build env into src/config/build-config.generated.ts and
// regenerate the 3D viewer bundle before any source is bundled. metro.config.js
// is loaded by every bundle invocation (Metro dev server, Xcode "Bundle React
// Native code and images", Gradle createBundle*JsAndAssets), so this covers
// debug runs and release builds alike (pattern from the earlier app).
require('./scripts/write-build-config');
require('./scripts/build-viewer');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// pnpm monorepo: watch the whole workspace so edits in packages/* fast-refresh,
// and resolve from the app's node_modules first, then the root.
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];
// @dd/* packages expose their TypeScript source under the `react-native`
// export condition — Metro reads it directly (no build step needed).
config.resolver.unstable_enablePackageExports = true;
config.resolver.unstable_conditionNames = ['react-native', 'require', 'default'];

module.exports = config;
