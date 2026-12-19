import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { cdnAdapter } from "@vinext/cloudflare/cache/cdn-adapter";
import mdx from "fumadocs-mdx/vite";
import { type Plugin, defineConfig } from "vite";
import vinext from "vinext";
import * as mdxConfig from "./source.config";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
// Monorepo root: workspace packages live in <root>/packages.
const monorepoRoot = path.resolve(projectRoot, "../..");
const require = createRequire(import.meta.url);
// `entities` may be hoisted to the workspace root, so resolve it instead of
// assuming a local node_modules directory.
const entitiesEscape = require.resolve("entities/escape");

const investingSrc = path.resolve(monorepoRoot, "packages/investing/src");
const investingStocksSrc = path.resolve(monorepoRoot, "packages/investing-stocks/src");
const cryptoWalletSrc = path.resolve(monorepoRoot, "packages/crypto-wallet/src");
const predictionMarketSrc = path.resolve(monorepoRoot, "packages/internal-markets/src");
const fumadocsPlugin = await mdx(mdxConfig);

/**
 * Fumadocs emits JSON collection imports with query strings. In vinext/RSC
 * builds those IDs can bypass Vite's standard JSON plugin, so load the raw
 * JSON early and wrap any remaining JSON payload as an ES module after the
 * Fumadocs transform. This mirrors the Cloudflare vinext template and keeps
 * docs generation compatible with Workers builds.
 */
function fumadocsJsonLoad(): Plugin {
  return {
    name: "fumadocs-json-load",
    enforce: "pre",
    resolveId(id) {
      if (id.match(/\.json\?.*collection=/)) return id;
      return null;
    },
    load(id) {
      if (!id.match(/\.json\?.*collection=/)) return null;
      const filePath = id.split("?")[0];
      try {
        return { code: readFileSync(filePath, "utf8"), map: null };
      } catch {
        return { code: "{}", map: null };
      }
    },
  };
}

function fumadocsJsonWrap(): Plugin {
  return {
    name: "fumadocs-json-wrap",
    transform(code, id) {
      if (!id.match(/\.json\?.*collection=/)) return null;
      const trimmed = code.trim();
      if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return null;
      try {
        return { code: `export default ${JSON.stringify(JSON.parse(trimmed))}`, map: null };
      } catch {
        return null;
      }
    },
  };
}

/**
 * `investing/stocks` has a server entry (full ticker dataset) and a trimmed
 * client entry. `resolve.alias` can't vary per environment, so this resolves
 * the specifier itself. `enforce: "pre"` also keeps the broader `investing`
 * alias below from claiming `investing/stocks` first.
 */
function investingStocksEntry(): Plugin {
  const entries = {
    client: path.join(investingStocksSrc, "stock-names-client.ts"),
    server: path.join(investingStocksSrc, "index.ts"),
  };
  return {
    name: "investing-stocks-entry",
    enforce: "pre",
    resolveId(source) {
      if (source !== "investing/stocks") return null;
      return this.environment.name === "client" ? entries.client : entries.server;
    },
  };
}

