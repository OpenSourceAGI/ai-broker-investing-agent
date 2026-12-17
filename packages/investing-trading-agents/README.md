<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md"><img src="https://img.shields.io/badge/license-PROSPER-blue" alt="PROSPER license" /></a>
    <br />
    <a href="https://www.npmjs.com/package/investing-trading-agents"><img src="https://img.shields.io/npm/v/investing-trading-agents.svg" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/investing-trading-agents"><img src="https://img.shields.io/npm/dm/investing-trading-agents.svg" alt="NPM Monthly Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-trading-agents"><img src="https://img.shields.io/npm/dt/investing-trading-agents.svg" alt="NPM Total Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-trading-agents"><img src="https://img.shields.io/npm/types/investing-trading-agents" alt="TypeScript types" /></a>
    <br />
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/stargazers"><img src="https://img.shields.io/github/stars/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Stars" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/issues"><img src="https://img.shields.io/github/issues/OpenSourceAGI/ai-broker-investing-agent?logo=github" alt="GitHub Issues" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls"><img src="https://img.shields.io/github/issues-pr/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs" alt="Open Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls?q=is%3Apr+is%3Aclosed"><img src="https://img.shields.io/github/issues-pr-closed/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs%20merged&color=8957e5" alt="Merged Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/discussions"><img src="https://img.shields.io/github/discussions/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Discussions" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/commits/master/"><img src="https://img.shields.io/github/last-commit/OpenSourceAGI/ai-broker-investing-agent/master.svg" alt="GitHub last commit" /></a>
    <br />
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/investing-trading-agents"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" /> <img src="https://img.shields.io/badge/LangChain-1C3C3C?logoColor=white" alt="LangChain" /> <img src="https://img.shields.io/badge/Zod-3E67B1?logo=zod&logoColor=white" alt="Zod" />
</p>
<!-- template-git-repo:badges:end -->

# investing-trading-agents

Multi-agent **trading research graph** (LangGraph): market/news analysts, bull/bear researchers, trader, risk team/judge, and fund manager — plus prediction-market research adapters.

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

Also available via the [`investing`](../investing) umbrella re-exports for backward-compatible imports.

## Features

- `TradingAgentsGraph` orchestration
- Analyst / researcher / trader / risk / fund-manager agents
- Scripted LLM utilities for deterministic demos/tests
- Prediction-market adapters (`predictionMarketResearch`, `reviewPredictionMarketIntent`)
- Subpaths: `strategy-signals-demo`, `prediction-market-adapters`

## Installation

```bash
bun add investing-trading-agents
# or
npm install investing-trading-agents
# or
pnpm add investing-trading-agents
```

From this monorepo (workspace link):

```bash
bun install
bunx turbo run build --filter=investing-trading-agents
```

## Usage

```ts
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
```

## API surface

| Export / subpath | Description |
| --- | --- |
| Root | Graph, agents, memory, LLM client, data tools, adapters |
| `investing-trading-agents/strategy-signals-demo` | Paper demo helpers |
| `investing-trading-agents/prediction-market-adapters` | PM research / intent review |


## Notes

With `riskReview: true`, an account snapshot is required so the gate can check cash/holdings. Invalid model output cannot grant approval.

## Scripts

```bash
bunx turbo run build --filter=investing-trading-agents
bunx turbo run test --filter=investing-trading-agents
bunx turbo run type-check --filter=investing-trading-agents
```

## Related

- [`investing` umbrella](../investing)
- [`PATH_MAP.md`](../investing/PATH_MAP.md)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
