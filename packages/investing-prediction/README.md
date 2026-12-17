<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md"><img src="https://img.shields.io/badge/license-PROSPER-blue" alt="PROSPER license" /></a>
    <br />
    <a href="https://www.npmjs.com/package/investing-prediction"><img src="https://img.shields.io/npm/v/investing-prediction.svg" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/investing-prediction"><img src="https://img.shields.io/npm/dm/investing-prediction.svg" alt="NPM Monthly Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-prediction"><img src="https://img.shields.io/npm/dt/investing-prediction.svg" alt="NPM Total Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-prediction"><img src="https://img.shields.io/npm/types/investing-prediction" alt="TypeScript types" /></a>
    <br />
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/stargazers"><img src="https://img.shields.io/github/stars/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Stars" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/issues"><img src="https://img.shields.io/github/issues/OpenSourceAGI/ai-broker-investing-agent?logo=github" alt="GitHub Issues" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls"><img src="https://img.shields.io/github/issues-pr/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs" alt="Open Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls?q=is%3Apr+is%3Aclosed"><img src="https://img.shields.io/github/issues-pr-closed/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs%20merged&color=8957e5" alt="Merged Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/discussions"><img src="https://img.shields.io/github/discussions/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Discussions" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/commits/master/"><img src="https://img.shields.io/github/last-commit/OpenSourceAGI/ai-broker-investing-agent/master.svg" alt="GitHub last commit" /></a>
    <br />
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/investing-prediction"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" /> <img src="https://img.shields.io/badge/Zod-3E67B1?logo=zod&logoColor=white" alt="Zod" /> <img src="https://img.shields.io/badge/Drizzle%20ORM-C5F74F?logo=drizzle&logoColor=white" alt="Drizzle ORM" />
</p>
<!-- template-git-repo:badges:end -->

# investing-prediction

Polymarket **sync, analysis, API helpers, and D1 table operations** for prediction markets inside the broker app.

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

Also available via the [`investing`](../investing) umbrella re-exports for backward-compatible imports.

## Features

- Gamma / data-api market + leaderboard fetchers (v2 cursor-paged leaderboard)
- D1 upsert helpers for markets, positions, prices, debates, trade history
- Analysis: price changes, categories, greeks, trust score, timing skill, R-multiple
- Page-streaming bulk sync (`forEachMarketPage` / `syncAllMarkets`) — never materialize the full catalog on Workers

## Installation

```bash
bun add investing-prediction
# or
npm install investing-prediction
# or
pnpm add investing-prediction
```

From this monorepo (workspace link):

```bash
bun install
bunx turbo run build --filter=investing-prediction
```

## Usage

```ts
import { fetchMarkets, fetchLeaderboard } from "investing-prediction"

const markets = await fetchMarkets(50, "volume24hr")
const leaders = await fetchLeaderboard({
  timePeriod: "7d",
  orderBy: "PNL",
  limit: 10,
})
```

## API surface

Public barrel re-exports constants, types, sync orchestration, API modules (`markets`, `leaderboard`, `analytics`, `prices`, `gamma`), DB modules, and analysis helpers. Prefer package-root imports.


## Notes

Parse `clobTokenIds` with the package token-id utils (JSON string, not an array). Syncs upsert and must not clear `polymarket_markets` wholesale (admin publish state lives in listing controls). Use global `fetch`, not `node-fetch` (Workers).

## Scripts

```bash
bunx turbo run build --filter=investing-prediction
bunx turbo run test --filter=investing-prediction
bunx turbo run type-check --filter=investing-prediction
```

## Related

- [`investing` umbrella](../investing)
- [`PATH_MAP.md`](../investing/PATH_MAP.md)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
