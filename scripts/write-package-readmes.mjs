#!/usr/bin/env node
// One-shot generator used for INV-14 package npm READMEs.
// Re-run only when intentionally regenerating all packages/<name>/README.md files.

import { writeFileSync } from 'node:fs'
import { buildBadges } from './generate-package-readme-badges.mjs'

const REPO = 'https://github.com/OpenSourceAGI/ai-broker-investing-agent'
const MONOREPO_NOTE = `This package lives in the [AI Broker Investing Agent](${REPO}) Bun + Turborepo monorepo. Prefer \`bun\` over npm/yarn. Consumers use the built \`dist/\` — rebuild after local edits (\`bunx turbo run build --filter=<package>\`).`

function installBlock(name, { privatePkg = false } = {}) {
  if (privatePkg) {
    return `## Installation

This is a **private workspace package**. Use it from the monorepo (or a git dependency), not as a public npm install:

\`\`\`bash
# from the monorepo root
bun install
bunx turbo run build --filter=${name}
\`\`\`

\`\`\`ts
import { /* … */ } from "${name}"
\`\`\``
  }
  return `## Installation

\`\`\`bash
bun add ${name}
# or
npm install ${name}
# or
pnpm add ${name}
\`\`\`

From this monorepo (workspace link):

\`\`\`bash
bun install
bunx turbo run build --filter=${name}
\`\`\``
}

function scriptsBlock(filter, extras = []) {
  const lines = [
    '```bash',
    `bunx turbo run build --filter=${filter}`,
    `bunx turbo run test --filter=${filter}`,
    `bunx turbo run type-check --filter=${filter}`,
    ...extras,
    '```',
  ]
  return `## Scripts\n\n${lines.join('\n')}`
}

function related(...items) {
  return `## Related\n\n${items.map((i) => `- ${i}`).join('\n')}`
}

function licenseSection(kind) {
  if (kind === 'prosper') {
    return `## License\n\n[PROSPER](https://rights.institute/prosper) — see the repository [\`LICENSE.md\`](${REPO}/blob/master/LICENSE.md).`
  }
  if (kind === 'mit') {
    return `## License\n\nMIT — see this package and/or the repository license files.`
  }
  if (kind === 'kuest') {
    return `## License\n\nKuest Modified MIT + Commons Clause. Production deployments must keep authentic Kuest contracts and orderbook modules. See \`LICENSE\` and \`NOTICE\` in this package.`
  }
  return `## License\n\nSee the repository [\`LICENSE.md\`](${REPO}/blob/master/LICENSE.md).`
}

const pkgs = []

