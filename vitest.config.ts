import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@umbral/shared': `${raiz}packages/shared/src/index.ts`,
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['packages/*/tests/**/*.test.ts', 'packages/*/src/**/*.test.ts'],
    // PGlite arranca un Postgres real por suite: damos margen en la primera carga.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    pool: 'forks',
  },
});