export default defineConfig({
  // Polyfill CJS globals used by a few Node-oriented dependencies when they
  // are bundled into the Cloudflare Workers runtime.
  define: {
    __filename: JSON.stringify("/"),
    __dirname: JSON.stringify("/"),
  },
  plugins: [
    investingStocksEntry(),
    fumadocsJsonLoad(),
    // Generates `.source/*` from source.config.ts and compiles content/docs.
    fumadocsPlugin,
    fumadocsJsonWrap(),
    vinext({
      // Page-level ISR served straight from the Cloudflare edge cache, so
      // there is no namespace to provision. Add
      // `data: kvDataAdapter()` (plus a VINEXT_KV_CACHE binding) if the
      // `"use cache"` / `unstable_cache` data cache is needed later.
      cache: { cdn: cdnAdapter() },
      // Inlined instead of a next.config file so the Vite config is the single
      // source of truth for the build.
      nextConfig: {
        images: {
          unoptimized: true,
        },
        // Workspace packages consumed straight from TypeScript source.
        transpilePackages: [
          "indicatorts",
          "investing",
          "investing-core",
          "investing-db",
          "investing-alpaca",
          "investing-stocks",
          "investing-prediction",
          "investing-prediction-markets",
          "investing-strategy-signals",
          "investing-trading-agents",
          "investing-leaders",
          "investing-live-data",
          "investing-correlate",
          "investing-backtest",
          "investing-debate",
          "investing-research",
          "investing-algo",
          "crypto-wallet",
          "internal-markets",
          "prediction-market",
        ],
        reactStrictMode: true,
      },
    }),
    cloudflare({
      viteEnvironment: { name: "rsc", childEnvironments: ["ssr"] },
    }),
  ],
  resolve: {
    alias: {
      investing: path.join(investingSrc, "index.ts"),
      "investing-core": path.resolve(monorepoRoot, "packages/investing-core/src/index.ts"),
      "investing-db": path.resolve(monorepoRoot, "packages/investing-db/src/index.ts"),
      "investing-alpaca": path.resolve(monorepoRoot, "packages/investing-alpaca/src/index.ts"),
      "investing-stocks": path.resolve(monorepoRoot, "packages/investing-stocks/src/index.ts"),
      "investing-prediction": path.resolve(monorepoRoot, "packages/investing-prediction/src/index.ts"),
      "investing-prediction-markets": path.resolve(monorepoRoot, "packages/investing-prediction-markets/src/index.ts"),
      "investing-strategy-signals": path.resolve(monorepoRoot, "packages/investing-strategy-signals/src/index.ts"),
      "investing-trading-agents": path.resolve(monorepoRoot, "packages/investing-trading-agents/src/index.ts"),
      "investing-leaders": path.resolve(monorepoRoot, "packages/investing-leaders/src/index.ts"),
      "investing-live-data": path.resolve(monorepoRoot, "packages/investing-live-data/src/index.ts"),
      "investing-correlate": path.resolve(monorepoRoot, "packages/investing-correlate/src/index.ts"),
      "investing-backtest": path.resolve(monorepoRoot, "packages/investing-backtest/src/index.ts"),
      "investing-debate": path.resolve(monorepoRoot, "packages/investing-debate/src/index.ts"),
      "investing-research": path.resolve(monorepoRoot, "packages/investing-research/src/index.ts"),
      "investing-algo": path.resolve(monorepoRoot, "packages/investing-algo/src/index.ts"),
      // Subpaths before the bare name: the first matching alias wins.
      "crypto-wallet/components": path.join(cryptoWalletSrc, "components/index.ts"),
      "crypto-wallet/privy": path.join(cryptoWalletSrc, "privy/index.ts"),
      "crypto-wallet/send": path.join(cryptoWalletSrc, "send.ts"),
      "crypto-wallet/wallet": path.join(cryptoWalletSrc, "wallet.ts"),
      "crypto-wallet": path.join(cryptoWalletSrc, "index.ts"),
      "internal-markets/components": path.join(predictionMarketSrc, "components/index.ts"),
      "internal-markets/orders": path.join(predictionMarketSrc, "orders/index.ts"),
      "internal-markets": path.join(predictionMarketSrc, "index.ts"),
      "prediction-market/components": path.join(predictionMarketSrc, "components/index.ts"),
      "prediction-market/orders": path.join(predictionMarketSrc, "orders/index.ts"),
      "prediction-market": path.join(predictionMarketSrc, "index.ts"),
      "entities/escape": entitiesEscape,
      // Emitted by the fumadocs-mdx Vite plugin into `.source/`.
      "fumadocs-mdx:collections/server": path.join(projectRoot, ".source/server.ts"),
    },
  },
});
