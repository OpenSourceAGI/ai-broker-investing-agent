<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md"><img src="https://img.shields.io/badge/license-PROSPER-blue" alt="PROSPER license" /></a>
    <br />
    <a href="https://www.npmjs.com/package/investing-prediction-markets"><img src="https://img.shields.io/npm/v/investing-prediction-markets.svg" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/investing-prediction-markets"><img src="https://img.shields.io/npm/dm/investing-prediction-markets.svg" alt="NPM Monthly Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-prediction-markets"><img src="https://img.shields.io/npm/dt/investing-prediction-markets.svg" alt="NPM Total Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-prediction-markets"><img src="https://img.shields.io/npm/types/investing-prediction-markets" alt="TypeScript types" /></a>
    <br />
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/stargazers"><img src="https://img.shields.io/github/stars/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Stars" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/issues"><img src="https://img.shields.io/github/issues/OpenSourceAGI/ai-broker-investing-agent?logo=github" alt="GitHub Issues" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls"><img src="https://img.shields.io/github/issues-pr/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs" alt="Open Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls?q=is%3Apr+is%3Aclosed"><img src="https://img.shields.io/github/issues-pr-closed/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs%20merged&color=8957e5" alt="Merged Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/discussions"><img src="https://img.shields.io/github/discussions/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Discussions" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/commits/master/"><img src="https://img.shields.io/github/last-commit/OpenSourceAGI/ai-broker-investing-agent/master.svg" alt="GitHub last commit" /></a>
    <br />
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/investing-prediction-markets"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" /> <img src="https://img.shields.io/badge/Zod-3E67B1?logo=zod&logoColor=white" alt="Zod" />
</p>
<!-- template-git-repo:badges:end -->

# investing-prediction-markets

Prediction-market **agents**, venue/data clients, **cross-platform arbitrage**, paper strategies, and execution helpers. Ported from Deno/Supabase edge functions (MIT — keep `./LICENSE`).

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

Also available via the [`investing`](../investing) umbrella re-exports for backward-compatible imports.

## Features

- AI clients: OpenAI, Grok/xAI, BlockRun (x402)
- Kalshi (DFlow) + Polymarket (Dome/Gamma/CLOB) data clients
- `runEventAnalysisAgent`, `runBookmakerAgent`, `runMapperAgent`
- `findArbitrage`, `getEvents`
- Strategies: Kalshi momentum, Gabagool, BTC 15m fusion, copy-trade sizing
- In-memory paper executor (`execution/paper`)

## Installation

```bash
bun add investing-prediction-markets
# or
npm install investing-prediction-markets
# or
pnpm add investing-prediction-markets
```

From this monorepo (workspace link):

```bash
bun install
bunx turbo run build --filter=investing-prediction-markets
```

## Usage

```ts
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
```

## API surface

| Export / subpath | Description |
| --- | --- |
| Root barrel | Types, AI, Kalshi/Polymarket data, agents, arbitrage, events, namespaced clients |
| `investing-prediction-markets/strategies/*` | Explicit strategy entry points |
| `investing-prediction-markets/execution/paper` | Paper executor |

## Environment

```env
OPENAI_API_KEY=
XAI_API_KEY=
BLOCKRUN_WALLET_KEY=
DOME_API_KEY=
DFLOW_API_KEY=
```

## Notes

Paper demos are strategy demonstrations, not live execution systems. Do not loosen risk guards when wiring strategies into the trading graph.

## Scripts

```bash
bunx turbo run build --filter=investing-prediction-markets
bunx turbo run test --filter=investing-prediction-markets
bunx turbo run type-check --filter=investing-prediction-markets
```

## Related

- [`investing` umbrella](../investing)
- [`PATH_MAP.md`](../investing/PATH_MAP.md)
- [Prediction markets walkthrough](../../devdocs/prediction-markets-agent-system-walkthrough.md)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
