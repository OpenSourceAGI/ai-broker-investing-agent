import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.mjs'],
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      // Still emit LCOV when a subset of tests fail so merge-coverage /
      // Codecov can attribute this app's measured scripts.
      reportOnFailure: true,
      include: ['scripts/**/*.mjs'],
      all: true,
    },
  },
});
