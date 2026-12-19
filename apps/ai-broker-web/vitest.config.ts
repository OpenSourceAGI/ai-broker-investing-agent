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
      // Still emit LCOV when a subset of tests fail so merge-coverage /
      // Codecov can attribute whatever this app did measure.
      reportOnFailure: true,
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
      { find: /^investing-core$/, replacement: `${resolve(rootDir, '../../packages/investing-core/src')}/index.ts` },
      { find: /^investing-db$/, replacement: `${resolve(rootDir, '../../packages/investing-db/src')}/index.ts` },
      { find: /^investing-alpaca$/, replacement: `${resolve(rootDir, '../../packages/investing-alpaca/src')}/index.ts` },
      { find: /^investing-stocks$/, replacement: `${resolve(rootDir, '../../packages/investing-stocks/src')}/index.ts` },
      { find: /^investing-stocks\/(.*)$/, replacement: `${resolve(rootDir, '../../packages/investing-stocks/src')}/$1` },
      { find: /^investing-prediction$/, replacement: `${resolve(rootDir, '../../packages/investing-prediction/src')}/index.ts` },
      { find: /^investing-prediction-markets$/, replacement: `${resolve(rootDir, '../../packages/investing-prediction-markets/src')}/index.ts` },
      { find: /^investing-strategy-signals$/, replacement: `${resolve(rootDir, '../../packages/investing-strategy-signals/src')}/index.ts` },
      { find: /^investing-trading-agents$/, replacement: `${resolve(rootDir, '../../packages/investing-trading-agents/src')}/index.ts` },
      { find: /^investing-leaders$/, replacement: `${resolve(rootDir, '../../packages/investing-leaders/src')}/index.ts` },
      { find: /^investing-live-data$/, replacement: `${resolve(rootDir, '../../packages/investing-live-data/src')}/index.ts` },
      { find: /^investing-correlate$/, replacement: `${resolve(rootDir, '../../packages/investing-correlate/src')}/index.ts` },
      { find: /^investing-backtest$/, replacement: `${resolve(rootDir, '../../packages/investing-backtest/src')}/index.ts` },
      { find: /^investing-debate$/, replacement: `${resolve(rootDir, '../../packages/investing-debate/src')}/index.ts` },
      { find: /^investing-research$/, replacement: `${resolve(rootDir, '../../packages/investing-research/src')}/index.ts` },
      { find: /^investing-algo\/(.*)$/, replacement: `${resolve(rootDir, '../../packages/investing-algo/src')}/$1` },
      { find: /^investing-algo$/, replacement: `${resolve(rootDir, '../../packages/investing-algo/src')}/index.ts` },

      { find: /^crypto-wallet\/components$/, replacement: `${resolve(rootDir, '../../packages/crypto-wallet/src')}/components/index.ts` },
      { find: /^crypto-wallet\/privy$/, replacement: `${resolve(rootDir, '../../packages/crypto-wallet/src')}/privy/index.ts` },
      { find: /^crypto-wallet\/send$/, replacement: `${resolve(rootDir, '../../packages/crypto-wallet/src')}/send.ts` },
      { find: /^crypto-wallet\/wallet$/, replacement: `${resolve(rootDir, '../../packages/crypto-wallet/src')}/wallet.ts` },
      { find: /^crypto-wallet$/, replacement: `${resolve(rootDir, '../../packages/crypto-wallet/src')}/index.ts` },
      { find: /^internal-markets\/components$/, replacement: `${resolve(rootDir, '../../packages/internal-markets/src')}/components/index.ts` },
      { find: /^internal-markets\/orders$/, replacement: `${resolve(rootDir, '../../packages/internal-markets/src')}/orders/index.ts` },
      { find: /^internal-markets$/, replacement: `${resolve(rootDir, '../../packages/internal-markets/src')}/index.ts` },
      { find: /^prediction-market\/components$/, replacement: `${resolve(rootDir, '../../packages/internal-markets/src')}/components/index.ts` },
      { find: /^prediction-market\/orders$/, replacement: `${resolve(rootDir, '../../packages/internal-markets/src')}/orders/index.ts` },
      { find: /^prediction-market$/, replacement: `${resolve(rootDir, '../../packages/internal-markets/src')}/index.ts` },
    ],
  },
})