pkgs.push({
  dir: 'packages/investing',
  content: `${buildBadges({ npmName: 'investing', dir: 'packages/investing', license: 'prosper', npm: true, tech: ['Bun', 'TypeScript', 'Vitest', 'Drizzle ORM', 'Zod'] })}

# investing

Umbrella TypeScript library for investment analysis, trading automation, and financial data. It **re-exports** the focused \`investing-*\` workspace packages so existing \`investing\` / \`investing/<subpath>\` imports keep working.

> **Prefer focused packages for new code** (\`investing-stocks\`, \`investing-trading-agents\`, …). See [\`PATH_MAP.md\`](./PATH_MAP.md) for the split map.

${MONOREPO_NOTE}

## Features

- Multi-agent trading research graph (analysts, bull/bear researchers, trader, risk, fund manager)
- Stock quotes, history, SEC filings, and signal-only strategies
- Prediction-market sync, agents, venue clients, and cross-venue arbitrage
- Alpaca broker REST + MCP clients
- Copy-trading leaderboards (ZuluTrade, NVSTLY)
- Dukascopy live/FX data (Workers-safe client)
- Backtest catalog, correlation / XGBoost stats, debate research, news helpers

${installBlock('investing')}

## Quick start

\`\`\`ts
import { createAlpacaClient, getQuote } from "investing"

const alpaca = createAlpacaClient({ paper: true })
const account = await alpaca.getAccount()

const quote = await getQuote("AAPL")
console.log(quote)
\`\`\`

\`\`\`ts
import {
  runEventAnalysisAgent,
  findArbitrage,
  getEvents,
} from "investing/prediction-markets"
\`\`\`

\`\`\`ts
import { TradingAgentsGraph } from "investing/trading-agents"
\`\`\`

## Subpath exports

| Import | Package behind it |
| --- | --- |
| \`investing\` | Re-exports core barrels (db, correlate, trading-agents, alpaca, stocks, prediction, prediction-markets, algo, leaders, debate, research, strategy-signals) |
| \`investing/alpaca\` | \`investing-alpaca\` |
| \`investing/stocks\` | \`investing-stocks\` |
| \`investing/prediction\` | \`investing-prediction\` |
| \`investing/prediction-markets\` | \`investing-prediction-markets\` |
| \`investing/trading-agents\` | \`investing-trading-agents\` |
| \`investing/constants\` | Shared constants / data helpers |
| \`investing/utils\` | Shared utils |
| \`investing/data/*\` | Packaged JSON data files |

## Workspace packages

| Package | Role |
| --- | --- |
| [\`investing-core\`](../investing-core) | Shared types (\`TradeSignal\`, \`StockData\`, \`StructuredReport\`) + logger |
| [\`investing-db\`](../investing-db) | Drizzle/D1 schema and client |
| [\`investing-alpaca\`](../investing-alpaca) | Alpaca REST + MCP |
| [\`investing-stocks\`](../investing-stocks) | Quotes, filings, signal-only strategies |
| [\`investing-prediction\`](../investing-prediction) | Polymarket sync / analysis / D1 helpers |
| [\`investing-prediction-markets\`](../investing-prediction-markets) | Agents, venues, arbitrage, paper strategies |
| [\`investing-strategy-signals\`](../investing-strategy-signals) | Normalized signals, risk/proposal contracts |
| [\`investing-trading-agents\`](../investing-trading-agents) | LangGraph multi-agent system |
| [\`investing-leaders\`](../investing-leaders) | Copy-trading leaderboards |
| [\`investing-live-data\`](../investing-live-data) | Dukascopy client |
| [\`investing-correlate\`](../investing-correlate) | Rolling stats / XGBoost |
| [\`investing-backtest\`](../investing-backtest) | Backtest catalog and runners |
| [\`investing-debate\`](../investing-debate) | Bull vs Bear debate helpers |
| [\`investing-research\`](../investing-research) | qwksearch + Wikipedia pageviews |
| [\`investing-algo\`](../investing-algo) | Algo catalog / TradingView scraper |

## Environment variables

Common keys (all optional depending on which surface you call):

\`\`\`env
ALPACA_API_KEY=
ALPACA_SECRET=
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GOOGLE_API_KEY=
GROQ_API_KEY=
XAI_API_KEY=
CLOUDFLARE_ACCOUNT_ID=       # D1 over HTTP outside Workers
CLOUDFLARE_D1_TOKEN=
CLOUDFLARE_DATABASE_ID=
\`\`\`

Broker and LLM keys belong in Worker secrets in production — never commit them.

## Database (optional)

\`drizzle-orm\` is a **peer dependency**. On Cloudflare Workers the client uses the \`DB\` binding; outside Workers it can reach the same D1 database over Cloudflare's REST API.

\`\`\`ts
import { db, positions } from "investing"
const rows = await db.select().from(positions).limit(10)
\`\`\`

## Demos

From \`packages/investing\` (after workspace install/build):

\`\`\`bash
bun run demo:kalshi-momentum
bun run demo:strategy-signals
bun run demo:spread-aware-momentum
bun run demo:ema-crossover
bun run demo:btc-live
\`\`\`

Third-party strategy-signal integration (credential-free paper demo in Docker):

\`\`\`bash
bash devdocs/third-party-integration/harness/run.sh install
bash devdocs/third-party-integration/harness/run.sh demo
\`\`\`

See [\`THIRD_PARTY_NOTICES.md\`](./THIRD_PARTY_NOTICES.md) and the [integration overview](../../devdocs/third-party-trading-bots-overview.md).

${scriptsBlock('investing', ['bun run demo:kalshi-momentum'])}

${related(
  `[Monorepo overview](${REPO}/blob/master/docs/agents/architecture/overview.md)`,
  `[Trading architecture](${REPO}/blob/master/docs/agents/architecture/trading.md)`,
  `[Agent note](../../docs/agents/packages/investing/CLAUDE.md)`,
  `[Published docs](https://docs.autoinvestment.broker/)`,
)}

${licenseSection('prosper')}
`,
})

function investingPkg({
  name,
  title,
  description,
  features,
  usage,
  api,
  env,
  tech = ['Bun', 'TypeScript', 'Vitest'],
  notes,
  relatedExtra = [],
}) {
  pkgs.push({
    dir: `packages/${name}`,
    content: `${buildBadges({ npmName: name, dir: `packages/${name}`, license: 'prosper', npm: true, tech })}

# ${title}

${description}

${MONOREPO_NOTE}

Also available via the [\`investing\`](../investing) umbrella re-exports for backward-compatible imports.

## Features

${features.map((f) => `- ${f}`).join('\n')}

${installBlock(name)}

## Usage

${usage}

${api ? `## API surface\n\n${api}\n` : ''}
${env ? `## Environment\n\n${env}\n` : ''}
${notes ? `## Notes\n\n${notes}\n` : ''}
${scriptsBlock(name)}

${related(
  `[\`investing\` umbrella](../investing)`,
  `[\`PATH_MAP.md\`](../investing/PATH_MAP.md)`,
  ...relatedExtra,
)}

${licenseSection('prosper')}
`,
  })
}

investingPkg({
  name: 'investing-core',
  title: 'investing-core',
  description:
    'Shared investing utilities and **core trading types** used across the `investing-*` graph. Kept small and dependency-light so stocks, strategy-signals, and prediction-markets can share types without cycles.',
  features: [
    '`TradeSignal`, `StockData`, and `StructuredReport` TypeScript types',
    '`createChildLogger` helper for consistent logging namespaces',
  ],
  usage: `\`\`\`ts
import type { TradeSignal, StockData, StructuredReport } from "investing-core"
import { createChildLogger } from "investing-core"

const log = createChildLogger("my-strategy")

const signal: TradeSignal = {
  action: "BUY",
  confidence: 0.72,
  reasoning: "EMA crossover with rising volume",
  timestamp: new Date(),
}
\`\`\``,
  api: `| Export | Description |
| --- | --- |
| \`TradeSignal\` | \`BUY\` / \`SELL\` / \`HOLD\` with confidence + reasoning |
| \`StockData\` | OHLCV bar shape |
| \`StructuredReport\` | Summary / findings / recommendations |
| \`createChildLogger(name)\` | Namespaced logger |`,
})

