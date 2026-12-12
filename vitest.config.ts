import { defineConfig } from 'vitest/config';

// Docs: https://vitest.dev/config/
export default defineConfig({
  resolve: { alias: { '@': import.meta.dirname } },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts', 'tests/*.test.ts'],
    setupFiles: ['tests/unit/setup.ts'],
    // DB tests share one in-memory PGlite per file; run files in separate workers.
    pool: 'forks',
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
