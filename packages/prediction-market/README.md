<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="#license"><img src="https://img.shields.io/badge/license-Kuest%20MIT%2BCommons-orange" alt="Kuest MIT + Commons Clause" /></a>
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
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/prediction-market"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/React-20232A?logo=react&logoColor=white" alt="React" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" />
</p>
<!-- template-git-repo:badges:end -->

# prediction-market

Workspace package for **internally created (Kuest) prediction markets** in AI Broker. Domain helpers and risk rules are adapted from [kuest/prediction-market](https://github.com/kuest/prediction-market) (Kuest MIT+Commons — see `LICENSE` and `NOTICE`).

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

This is **not** a full white-label frontend fork. Upstream Next.js/Supabase/infra stay out of the monorepo; we port trading primitives for operator-created markets and expose a thin UI panel.

## Public API

| Export | Contents |
| --- | --- |
| `prediction-market` | Contracts, network, constants, fees, event-creation helpers, order validation, `createInternalMarket` |
| `prediction-market/orders` | Order validation + limit expiration |
| `prediction-market/components` | `<InternalMarketsPanel />` (client) |

## Installation

This is a **private workspace package**. Use it from the monorepo (or a git dependency), not as a public npm install:

```bash
# from the monorepo root
bun install
bunx turbo run build --filter=prediction-market
```

```ts
import { /* … */ } from "prediction-market"
```

## Usage

```ts
import { createInternalMarket } from "prediction-market"
```

```tsx
import { InternalMarketsPanel } from "prediction-market/components"
```

`apps/ai-broker-web` mounts the panel at `/internal-markets` (Trade sidebar, next to Polymarket/Kalshi `/predict`).

## Risk rules (do not loosen)

- Market buy minimum (`MIN_MARKET_BUY_AMOUNT = 1`) and limit share floor (`0.01`)
- Buy funding buffer (`+200` bps) in `calculateBuyOrderFundingRequirement`
- Operator taker fee share band **2000–4500 bps** (20–45%, default 30%)
- Authentic Kuest CTF / exchange contract addresses in `contracts.ts`

## Scripts

```bash
bunx turbo run build --filter=prediction-market
bunx turbo run test --filter=prediction-market
bunx turbo run type-check --filter=prediction-market
```

## Related

- [Agent note](../../docs/agents/packages/prediction-market/CLAUDE.md)
- [TypeScript prediction-market resources](../../devdocs/typescript-prediction-market-resources.md)
- [kuest/prediction-market](https://github.com/kuest/prediction-market)

## License

Kuest Modified MIT + Commons Clause. Production deployments must keep authentic Kuest contracts and orderbook modules. See `LICENSE` and `NOTICE` in this package.
