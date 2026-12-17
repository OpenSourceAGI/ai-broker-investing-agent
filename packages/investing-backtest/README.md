<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md"><img src="https://img.shields.io/badge/license-PROSPER-blue" alt="PROSPER license" /></a>
    <br />
    <a href="https://www.npmjs.com/package/investing-backtest"><img src="https://img.shields.io/npm/v/investing-backtest.svg" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/investing-backtest"><img src="https://img.shields.io/npm/dm/investing-backtest.svg" alt="NPM Monthly Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-backtest"><img src="https://img.shields.io/npm/dt/investing-backtest.svg" alt="NPM Total Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-backtest"><img src="https://img.shields.io/npm/types/investing-backtest" alt="TypeScript types" /></a>
    <br />
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/stargazers"><img src="https://img.shields.io/github/stars/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Stars" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/issues"><img src="https://img.shields.io/github/issues/OpenSourceAGI/ai-broker-investing-agent?logo=github" alt="GitHub Issues" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls"><img src="https://img.shields.io/github/issues-pr/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs" alt="Open Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls?q=is%3Apr+is%3Aclosed"><img src="https://img.shields.io/github/issues-pr-closed/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs%20merged&color=8957e5" alt="Merged Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/discussions"><img src="https://img.shields.io/github/discussions/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Discussions" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/commits/master/"><img src="https://img.shields.io/github/last-commit/OpenSourceAGI/ai-broker-investing-agent/master.svg" alt="GitHub last commit" /></a>
    <br />
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/investing-backtest"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" />
</p>
<!-- template-git-repo:badges:end -->

# investing-backtest

Backtest **catalog**, bar normalization, cost validation, and strategy runners that can emit agent-facing trade signals.

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

Also available via the [`investing`](../investing) umbrella re-exports for backward-compatible imports.

## Features

- `BACKTEST_CATALOG` / `getStrategy` / `describeCatalog`
- `runBacktests`, `simulate`, `validateCosts`
- Strategies: Kalshi momentum, hedge-fund technicals, indicatorts
- Fixture bars for offline tests
- `toAgentTradeSignal` bridge

## Installation

```bash
bun add investing-backtest
# or
npm install investing-backtest
# or
pnpm add investing-backtest
```

From this monorepo (workspace link):

```bash
bun install
bunx turbo run build --filter=investing-backtest
```

## Usage

```ts
import {
  BACKTEST_CATALOG,
  getStrategy,
  runBacktests,
  normalizeBars,
} from "investing-backtest"

const strategy = getStrategy("hedge-fund-technicals")
const results = await runBacktests({ /* request */ })
```

## API surface

| Export | Description |
| --- | --- |
| Catalog | `BACKTEST_CATALOG`, `getStrategy`, `describeCatalog` |
| Runners | `runBacktests`, `simulate`, `validateCosts` |
| Strategies | `kalshiMomentum`, `hedgeFundTechnicals`, `indicatortsStrategies` |
| Bars / fixtures | `normalizeBars`, `loadFixtureBars` |
| Agent bridge | `toAgentTradeSignal` |



## Scripts

```bash
bunx turbo run build --filter=investing-backtest
bunx turbo run test --filter=investing-backtest
bunx turbo run type-check --filter=investing-backtest
```

## Related

- [`investing` umbrella](../investing)
- [`PATH_MAP.md`](../investing/PATH_MAP.md)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
