<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md"><img src="https://img.shields.io/badge/license-PROSPER-blue" alt="PROSPER license" /></a>
    <br />
    <a href="https://www.npmjs.com/package/investing-stocks"><img src="https://img.shields.io/npm/v/investing-stocks.svg" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/investing-stocks"><img src="https://img.shields.io/npm/dm/investing-stocks.svg" alt="NPM Monthly Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-stocks"><img src="https://img.shields.io/npm/dt/investing-stocks.svg" alt="NPM Total Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-stocks"><img src="https://img.shields.io/npm/types/investing-stocks" alt="TypeScript types" /></a>
    <br />
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/stargazers"><img src="https://img.shields.io/github/stars/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Stars" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/issues"><img src="https://img.shields.io/github/issues/OpenSourceAGI/ai-broker-investing-agent?logo=github" alt="GitHub Issues" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls"><img src="https://img.shields.io/github/issues-pr/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs" alt="Open Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls?q=is%3Apr+is%3Aclosed"><img src="https://img.shields.io/github/issues-pr-closed/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs%20merged&color=8957e5" alt="Merged Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/discussions"><img src="https://img.shields.io/github/discussions/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Discussions" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/commits/master/"><img src="https://img.shields.io/github/last-commit/OpenSourceAGI/ai-broker-investing-agent/master.svg" alt="GitHub last commit" /></a>
    <br />
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/investing-stocks"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" />
</p>
<!-- template-git-repo:badges:end -->

# investing-stocks

Stock **metadata, quotes, SEC filings**, Finnhub helpers, quote caching, and **deterministic signal-only strategies** over OHLCV bars. Strategies return `TradeSignal[]` and never place orders.

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

Also available via the [`investing`](../investing) umbrella re-exports for backward-compatible imports.

## Features

- Yahoo Finance wrappers and unified `getQuote` / `getHistoricalQuotes`
- SEC EDGAR filings via `sec-edgar-toolkit`
- Unified quote service + Finnhub utilities
- Packaged stock-name / index data (`investing-stocks/stock-names-data/*`)
- Signal-only strategies: EMA crossover, BB/RSI breakout, adaptive efficiency, capitulation-Z

## Installation

```bash
bun add investing-stocks
# or
npm install investing-stocks
# or
pnpm add investing-stocks
```

From this monorepo (workspace link):

```bash
bun install
bunx turbo run build --filter=investing-stocks
```

## Usage

```ts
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
```

## API surface

| Area | Highlights |
| --- | --- |
| Quotes / history | `getQuote` / `getQuotes` / `getHistoricalQuotes` (unified), `yahooFinance` wrapper |
| Filings | `yahooFinance.getSECFilings` / SEC toolkit wrappers |
| Names / data | Stock name resolution + JSON data subpath |
| Strategies | `evaluateEmaCrossover`, BB/RSI breakout, adaptive efficiency, capitulation-Z |


## Notes

Do not re-export build-time scrapers as runtime API. Strategies are signal-only — execution belongs in brokers / the agent graph.

## Scripts

```bash
bunx turbo run build --filter=investing-stocks
bunx turbo run test --filter=investing-stocks
bunx turbo run type-check --filter=investing-stocks
```

## Related

- [`investing` umbrella](../investing)
- [`PATH_MAP.md`](../investing/PATH_MAP.md)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