investingPkg({
  name: 'investing-db',
  title: 'investing-db',
  description:
    'Drizzle ORM schema and **Cloudflare D1** database client for investing data (stocks, positions, prediction markets, leaders, etc.).',
  features: [
    'Drizzle schema + relations for the broker D1 database',
    'Workers binding via `globalThis.__CLOUDFLARE_ENV__` (no `cloudflare:workers` import)',
    'HTTP D1 driver for scripts/CI outside Workers',
  ],
  tech: ['Bun', 'TypeScript', 'Vitest', 'Drizzle ORM'],
  usage: `\`\`\`ts
import { db } from "investing-db"
// schema tables are re-exported from this package
\`\`\`

\`drizzle-orm\` is a **peer dependency** — install it in the consuming app/workspace.`,
  api: `| Export | Description |
| --- | --- |
| \`db\` | Lazy Drizzle client (D1 binding or HTTP proxy) |
| schema / relations | Table definitions used by the web app and sync jobs |
| D1 HTTP helpers | Credentials + driver for non-Workers runtimes |`,
  env: `\`\`\`env
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_D1_TOKEN=
CLOUDFLARE_DATABASE_ID=
\`\`\`

On Workers, the \`DB\` binding is injected by the app worker — do not import \`cloudflare:workers\` here.`,
  notes:
    'This package must stay runnable on both Cloudflare Workers and plain Node/Bun scripts.',
})

investingPkg({
  name: 'investing-alpaca',
  title: 'investing-alpaca',
  description:
    'Alpaca broker **REST client factory** and **MCP client** helpers for paper/live trading, market data, and strategy tools.',
  features: [
    '`createAlpacaClient` / `createAlpacaBrokerClient` wrappers around `@alpacahq/alpaca-trade-api`',
    'Paper trading by default',
    'Alpaca MCP client types and helpers',
  ],
  usage: `\`\`\`ts
import { createAlpacaClient } from "investing-alpaca"

const alpaca = createAlpacaClient({
  paper: true,
  keyId: process.env.ALPACA_API_KEY,
  secretKey: process.env.ALPACA_SECRET,
})

const account = await alpaca.getAccount()
const order = await alpaca.createOrder({
  symbol: "AAPL",
  qty: 10,
  side: "buy",
  type: "market",
  time_in_force: "day",
})
\`\`\``,
  api: `| Export | Description |
| --- | --- |
| \`createAlpacaClient(config?)\` | Trading API client (\`paper\` default \`true\`) |
| \`createAlpacaBrokerClient(config?)\` | Broker API client |
| \`AlpacaConfig\` | \`paper\`, \`keyId\`, \`secretKey\`, \`baseUrl\` |
| Alpaca MCP helpers | Types + client for the Alpaca MCP server |`,
  env: `\`\`\`env
ALPACA_API_KEY=          # or APCA_API_KEY_ID / ALPACA_KEY_ID
ALPACA_SECRET=           # or APCA_API_SECRET_KEY / ALPACA_SECRET_KEY
ALPACA_BASE_URL=         # optional; paper vs live defaults apply
NEXT_PUBLIC_ALPACA_MCP_URL=  # MCP client (default http://localhost:3001)
\`\`\``,
})

investingPkg({
  name: 'investing-stocks',
  title: 'investing-stocks',
  description:
    'Stock **metadata, quotes, SEC filings**, Finnhub helpers, quote caching, and **deterministic signal-only strategies** over OHLCV bars. Strategies return `TradeSignal[]` and never place orders.',
  features: [
    'Yahoo Finance wrappers and unified `getQuote` / `getHistoricalQuotes`',
    'SEC EDGAR filings via `sec-edgar-toolkit`',
    'Unified quote service + Finnhub utilities',
    'Packaged stock-name / index data (`investing-stocks/stock-names-data/*`)',
    'Signal-only strategies: EMA crossover, BB/RSI breakout, adaptive efficiency, capitulation-Z',
  ],
  usage: `\`\`\`ts
import {
  getQuote,
  getHistoricalQuotes,
  evaluateEmaCrossover,
  yahooFinance,
} from "investing-stocks"

const quote = await getQuote("AAPL")
const history = await getHistoricalQuotes("AAPL", "2024-01-01", "2024-12-31")

const yahoo = await yahooFinance.getQuote("MSFT")
const signals = evaluateEmaCrossover(/* OHLCV bars */)
\`\`\``,
  api: `| Area | Highlights |
| --- | --- |
| Quotes / history | \`getQuote\` / \`getQuotes\` / \`getHistoricalQuotes\` (unified), \`yahooFinance\` wrapper |
| Filings | \`yahooFinance.getSECFilings\` / SEC toolkit wrappers |
| Names / data | Stock name resolution + JSON data subpath |
| Strategies | \`evaluateEmaCrossover\`, BB/RSI breakout, adaptive efficiency, capitulation-Z |`,
  notes:
    'Do not re-export build-time scrapers as runtime API. Strategies are signal-only — execution belongs in brokers / the agent graph.',
})

investingPkg({
  name: 'investing-prediction',
  title: 'investing-prediction',
  description:
    'Polymarket **sync, analysis, API helpers, and D1 table operations** for prediction markets inside the broker app.',
  features: [
    'Gamma / data-api market + leaderboard fetchers (v2 cursor-paged leaderboard)',
    'D1 upsert helpers for markets, positions, prices, debates, trade history',
    'Analysis: price changes, categories, greeks, trust score, timing skill, R-multiple',
    'Page-streaming bulk sync (`forEachMarketPage` / `syncAllMarkets`) — never materialize the full catalog on Workers',
  ],
  tech: ['Bun', 'TypeScript', 'Vitest', 'Zod', 'Drizzle ORM'],
  usage: `\`\`\`ts
import { fetchMarkets, fetchLeaderboard } from "investing-prediction"

const markets = await fetchMarkets(50, "volume24hr")
const leaders = await fetchLeaderboard({
  timePeriod: "7d",
  orderBy: "PNL",
  limit: 10,
})
\`\`\``,
  api: `Public barrel re-exports constants, types, sync orchestration, API modules (\`markets\`, \`leaderboard\`, \`analytics\`, \`prices\`, \`gamma\`), DB modules, and analysis helpers. Prefer package-root imports.`,
  notes: `Parse \`clobTokenIds\` with the package token-id utils (JSON string, not an array). Syncs upsert and must not clear \`polymarket_markets\` wholesale (admin publish state lives in listing controls). Use global \`fetch\`, not \`node-fetch\` (Workers).`,
})

