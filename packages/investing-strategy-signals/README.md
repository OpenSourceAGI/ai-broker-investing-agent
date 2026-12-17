<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md"><img src="https://img.shields.io/badge/license-PROSPER-blue" alt="PROSPER license" /></a>
    <br />
    <a href="https://www.npmjs.com/package/investing-strategy-signals"><img src="https://img.shields.io/npm/v/investing-strategy-signals.svg" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/investing-strategy-signals"><img src="https://img.shields.io/npm/dm/investing-strategy-signals.svg" alt="NPM Monthly Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-strategy-signals"><img src="https://img.shields.io/npm/dt/investing-strategy-signals.svg" alt="NPM Total Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-strategy-signals"><img src="https://img.shields.io/npm/types/investing-strategy-signals" alt="TypeScript types" /></a>
    <br />
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/stargazers"><img src="https://img.shields.io/github/stars/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Stars" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/issues"><img src="https://img.shields.io/github/issues/OpenSourceAGI/ai-broker-investing-agent?logo=github" alt="GitHub Issues" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls"><img src="https://img.shields.io/github/issues-pr/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs" alt="Open Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls?q=is%3Apr+is%3Aclosed"><img src="https://img.shields.io/github/issues-pr-closed/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs%20merged&color=8957e5" alt="Merged Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/discussions"><img src="https://img.shields.io/github/discussions/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Discussions" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/commits/master/"><img src="https://img.shields.io/github/last-commit/OpenSourceAGI/ai-broker-investing-agent/master.svg" alt="GitHub last commit" /></a>
    <br />
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/investing-strategy-signals"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" /> <img src="https://img.shields.io/badge/Zod-3E67B1?logo=zod&logoColor=white" alt="Zod" />
</p>
<!-- template-git-repo:badges:end -->

# investing-strategy-signals

Normalized **strategy signals**, proposal/risk contracts, venue/data mappings, guards, and paper mocks that connect third-party and internal sources into the agent pipeline.

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

Also available via the [`investing`](../investing) umbrella re-exports for backward-compatible imports.

## Features

- Pure `StrategySource` adapters (Kalshi momentum/vibe, Gabagool, BTC fusion, copy sizing, hedge-fund technicals, red flags)
- Validation, proposal selection, risk gate, fees, execution adapters
- Mock venue / equity broker + fixture data provider
- Survival posture multipliers for demo policy
- Fixture data under `investing-strategy-signals/fixtures/*`

## Installation

```bash
bun add investing-strategy-signals
# or
npm install investing-strategy-signals
# or
pnpm add investing-strategy-signals
```

From this monorepo (workspace link):

```bash
bun install
bunx turbo run build --filter=investing-strategy-signals
```

## Usage

```ts
import {
  kalshiMomentumSource,
  applyRiskGate,
  selectProposal,
  validateSignal,
} from "investing-strategy-signals"

const signals = kalshiMomentumSource.run({ ticks }, context)
const proposal = selectProposal(signals)
const verdict = applyRiskGate(proposal, limits, account)
```

## API surface

Exports types (`NormalizedSignal`, `TradeProposal`, `RiskLimits`, `RiskVerdict`, …), validators, report formatters, proposal/risk/fee/execution helpers, venue mappings, survival posture, registered sources, and replay utilities.


## Notes

Register executable sources so freshness/guards run; unregistered third-party proposals fail closed. Never loosen risk caps to make a test pass.

## Scripts

```bash
bunx turbo run build --filter=investing-strategy-signals
bunx turbo run test --filter=investing-strategy-signals
bunx turbo run type-check --filter=investing-strategy-signals
```

## Related

- [`investing` umbrella](../investing)
- [`PATH_MAP.md`](../investing/PATH_MAP.md)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
