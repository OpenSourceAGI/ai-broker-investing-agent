<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md"><img src="https://img.shields.io/badge/license-PROSPER-blue" alt="PROSPER license" /></a>
    <br />
    <a href="https://www.npmjs.com/package/investing"><img src="https://img.shields.io/npm/v/investing.svg" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/investing"><img src="https://img.shields.io/npm/dm/investing.svg" alt="NPM Monthly Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing"><img src="https://img.shields.io/npm/dt/investing.svg" alt="NPM Total Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing"><img src="https://img.shields.io/npm/types/investing" alt="TypeScript types" /></a>
    <br />
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/stargazers"><img src="https://img.shields.io/github/stars/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Stars" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/issues"><img src="https://img.shields.io/github/issues/OpenSourceAGI/ai-broker-investing-agent?logo=github" alt="GitHub Issues" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls"><img src="https://img.shields.io/github/issues-pr/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs" alt="Open Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls?q=is%3Apr+is%3Aclosed"><img src="https://img.shields.io/github/issues-pr-closed/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs%20merged&color=8957e5" alt="Merged Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/discussions"><img src="https://img.shields.io/github/discussions/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Discussions" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/commits/master/"><img src="https://img.shields.io/github/last-commit/OpenSourceAGI/ai-broker-investing-agent/master.svg" alt="GitHub last commit" /></a>
    <br />
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/investing"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" /> <img src="https://img.shields.io/badge/Drizzle%20ORM-C5F74F?logo=drizzle&logoColor=white" alt="Drizzle ORM" /> <img src="https://img.shields.io/badge/Zod-3E67B1?logo=zod&logoColor=white" alt="Zod" />
</p>
<!-- template-git-repo:badges:end -->

# investing

Umbrella TypeScript library for investment analysis, trading automation, and financial data. It **re-exports** the focused `investing-*` workspace packages so existing `investing` / `investing/<subpath>` imports keep working.

> **Prefer focused packages for new code** (`investing-stocks`, `investing-trading-agents`, …). See [`PATH_MAP.md`](./PATH_MAP.md) for the split map.

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

## Features

- Multi-agent trading research graph (analysts, bull/bear researchers, trader, risk, fund manager)
- Stock quotes, history, SEC filings, and signal-only strategies
- Prediction-market sync, agents, venue clients, and cross-venue arbitrage
- Alpaca broker REST + MCP clients
- Copy-trading leaderboards (ZuluTrade, NVSTLY)
- Dukascopy live/FX data (Workers-safe client)
- Backtest catalog, correlation / XGBoost stats, debate research, news helpers

## Installation

```bash
bun add investing
# or
npm install investing
# or
pnpm add investing
```

From this monorepo (workspace link):

```bash
bun install
bunx turbo run build --filter=investing
```

## Quick start

```ts
import { createAlpacaClient, getQuote } from "investing"

const alpaca = createAlpacaClient({ paper: true })
const account = await alpaca.getAccount()

const quote = await getQuote("AAPL")
console.log(quote)
```

```ts
import {
  runEventAnalysisAgent,
  findArbitrage,
  getEvents,
} from "investing/prediction-markets"
```

```ts
import { TradingAgentsGraph } from "investing/trading-agents"
```

## Subpath exports

| Import | Package behind it |
| --- | --- |
| `investing` | Re-exports core barrels (db, correlate, trading-agents, alpaca, stocks, prediction, prediction-markets, algo, leaders, debate, research, strategy-signals) |
| `investing/alpaca` | `investing-alpaca` |
| `investing/stocks` | `investing-stocks` |
| `investing/prediction` | `investing-prediction` |
| `investing/prediction-markets` | `investing-prediction-markets` |
| `investing/trading-agents` | `investing-trading-agents` |
| `investing/constants` | Shared constants / data helpers |
| `investing/utils` | Shared utils |
| `investing/data/*` | Packaged JSON data files |

## Workspace packages

| Package | Role |
| --- | --- |
| [`investing-core`](../investing-core) | Shared types (`TradeSignal`, `StockData`, `StructuredReport`) + logger |
| [`investing-db`](../investing-db) | Drizzle/D1 schema and client |
| [`investing-alpaca`](../investing-alpaca) | Alpaca REST + MCP |
| [`investing-stocks`](../investing-stocks) | Quotes, filings, signal-only strategies |
| [`investing-prediction`](../investing-prediction) | Polymarket sync / analysis / D1 helpers |
| [`investing-prediction-markets`](../investing-prediction-markets) | Agents, venues, arbitrage, paper strategies |
| [`investing-strategy-signals`](../investing-strategy-signals) | Normalized signals, risk/proposal contracts |
| [`investing-trading-agents`](../investing-trading-agents) | LangGraph multi-agent system |
| [`investing-leaders`](../investing-leaders) | Copy-trading leaderboards |
| [`investing-live-data`](../investing-live-data) | Dukascopy client |
| [`investing-correlate`](../investing-correlate) | Rolling stats / XGBoost |
| [`investing-backtest`](../investing-backtest) | Backtest catalog and runners |
| [`investing-debate`](../investing-debate) | Bull vs Bear debate helpers |
| [`investing-research`](../investing-research) | qwksearch + Wikipedia pageviews |
| [`investing-algo`](../investing-algo) | Algo catalog / TradingView scraper |

## Environment variables

Common keys (all optional depending on which surface you call):

```env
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
```

Broker and LLM keys belong in Worker secrets in production — never commit them.

## Database (optional)

`drizzle-orm` is a **peer dependency**. On Cloudflare Workers the client uses the `DB` binding; outside Workers it can reach the same D1 database over Cloudflare's REST API.

```ts
import { db, positions } from "investing"
const rows = await db.select().from(positions).limit(10)
```

## Demos

From `packages/investing` (after workspace install/build):

```bash
bun run demo:kalshi-momentum
bun run demo:strategy-signals
bun run demo:spread-aware-momentum
bun run demo:ema-crossover
bun run demo:btc-live
```

Third-party strategy-signal integration (credential-free paper demo in Docker):

```bash
bash devdocs/third-party-integration/harness/run.sh install
bash devdocs/third-party-integration/harness/run.sh demo
```

See [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md) and the [integration overview](../../devdocs/third-party-trading-bots-overview.md).

## Scripts

```bash
bunx turbo run build --filter=investing
bunx turbo run test --filter=investing
bunx turbo run type-check --filter=investing
bun run demo:kalshi-momentum
```

## Related

- [Monorepo overview](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/docs/agents/architecture/overview.md)
- [Trading architecture](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/docs/agents/architecture/trading.md)
- [Agent note](../../docs/agents/packages/investing/CLAUDE.md)
- [Published docs](https://docs.autoinvestment.broker/)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