investingPkg({
  name: 'investing-prediction-markets',
  title: 'investing-prediction-markets',
  description:
    'Prediction-market **agents**, venue/data clients, **cross-platform arbitrage**, paper strategies, and execution helpers. Ported from Deno/Supabase edge functions (MIT — keep `./LICENSE`).',
  features: [
    'AI clients: OpenAI, Grok/xAI, BlockRun (x402)',
    'Kalshi (DFlow) + Polymarket (Dome/Gamma/CLOB) data clients',
    '`runEventAnalysisAgent`, `runBookmakerAgent`, `runMapperAgent`',
    '`findArbitrage`, `getEvents`',
    'Strategies: Kalshi momentum, Gabagool, BTC 15m fusion, copy-trade sizing',
    'In-memory paper executor (`execution/paper`)',
  ],
  tech: ['Bun', 'TypeScript', 'Vitest', 'Zod'],
  usage: `\`\`\`ts
import {
  runEventAnalysisAgent,
  findArbitrage,
  getEvents,
  runKalshiMomentumPaperAgent,
} from "investing-prediction-markets"

const events = await getEvents(polymarketOrKalshiUrl)
const arb = await findArbitrage(/* … */)

const paper = runKalshiMomentumPaperAgent({
  initialCashCents: 10_000,
  ticks: [50, 51, 52, 53, 58].map((yesPriceCents, index) => ({
    ticker: "DEMO-MARKET",
    timestamp: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
    yesPriceCents,
  })),
})
\`\`\``,
  api: `| Export / subpath | Description |
| --- | --- |
| Root barrel | Types, AI, Kalshi/Polymarket data, agents, arbitrage, events, namespaced clients |
| \`investing-prediction-markets/strategies/*\` | Explicit strategy entry points |
| \`investing-prediction-markets/execution/paper\` | Paper executor |`,
  env: `\`\`\`env
OPENAI_API_KEY=
XAI_API_KEY=
BLOCKRUN_WALLET_KEY=
DOME_API_KEY=
DFLOW_API_KEY=
\`\`\``,
  notes:
    'Paper demos are strategy demonstrations, not live execution systems. Do not loosen risk guards when wiring strategies into the trading graph.',
  relatedExtra: [
    '[Prediction markets walkthrough](../../devdocs/prediction-markets-agent-system-walkthrough.md)',
  ],
})

investingPkg({
  name: 'investing-strategy-signals',
  title: 'investing-strategy-signals',
  description:
    'Normalized **strategy signals**, proposal/risk contracts, venue/data mappings, guards, and paper mocks that connect third-party and internal sources into the agent pipeline.',
  features: [
    'Pure `StrategySource` adapters (Kalshi momentum/vibe, Gabagool, BTC fusion, copy sizing, hedge-fund technicals, red flags)',
    'Validation, proposal selection, risk gate, fees, execution adapters',
    'Mock venue / equity broker + fixture data provider',
    'Survival posture multipliers for demo policy',
    'Fixture data under `investing-strategy-signals/fixtures/*`',
  ],
  tech: ['Bun', 'TypeScript', 'Vitest', 'Zod'],
  usage: `\`\`\`ts
import {
  kalshiMomentumSource,
  applyRiskGate,
  selectProposal,
  validateSignal,
} from "investing-strategy-signals"

const signals = kalshiMomentumSource.run({ ticks }, context)
const proposal = selectProposal(signals)
const verdict = applyRiskGate(proposal, limits, account)
\`\`\``,
  api: `Exports types (\`NormalizedSignal\`, \`TradeProposal\`, \`RiskLimits\`, \`RiskVerdict\`, …), validators, report formatters, proposal/risk/fee/execution helpers, venue mappings, survival posture, registered sources, and replay utilities.`,
  notes:
    'Register executable sources so freshness/guards run; unregistered third-party proposals fail closed. Never loosen risk caps to make a test pass.',
})

investingPkg({
  name: 'investing-trading-agents',
  title: 'investing-trading-agents',
  description:
    'Multi-agent **trading research graph** (LangGraph): market/news analysts, bull/bear researchers, trader, risk team/judge, and fund manager — plus prediction-market research adapters.',
  features: [
    '`TradingAgentsGraph` orchestration',
    'Analyst / researcher / trader / risk / fund-manager agents',
    'Scripted LLM utilities for deterministic demos/tests',
    'Prediction-market adapters (`predictionMarketResearch`, `reviewPredictionMarketIntent`)',
    'Subpaths: `strategy-signals-demo`, `prediction-market-adapters`',
  ],
  tech: ['Bun', 'TypeScript', 'Vitest', 'LangChain', 'Zod'],
  usage: `\`\`\`ts
import { TradingAgentsGraph } from "investing-trading-agents"
import { kalshiMomentumSource } from "investing-strategy-signals"

const graph = new TradingAgentsGraph([], false, undefined, {
  llm: { deep: suppliedLLM, quick: suppliedLLM },
  riskReview: true,
  riskLimits: { maxPositionPerMarket: 50, maxOpenPositions: 5 },
})

const result = await graph.propagate(market.title, date, {
  instrument: { type: "event", venue: venue.venue, marketId: market.marketId },
  strategySignals,
  account,
  evaluationTime,
  event: market,
  sources: { [kalshiMomentumSource.id]: kalshiMomentumSource },
})
\`\`\``,
  api: `| Export / subpath | Description |
| --- | --- |
| Root | Graph, agents, memory, LLM client, data tools, adapters |
| \`investing-trading-agents/strategy-signals-demo\` | Paper demo helpers |
| \`investing-trading-agents/prediction-market-adapters\` | PM research / intent review |`,
  notes:
    'With `riskReview: true`, an account snapshot is required so the gate can check cash/holdings. Invalid model output cannot grant approval.',
})

