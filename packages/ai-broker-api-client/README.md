<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md"><img src="https://img.shields.io/badge/license-PROSPER-blue" alt="PROSPER license" /></a>
    <br />
    <img src="https://img.shields.io/badge/npm-private%20workspace-lightgrey" alt="Private workspace package" />
    <br />
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/stargazers"><img src="https://img.shields.io/github/stars/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Stars" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/issues"><img src="https://img.shields.io/github/issues/OpenSourceAGI/ai-broker-investing-agent?logo=github" alt="GitHub Issues" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls"><img src="https://img.shields.io/github/issues-pr/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs" alt="Open Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls?q=is%3Apr+is%3Aclosed"><img src="https://img.shields.io/github/issues-pr-closed/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs%20merged&color=8957e5" alt="Merged Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/discussions"><img src="https://img.shields.io/github/discussions/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Discussions" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/commits/master/"><img src="https://img.shields.io/github/last-commit/OpenSourceAGI/ai-broker-investing-agent/master.svg" alt="GitHub last commit" /></a>
    <br />
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/ai-broker-api-client"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white" alt="Vite" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" />
</p>
<!-- template-git-repo:badges:end -->

# ai-broker-api-client

Typed TypeScript client for the [Auto Investment Broker](https://autoinvestment.broker) API, generated from the project's OpenAPI specification with [`@hey-api/openapi-ts`](https://heyapi.dev).

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

**Generated sources under `src/` are overwritten on every run — do not edit them by hand.** Change the route (and OpenAPI spec), then regenerate.

## Installation

This is a **private workspace package**. Use it from the monorepo (or a git dependency), not as a public npm install:

```bash
# from the monorepo root
bun install
bunx turbo run build --filter=ai-broker-api-client
```

```ts
import { /* … */ } from "ai-broker-api-client"
```

## Usage

Every operation is a tree-shakeable function. The client defaults to `https://autoinvestment.broker/api`:

```ts
import { getStocksQuoteBySymbol, getStocksTrending } from "ai-broker-api-client"

const quote = await getStocksQuoteBySymbol({ path: { symbol: "AAPL" } })
const trending = await getStocksTrending()
```

Pass a custom Hey API client (for localhost or a preview Worker) via the `client` option on each call, or regenerate with `API_URL` pointing at your deployment:

```ts
import { postTradingAgents, type TradingAgentResponse } from "ai-broker-api-client"

const { data } = await postTradingAgents({
  body: { ticker: "NVDA" },
})
```

## What it covers

| Area | Operations |
| --- | --- |
| **Stocks** | quotes, historical data, search/autocomplete, trending, gainers, delisted, sectors, screener, statistical prediction |
| **Agents** | `postTradingAgents`, `postDebateAgents`, `getDebateAgents`, `getGroqDebate`, `postGroqDebate` |
| **Backtesting** | `postBacktest`, `postBacktestTechnical` |
| **Strategies** | list/create/update/delete + algo script catalogue |
| **Portfolio & user** | portfolio, signals, settings, initialization |
| **Prediction markets** | Polymarket markets and positions |
| **Copy trading** | ZuluTrade search, top rank, sync |
| **Filings** | SEC company filings by ticker or CIK |

## Regenerating

Source spec: `apps/ai-broker-web` OpenAPI document. From this package:

```bash
bun run build:api
```

Configuration: [`openapi-ts.config.js`](./openapi-ts.config.js). Default base URL: [`baseurl.ts`](./baseurl.ts) (override with `API_URL` at generation time).

## Scripts

```bash
bunx turbo run build --filter=ai-broker-api-client
bunx turbo run test --filter=ai-broker-api-client
bunx turbo run type-check --filter=ai-broker-api-client
bun run build:api
```

## Related

- [`packages/mcp-server`](../mcp-server) — same API as MCP tools
- [API reference](https://autoinvestment.broker/api)
- [Project documentation](https://docs.autoinvestment.broker/)
- [Agent note](../../docs/agents/packages/ai-broker-api-client/CLAUDE.md)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
