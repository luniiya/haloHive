import { defineConfig, type Plugin } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import { dirname, resolve, sep } from 'node:path';

import baseConfig from './vitest.config';

const __dirname = dirname(fileURLToPath(import.meta.url));
const cliSrc = resolve(__dirname, '../cli/src');
const serverSrc = resolve(__dirname, 'sources');

/**
 * Server and CLI both use `@/`, each for its own src. Integration tests that drive real CLI code
 * against real server routes import both, so `@/` follows the importing file. (The tests are
 * excluded from tsconfig, so vite-tsconfig-paths does not resolve `@/` inside them.)
 */
function cliAtAliasPlugin(): Plugin {
  return {
    name: 'halohive-cli-at-alias',
    enforce: 'pre',
    async resolveId(source, importer) {
      if (!source.startsWith('@/') || !importer) return null;
      const root = importer.startsWith(cliSrc + sep) ? cliSrc : importer.startsWith(serverSrc + sep) ? serverSrc : null;
      if (!root) return null;
      return await this.resolve(resolve(root, source.slice(2)), importer, { skipSelf: true });
    },
  };
}

// Spread instead of mergeConfig: mergeConfig concatenates include/exclude, and the base excludes
// integration tests.
export default defineConfig({
  ...baseConfig,
  plugins: [cliAtAliasPlugin(), ...(baseConfig.plugins ?? [])],
  test: {
    ...baseConfig.test,
    include: ['sources/**/*.integration.test.ts'],
    exclude: ['**/node_modules/**'],
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