investingPkg({
  name: 'investing-leaders',
  title: 'investing-leaders',
  description:
    'Copy-trading **leaderboard sync** for ZuluTrade and NVSTLY, writing rankings (and optional order history) into D1 via `investing-db`.',
  features: [
    'ZuluTrade connector-hub leaders API (`client-api.zulutrade.com`)',
    'NVSTLY market ranks sync',
    'HTTP retry helpers with browser-like headers (Workers-safe)',
  ],
  tech: ['Bun', 'TypeScript', 'Vitest', 'Drizzle ORM'],
  usage: `\`\`\`ts
import { syncNvstlyLeaders } from "investing-leaders"

// Rankings-only admin sync (preferred for periodic jobs)
await syncNvstlyLeaders(/* options */)
\`\`\``,
  api: `Exports HTTP utilities plus ZuluTrade and NVSTLY sync/query helpers. Admin top-traders sync typically uses rankings-only; full order sync is a separate entry point.`,
  notes:
    'Live venue sync scripts are not idempotent no-ops — read `devdocs/sync-scripts.md` before running them against production D1.',
})

investingPkg({
  name: 'investing-live-data',
  title: 'investing-live-data',
  description:
    '**Workers-safe Dukascopy** price/FX client. Rebuilds the dukascopy-node pipeline without `new Function` / headless Chrome WAF recovery so it runs on Cloudflare Workers.',
  features: [
    'Historical and near-real-time rate helpers',
    'Instrument / timeframe / format types',
    'Bundled symbol table (`dukascopy-symbols.json`)',
    'Failure-soft API (`{ success: false }` on upstream errors) for stale-cache routes',
  ],
  usage: `\`\`\`ts
import {
  getHistoricalData,
  getRealTimeData,
  searchInstruments,
} from "investing-live-data"

const bars = await getHistoricalData({
  instrument: "eurusd",
  dates: { from: "2024-01-01", to: "2024-01-31" },
  timeframe: "h1",
})

const live = await getRealTimeData({ instrument: "btcusd", last: 100 })
const matches = searchInstruments("gold")
\`\`\`

Never call dukascopy-node's \`getHistoricalRates\` / \`getRealTimeRates\` directly in Workers — use this package's client.`,
  api: `| Export | Description |
| --- | --- |
| \`getHistoricalData\` / \`getRealTimeData\` | Workers-safe Dukascopy fetch |
| \`searchInstruments\` / \`getInstrumentBySymbol\` | Symbol table helpers |
| \`ALL_INSTRUMENTS\` / category lists | Bundled instrument metadata |
| Config types | \`DukascopyConfig\`, \`RealTimeConfig\`, timeframes, asset categories |`,
  notes:
    'Uses `wafMode: "off"` plus browser-like fetch headers. Upstream failures should not crash `/api/markets/global`-style routes.',
})

investingPkg({
  name: 'investing-correlate',
  title: 'investing-correlate',
  description:
    'Time-series **correlation metrics**, rolling stats, and optional **XGBoost** train/predict helpers for stock prediction statistics.',
  features: [
    'Rolling statistics and correlation metrics',
    'Predict-statistics pipeline used by the web API',
    'XGBoost trainer / predictor / model persistence',
    '`isXgbAvailable()` gate — native module is optional (linux/darwin)',
  ],
  usage: `\`\`\`ts
import { isXgbAvailable } from "investing-correlate"

if (!isXgbAvailable()) {
  // skip native train/predict on unsupported platforms (e.g. Windows)
}
\`\`\``,
  api: `Exports predict-statistics, rolling-stats, metrics, types, and XGBoost trainer/predictor/persistence modules.`,
  notes:
    'Do not import the native XGBoost module unconditionally — always check availability first.',
})

investingPkg({
  name: 'investing-backtest',
  title: 'investing-backtest',
  description:
    'Backtest **catalog**, bar normalization, cost validation, and strategy runners that can emit agent-facing trade signals.',
  features: [
    '`BACKTEST_CATALOG` / `getStrategy` / `describeCatalog`',
    '`runBacktests`, `simulate`, `validateCosts`',
    'Strategies: Kalshi momentum, hedge-fund technicals, indicatorts',
    'Fixture bars for offline tests',
    '`toAgentTradeSignal` bridge',
  ],
  usage: `\`\`\`ts
import {
  BACKTEST_CATALOG,
  getStrategy,
  runBacktests,
  normalizeBars,
} from "investing-backtest"

const strategy = getStrategy("hedge-fund-technicals")
const results = await runBacktests({ /* request */ })
\`\`\``,
  api: `| Export | Description |
| --- | --- |
| Catalog | \`BACKTEST_CATALOG\`, \`getStrategy\`, \`describeCatalog\` |
| Runners | \`runBacktests\`, \`simulate\`, \`validateCosts\` |
| Strategies | \`kalshiMomentum\`, \`hedgeFundTechnicals\`, \`indicatortsStrategies\` |
| Bars / fixtures | \`normalizeBars\`, \`loadFixtureBars\` |
| Agent bridge | \`toAgentTradeSignal\` |`,
})

