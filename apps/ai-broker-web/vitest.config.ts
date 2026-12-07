import { defineConfig } from 'vitest/config'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['lib/**/__tests__/**/*.test.ts', 'app/**/__tests__/**/*.test.ts'],
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      // Only the server-side modules the vitest suite can actually reach.
      // Pages and client components are exercised by e2e, not here, so
      // including them would report a coverage number nothing measures.
      include: ['lib/**/*.ts', 'app/api/**/*.ts'],
      exclude: ['**/__tests__/**', '**/*.d.ts', '**/*.gen.ts'],
      all: true,
    },
  },
  resolve: {
    // An array rather than a map: vite matches aliases in order, and a bare
    // `@/` prefix would otherwise swallow `@/packages/*`.
    alias: [
      { find: /^@\/packages\//, replacement: `${resolve(rootDir, '../../packages')}/` },
      { find: /^@\//, replacement: `${resolve(rootDir, '.')}/` },
      // The workspace packages publish from `dist/`, which only exists after a
      // build. Point their subpath exports at the TypeScript sources so route
      // tests run against the same code the app imports without a build step.
      { find: /^investing\/(.*)$/, replacement: `${resolve(rootDir, '../../packages/investing/src')}/$1/index.ts` },
      { find: /^investing$/, replacement: `${resolve(rootDir, '../../packages/investing/src')}/index.ts` },
      { find: /^crypto-wallet\/components$/, replacement: `${resolve(rootDir, '../../packages/crypto-wallet/src')}/components/index.ts` },
      { find: /^crypto-wallet\/privy$/, replacement: `${resolve(rootDir, '../../packages/crypto-wallet/src')}/privy/index.ts` },
      { find: /^crypto-wallet\/send$/, replacement: `${resolve(rootDir, '../../packages/crypto-wallet/src')}/send.ts` },
      { find: /^crypto-wallet\/wallet$/, replacement: `${resolve(rootDir, '../../packages/crypto-wallet/src')}/wallet.ts` },
      { find: /^crypto-wallet$/, replacement: `${resolve(rootDir, '../../packages/crypto-wallet/src')}/index.ts` },
      { find: /^prediction-market\/components$/, replacement: `${resolve(rootDir, '../../packages/prediction-market/src')}/components/index.ts` },
      { find: /^prediction-market\/orders$/, replacement: `${resolve(rootDir, '../../packages/prediction-market/src')}/orders/index.ts` },
      { find: /^prediction-market$/, replacement: `${resolve(rootDir, '../../packages/prediction-market/src')}/index.ts` },
    ],
  },
})
