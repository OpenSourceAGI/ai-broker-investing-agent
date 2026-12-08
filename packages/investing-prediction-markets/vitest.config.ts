import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["test/**/*.test.ts", "src/**/__tests__/**/*.test.ts"],
    testTimeout: 180000,
    hookTimeout: 30000,
    teardownTimeout: 10000,
    isolate: true,
    pool: "forks",
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      reportsDirectory: "./coverage",
      include: ["src/**/*.{ts,js}"],
      exclude: ["src/**/__tests__/**", "src/**/*.d.ts"],
      all: true,
    },
  },
  resolve: {
    alias: [
      { find: /^$investing-prediction-markets$/, replacement: path.resolve(__dirname, "./src/index.ts") },
      { find: /^$investing-prediction-markets\/(.*)$/, replacement: path.resolve(__dirname, "./src/$1") },
      { find: /^investing-core$/, replacement: path.resolve(__dirname, "../investing-core/src/index.ts") },
      { find: /^investing-db$/, replacement: path.resolve(__dirname, "../investing-db/src/index.ts") },
      { find: /^investing-alpaca$/, replacement: path.resolve(__dirname, "../investing-alpaca/src/index.ts") },
      { find: /^investing-stocks$/, replacement: path.resolve(__dirname, "../investing-stocks/src/index.ts") },
      { find: /^investing-prediction$/, replacement: path.resolve(__dirname, "../investing-prediction/src/index.ts") },
      { find: /^investing-prediction-markets$/, replacement: path.resolve(__dirname, "../investing-prediction-markets/src/index.ts") },
      { find: /^investing-strategy-signals$/, replacement: path.resolve(__dirname, "../investing-strategy-signals/src/index.ts") },
      { find: /^investing-strategy-signals\/(.*)$/, replacement: path.resolve(__dirname, "../investing-strategy-signals/src/$1") },
      { find: /^investing-trading-agents$/, replacement: path.resolve(__dirname, "../investing-trading-agents/src/index.ts") },
      { find: /^investing-trading-agents\/(.*)$/, replacement: path.resolve(__dirname, "../investing-trading-agents/src/$1") },
      { find: /^investing-leaders$/, replacement: path.resolve(__dirname, "../investing-leaders/src/index.ts") },
      { find: /^investing-live-data$/, replacement: path.resolve(__dirname, "../investing-live-data/src/index.ts") },
      { find: /^investing-correlate$/, replacement: path.resolve(__dirname, "../investing-correlate/src/index.ts") },
      { find: /^investing-backtest$/, replacement: path.resolve(__dirname, "../investing-backtest/src/index.ts") },
      { find: /^investing-debate$/, replacement: path.resolve(__dirname, "../investing-debate/src/index.ts") },
      { find: /^investing-research$/, replacement: path.resolve(__dirname, "../investing-research/src/index.ts") },
      { find: /^investing-algo$/, replacement: path.resolve(__dirname, "../investing-algo/src/index.ts") },
      { find: /^investing$/, replacement: path.resolve(__dirname, "../investing/src/index.ts") },
      { find: "@", replacement: path.resolve(__dirname, "./src") },
    ],
  },
});