investingPkg({
  name: 'investing-debate',
  title: 'investing-debate',
  description:
    '**Bull vs Bear** debate research prompts, memory, and LLM helpers used by the debate agents API.',
  features: [
    'Stock debate agent API helpers',
    'Debate generator LLM utilities',
    'Multi-provider LangChain wiring (OpenAI, Groq, Google, …)',
  ],
  tech: ['Bun', 'TypeScript', 'Vitest', 'LangChain'],
  usage: `\`\`\`ts
import { /* debate research + generator helpers */ } from "investing-debate"
\`\`\``,
  api: `Root barrel re-exports \`debate-research/stock-agents-api\` and \`llm/debate-generator\`. Some older debate files remain plain JS — leave them unless converting the directory.`,
  env: `\`\`\`env
OPENAI_API_KEY=
GROQ_API_KEY=
GOOGLE_API_KEY=
ANTHROPIC_API_KEY=
\`\`\``,
})

investingPkg({
  name: 'investing-research',
  title: 'investing-research',
  description:
    'News and web **research helpers** that feed analysts: qwksearch API client and Wikipedia pageview trending topics.',
  features: [
    'Namespaced `qwksearch` API client',
    'Wikipedia pageviews / trending topics helpers',
    'Tavily/axios-backed fetch utilities where needed',
  ],
  usage: `\`\`\`ts
import { qwksearch } from "investing-research"
\`\`\``,
  api: `| Export | Description |
| --- | --- |
| \`qwksearch\` | Namespace re-export of the qwksearch API client |
| Trending topics | Wikipedia pageviews helpers |`,
})

investingPkg({
  name: 'investing-algo',
  title: 'investing-algo',
  description:
    'Algorithmic strategy **catalog** helpers and TradingView script scraper used to refresh the algo-strategies dataset.',
  features: [
    'TradingView component-data scraper for strategy scripts',
    'Catalog JSON maintenance helpers',
    'Subpath export `investing-algo/algo-stategies/*` (directory name kept as upstream spelling)',
  ],
  usage: `\`\`\`ts
import { /* tv-scraper helpers */ } from "investing-algo"
\`\`\``,
  api: `Root currently re-exports the TradingView scraper module. The \`algo-stategies\` directory name is intentionally misspelled upstream — do not rename without a coordinated migration.`,
  notes:
    'Scrapers talk to live TradingView endpoints — treat them as ops/scripts, not request-path code on Workers.',
})

pkgs.push({
  dir: 'packages/ai-broker-api-client',
  content: `${buildBadges({ npmName: 'ai-broker-api-client', dir: 'packages/ai-broker-api-client', license: 'prosper', npm: false, tech: ['Bun', 'TypeScript', 'Vite', 'Vitest'] })}

# ai-broker-api-client

Typed TypeScript client for the [Auto Investment Broker](https://autoinvestment.broker) API, generated from the project's OpenAPI specification with [\`@hey-api/openapi-ts\`](https://heyapi.dev).

${MONOREPO_NOTE}

**Generated sources under \`src/\` are overwritten on every run — do not edit them by hand.** Change the route (and OpenAPI spec), then regenerate.

${installBlock('ai-broker-api-client', { privatePkg: true })}

## Usage

Every operation is a tree-shakeable function. The client defaults to \`https://autoinvestment.broker/api\`:

\`\`\`ts
import { getStocksQuoteBySymbol, getStocksTrending } from "ai-broker-api-client"

const quote = await getStocksQuoteBySymbol({ path: { symbol: "AAPL" } })
const trending = await getStocksTrending()
\`\`\`

Pass a custom Hey API client (for localhost or a preview Worker) via the \`client\` option on each call, or regenerate with \`API_URL\` pointing at your deployment:

\`\`\`ts
import { postTradingAgents, type TradingAgentResponse } from "ai-broker-api-client"

const { data } = await postTradingAgents({
  body: { ticker: "NVDA" },
})
\`\`\`

## What it covers

| Area | Operations |
| --- | --- |
| **Stocks** | quotes, historical data, search/autocomplete, trending, gainers, delisted, sectors, screener, statistical prediction |
| **Agents** | \`postTradingAgents\`, \`postDebateAgents\`, \`getDebateAgents\`, \`getGroqDebate\`, \`postGroqDebate\` |
| **Backtesting** | \`postBacktest\`, \`postBacktestTechnical\` |
| **Strategies** | list/create/update/delete + algo script catalogue |
| **Portfolio & user** | portfolio, signals, settings, initialization |
| **Prediction markets** | Polymarket markets and positions |
| **Copy trading** | ZuluTrade search, top rank, sync |
| **Filings** | SEC company filings by ticker or CIK |

## Regenerating

Source spec: \`apps/ai-broker-web\` OpenAPI document. From this package:

\`\`\`bash
bun run build:api
\`\`\`

Configuration: [\`openapi-ts.config.js\`](./openapi-ts.config.js). Default base URL: [\`baseurl.ts\`](./baseurl.ts) (override with \`API_URL\` at generation time).

${scriptsBlock('ai-broker-api-client', ['bun run build:api'])}

${related(
  '[`packages/mcp-server`](../mcp-server) — same API as MCP tools',
  '[API reference](https://autoinvestment.broker/api)',
  '[Project documentation](https://docs.autoinvestment.broker/)',
  '[Agent note](../../docs/agents/packages/ai-broker-api-client/CLAUDE.md)',
)}

${licenseSection('prosper')}
`,
})

