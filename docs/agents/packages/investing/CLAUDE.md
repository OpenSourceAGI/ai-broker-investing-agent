# CLAUDE.md — `investing` (umbrella)

`investing` is now an **umbrella** that re-exports the `investing-*` workspace
packages. Prefer importing the focused package (`investing-stocks`,
`investing-trading-agents`, …) for new code; existing `investing` / `investing/<subpath>`
imports keep working via this package.

| Package | Owns (was under `packages/investing/src/…`) |
| --- | --- |
| `investing-core` | `utils/`, shared `TradeSignal` / `StockData` / `StructuredReport` |
| `investing-db` | `db/` |
| `investing-alpaca` | `alpaca/` |
| `investing-stocks` | `stocks/`, `stock-names-data/` |
| `investing-prediction` | `prediction/` |
| `investing-prediction-markets` | `prediction-markets/` |
| `investing-strategy-signals` | `strategy-signals/` |
| `investing-trading-agents` | `trading-agents/` |
| `investing-leaders` | `leaders/` |
| `investing-live-data` | `live-data/` |
| `investing-correlate` | `correlate/` |
| `investing-backtest` | `backtest/` |
| `investing-debate` | `debate-research/`, `llm/` |
| `investing-research` | `qwksearch/`, `trending-topics/` |
| `investing-algo` | `algo-stategies/`, `tradingview/` |
| `investing` | Umbrella re-exports + prediction-market graph adapters |


## Runtime constraint

This package runs **both** on Cloudflare Workers and in plain Node scripts. It
therefore reads the D1 binding off `globalThis.__CLOUDFLARE_ENV__` (set by the
app's `worker/index.ts`) rather than importing `cloudflare:workers`, which only
resolves inside workerd and would break both the Node scripts and the client
bundle. **Do not import `cloudflare:workers` here.**

`drizzle-orm` is a peer dependency — the `db` exports are optional by design.

## Layout

| Directory | Owns |
| --- | --- |
| `trading-agents/` | Agent graph: `agents/`, `tools/`, `graph/`. Has its own `README.md` and `IMPROVEMENTS.md`. |
| `strategy-signals/` | Pure source adapters, proposal/approval/risk contracts, venue/data mappings and paper mocks. `demo.ts` stays out of barrels. |
| `debate-research/` | Bull vs. Bear — markdown `prompts/*.md`, `memory.js`, `llms.js`, FX normalization, health check. Still plain JS. |
| `algo-stategies/` | `algo-strategies.json` + the TradingView scraper. (The directory name is misspelled upstream; leave it.) |
| `alpaca/` | Broker REST client and the Alpaca MCP client |
| `leaders/` | Copy-trading scrapers in `investing-leaders`: ZuluTrade via `client-api.zulutrade.com/connector-hub/leaders`, NVSTLY via `db.nvstly.com/api/market/ranks`. Admin top-traders sync uses rankings-only (`syncNvstlyLeaders`); full order sync is `syncCopyTradingLeadersOrders`. |
| `live-data/` | Dukascopy feed + symbol table (`investing-live-data`). Never call dukascopy-node's `getHistoricalRates`/`getRealTimeRates` directly: their config check compiles with `new Function`, which Cloudflare Workers reject. `dukascopy-client.ts` rebuilds that pipeline from the library's exported pieces, uses `wafMode: "off"` plus browser-like fetch headers (no headless Chrome WAF recovery on Workers), and returns `{ success: false }` on upstream failures so `/api/markets/global` can keep serving stale cache. |
| `correlate/` | Time-series correlation / XGBoost prediction statistics. `xgboost_node` is an optionalDependency (linux/darwin only); use `isXgbAvailable()` and skip train/predict on Windows instead of importing the native module. |
| `prediction/` | Market sync, analysis, API, and its own D1 tables. Syncs upsert and never clear `polymarket_markets` (admin publish state lives in `listing_controls`); `refillMarkets` is the admin refill. Parse `clobTokenIds` with `utils/token-ids.ts` — it is a JSON string, not an array. Bulk sync must use `forEachMarketPage` / `syncAllMarkets` page streaming — never materialize the full Gamma catalog on Workers (`exceededMemory`). The Polymarket data-api **v2** leaderboard (`/v2/leaderboard`) uses snake_case params (`time_period`, `sort_by`, `category`) and **cursor** paging — never `/v1/leaderboard` or `offset`. Go through `buildLeaderboardUrl` / `fetchLeaderboardPages`. Use global `fetch`, not `node-fetch` (Workers). |
| `prediction-markets/` | Bookmaker / event-analysis / mapper agents, Polymarket order bots, venue clients, arbitrage. MIT — keep its `LICENSE` file. |
| `stocks/`, `stock-names-data/` | Instruments, name resolution, and `strategies/` — deterministic, signal-only strategies over OHLCV bars (e.g. `evaluateEmaCrossover`, a port of the Pine "Long Only EMA" strategy) that return `TradeSignal[]` and never place orders |
| `qwksearch/`, `trending-topics/` | News/web research feeding the news analyst |
| `llm/` | Shared provider calls |
| `db/` | Drizzle schema, D1 client, `d1-http` client |

## Commands

For third-party integration work, run every install/check/demo in Docker from
the repository root with `bash devdocs/third-party-integration/harness/run.sh`
and one of `install`, `test`, `test-root`, `tsc`, `build`, `coverage`, `demo`, `pack`.
Never install into or execute against host node_modules. The harness stages a
credential-excluded checkout and checks offline on pinned Bun 1.3.11.

```bash
cd packages/investing
bun run test              # vitest
bun run test:debate       # the debate suite — slow, network-shaped
bun run build             # rebuild before the app can see your change
```

Data-import and sync scripts (`import:leaders`, `import:stocks`,
`sync:high-volume-markets`, `sync:trade-history`) talk to live venues and D1.
Read [`devdocs/sync-scripts.md`](../../../../devdocs/sync-scripts.md) and
[`devdocs/HIGH_VOLUME_SYNC_GUIDE.md`](../../../../devdocs/HIGH_VOLUME_SYNC_GUIDE.md)
before running one; they are not idempotent no-ops.

## Rules

- Rebuild after editing — the app consumes `dist/`, not `src/`.
- A threshold or position-size change needs a test pinning the new number.
- Treat venue responses, scraped leaderboards and LLM output as untrusted input;
  validate before anything reaches an order path.
- Source time and holdings come from the run context; never assume prior orders
  filled. Execute one approved portfolio leg per run and refresh actual snapshots.
- Strategy prices retain precision; only execution requires whole cents. Weighted
  average holding costs can be fractional. Probability means genuine P(YES).
- BLOCK and malformed judge output force HOLD; REDUCE and Fund Manager quantities
  are binding caps. Red flags are advisory. See the integration overview and
  `devdocs/third-party-integration/skills/integrate-trading-bot/SKILL.md`.