pkgs.push({
  dir: 'packages/mcp-server',
  content: `${buildBadges({ npmName: 'api-mcp-server', dir: 'packages/mcp-server', license: 'prosper', npm: false, tech: ['Bun', 'Zod', 'MCP'] })}

# api-mcp-server

MCP server **auto-generated** from the Auto Investment Broker OpenAPI spec using [mcp-use](https://mcp-use.com). Exposes the broker HTTP API as MCP tools (inspector + streamable HTTP).

${MONOREPO_NOTE}

**Do not hand-edit generated tool registrations.** Change the OpenAPI source route/spec, then regenerate.

## Features

- 33 API tools covering stocks, agents, backtests, strategies, portfolio, Polymarket, ZuluTrade, SEC filings
- Built-in inspector UI at \`/inspector\`
- Streamable HTTP MCP transport
- Bearer token / custom auth header support
- UI widgets compatible with ChatGPT and MCP-UI

${installBlock('api-mcp-server', { privatePkg: true })}

## Quick start

\`\`\`bash
cd packages/mcp-server
cp .env.example .env   # set API_BASE_URL / API_KEY as needed
bun install            # from repo root ideally
bun run dev            # or: bun start
\`\`\`

Open http://localhost:3000/inspector to exercise tools.

## Environment variables

| Variable | Description | Default |
| --- | --- | --- |
| \`PORT\` | Server port | \`3000\` |
| \`NODE_ENV\` | \`development\` / \`production\` | \`development\` |
| \`API_BASE_URL\` | Upstream broker API | \`https://autoinvestment.broker/api\` |
| \`API_KEY\` | Bearer token | — |
| \`API_AUTH_HEADER\` | Custom header (\`Header:value\`) | — |
| \`MCP_URL\` | Public MCP URL (widgets) | \`http://localhost:3000\` |
| \`ALLOWED_ORIGINS\` | CORS allow-list in production | — |

## Connect

Claude Desktop (\`claude_desktop_config.json\`):

\`\`\`json
{
  "mcpServers": {
    "api-mcp-server": {
      "url": "http://localhost:3000/mcp"
    }
  }
}
\`\`\`

ChatGPT Apps SDK / MCP clients: \`http://localhost:3000/mcp\`.

## HTTP endpoints

| Endpoint | Description |
| --- | --- |
| \`GET /inspector\` | Interactive tool testing UI |
| \`POST /mcp\` | MCP protocol endpoint |
| \`GET /sse\` | Server-Sent Events endpoint |
| \`GET /health\` | Health check |

## Available tools (summary)

Tools mirror the OpenAPI operations, including \`get_stocks_trending\`, \`get_stocks_quote_symbol\`, \`post_trading_agents\`, \`post_debate_agents\`, \`post_backtest\`, \`get_polymarket_markets\`, \`get_zulu_top_rank\`, portfolio/strategy CRUD, and SEC filings. See the inspector or \`src/tools-config.js\` for the full list.

${scriptsBlock('api-mcp-server', ['bun run start', 'bun run dev'])}

${related(
  '[`packages/ai-broker-api-client`](../ai-broker-api-client) — typed HTTP client for the same API',
  '[Agent note](../../docs/agents/packages/mcp-server/CLAUDE.md)',
  '[mcp-use](https://mcp-use.com)',
)}

${licenseSection('prosper')}
`,
})

pkgs.push({
  dir: 'packages/fin-data-api',
  content: `${buildBadges({ npmName: 'fin-data-api', dir: 'packages/fin-data-api', license: 'mit', npm: false, tech: ['Bun', 'TypeScript', 'Express', 'Zod', 'Jest'] })}

# fin-data-api

TypeScript financial data **HTTP API** with Scalar OpenAPI docs — Congress.gov bills, Seeking Alpha earnings calendar, and CFTC Commitment of Traders reports. Converted from OpenBB Finance API provider patterns.

${MONOREPO_NOTE}

## Features

- Express server with Zod validation and OBBject-style responses
- Scalar interactive docs at \`/docs\` (+ \`/openapi.json\`)
- Providers: Congress.gov, Seeking Alpha earnings, CFTC COT
- Jest test suite (\`bun run test\` / \`npm test\`)

${installBlock('fin-data-api', { privatePkg: true })}

## Quick start

\`\`\`bash
cd packages/fin-data-api
cp .env.example .env
# CONGRESS_GOV_API_KEY=…
# CFTC_APP_TOKEN=…

bun run dev      # tsx watch
bun run build && bun start
\`\`\`

Server defaults to http://localhost:3000 — docs at http://localhost:3000/docs.

API keys: [Congress.gov signup](https://api.congress.gov/sign-up/), [CFTC data portal](https://data.cftc.gov/login).

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| \`GET\` | \`/api/congress/bills\` | Congressional bills (congress, bill_type, dates, limit, offset, sort_by) |
| \`GET\` | \`/api/earnings/calendar\` | Earnings calendar (\`start_date\`, \`end_date\`, \`country\` us/ca) |
| \`GET\` | \`/api/cftc/cot\` | COT reports (\`id\`, dates, \`report_type\`, \`futures_only\`) |
| \`GET\` | \`/health\` | Health check |
| \`GET\` | \`/docs\` | Scalar UI |
| \`GET\` | \`/openapi.json\` | OpenAPI document |

### Example

\`\`\`bash
curl "http://localhost:3000/api/congress/bills?bill_type=hr&congress=118&limit=10"
curl "http://localhost:3000/api/earnings/calendar?start_date=2024-01-01&end_date=2024-01-07&country=us"
curl "http://localhost:3000/api/cftc/cot?id=gold&report_type=legacy"
\`\`\`

### Response shape

\`\`\`json
{
  "results": [ … ],
  "provider": "congress_gov",
  "warnings": [],
  "extra": {}
}
\`\`\`

Keys may also be passed per-request via \`X-Congress-Api-Key\` / \`X-Cftc-App-Token\`.

${scriptsBlock('fin-data-api', ['bun run dev', 'bun start'])}

${related(
  '[Agent note](../../docs/agents/packages/fin-data-api/CLAUDE.md)',
  '[OpenBB](https://openbb.co/) (upstream provider inspiration)',
)}

${licenseSection('mit')}
`,
})

pkgs.push({
  dir: 'packages/crypto-wallet',
  content: `${buildBadges({ npmName: 'crypto-wallet', dir: 'packages/crypto-wallet', license: 'prosper', npm: false, tech: ['Bun', 'TypeScript', 'React', 'Vitest'] })}

# crypto-wallet

Crypto wallet package for AI Broker: **wallet UI**, wallet-aware **Ethereum LangChain tools**, send helpers, Privy embedded wallet, and an Ethereum **MCP client**. Ported from [vtempest/crypto-wallet-ai](https://github.com/vtempest/crypto-wallet-ai).

${MONOREPO_NOTE}

In the app it powers \`/wallet\`:

- **In-app wallet** (Privy embedded): email/social login, address/balance, send, export key — needs \`PRIVY_APP_ID\` via \`GET /api/wallet/config\`
- **Your own wallet**: MetaMask / injected wallet via Sign-In with Ethereum (better-auth \`siwe\`, \`wallet_addresses\` table)

## Entry points

| Import | What | Runs on |
| --- | --- | --- |
| \`crypto-wallet\` | Server tools + MCP client + send helpers | Server (viem, LangChain) |
| \`crypto-wallet/wallet\` | \`summarizeWallets\`, \`chainName\`, \`shortenAddress\`, explorer helpers | Anywhere |
| \`crypto-wallet/send\` | \`validateSend\`, \`parseChainId\` | Anywhere (viem utils) |
| \`crypto-wallet/components\` | \`<WalletInfo />\` | Client (\`'use client'\`) |
| \`crypto-wallet/privy\` | \`<PrivyWalletProvider>\`, \`<EmbeddedWallet />\` | Client (lazy-load; pulls \`@privy-io/react-auth\`) |

${installBlock('crypto-wallet', { privatePkg: true })}

## Usage

\`\`\`tsx
import { WalletInfo } from "crypto-wallet/components"

<WalletInfo variant="card" fallback={<ConnectWallet />} />
\`\`\`

\`\`\`ts
import { getWalletAwareTools } from "crypto-wallet"

const tools = getWalletAwareTools({ address, chainId })
\`\`\`

\`ai-broker-web\` may consume TypeScript source via Vite aliases during development; \`bun run build\` still emits \`dist/\` for other consumers.

## Peer dependencies

\`react\`, \`zod\`, \`@langchain/core\`, \`lucide-react\` (plus runtime deps \`viem\`, \`@privy-io/react-auth\`).

## Layout notes

| Path | Role |
| --- | --- |
| \`src/components/\` | Wallet UI |
| \`src/privy/\`, \`src/send.ts\` | Privy embedded wallet + send validation |
| \`src/server-tools.ts\`, \`src/langchain-tools.ts\` | LangChain DynamicStructuredTools |
| \`src/mcp-client.ts\` | Ethereum MCP HTTP client |
| \`server/\` | Reference Express/MCP servers — not built or deployed with the package |
| \`docs/\`, \`examples/\` | Upstream docs/examples (paths may still mention crypto-wallet-ai layout) |

${scriptsBlock('crypto-wallet')}

${related(
  '[Agent note](../../docs/agents/packages/crypto-wallet/CLAUDE.md)',
  '[Upstream crypto-wallet-ai](https://github.com/vtempest/crypto-wallet-ai)',
)}

${licenseSection('prosper')}
`,
})

pkgs.push({
  dir: 'packages/prediction-market',
  content: `${buildBadges({ npmName: 'prediction-market', dir: 'packages/prediction-market', license: 'kuest', npm: false, tech: ['Bun', 'TypeScript', 'React', 'Vitest'] })}

# prediction-market

Workspace package for **internally created (Kuest) prediction markets** in AI Broker. Domain helpers and risk rules are adapted from [kuest/prediction-market](https://github.com/kuest/prediction-market) (Kuest MIT+Commons — see \`LICENSE\` and \`NOTICE\`).

${MONOREPO_NOTE}

This is **not** a full white-label frontend fork. Upstream Next.js/Supabase/infra stay out of the monorepo; we port trading primitives for operator-created markets and expose a thin UI panel.

## Public API

| Export | Contents |
| --- | --- |
| \`prediction-market\` | Contracts, network, constants, fees, event-creation helpers, order validation, \`createInternalMarket\` |
| \`prediction-market/orders\` | Order validation + limit expiration |
| \`prediction-market/components\` | \`<InternalMarketsPanel />\` (client) |

${installBlock('prediction-market', { privatePkg: true })}

## Usage

\`\`\`ts
import { createInternalMarket } from "prediction-market"
\`\`\`

\`\`\`tsx
import { InternalMarketsPanel } from "prediction-market/components"
\`\`\`

\`apps/ai-broker-web\` mounts the panel at \`/internal-markets\` (Trade sidebar, next to Polymarket/Kalshi \`/predict\`).

## Risk rules (do not loosen)

- Market buy minimum (\`MIN_MARKET_BUY_AMOUNT = 1\`) and limit share floor (\`0.01\`)
- Buy funding buffer (\`+200\` bps) in \`calculateBuyOrderFundingRequirement\`
- Operator taker fee share band **2000–4500 bps** (20–45%, default 30%)
- Authentic Kuest CTF / exchange contract addresses in \`contracts.ts\`

${scriptsBlock('prediction-market')}

${related(
  '[Agent note](../../docs/agents/packages/prediction-market/CLAUDE.md)',
  '[TypeScript prediction-market resources](../../devdocs/typescript-prediction-market-resources.md)',
  '[kuest/prediction-market](https://github.com/kuest/prediction-market)',
)}

${licenseSection('kuest')}
`,
})

for (const { dir, content } of pkgs) {
  const path = `${dir}/README.md`
  writeFileSync(path, content.replace(/^\n+/, ''))
  console.log('wrote', path)
}
console.log('total', pkgs.length)
