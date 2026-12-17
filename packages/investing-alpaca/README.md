<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md"><img src="https://img.shields.io/badge/license-PROSPER-blue" alt="PROSPER license" /></a>
    <br />
    <a href="https://www.npmjs.com/package/investing-alpaca"><img src="https://img.shields.io/npm/v/investing-alpaca.svg" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/investing-alpaca"><img src="https://img.shields.io/npm/dm/investing-alpaca.svg" alt="NPM Monthly Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-alpaca"><img src="https://img.shields.io/npm/dt/investing-alpaca.svg" alt="NPM Total Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-alpaca"><img src="https://img.shields.io/npm/types/investing-alpaca" alt="TypeScript types" /></a>
    <br />
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/stargazers"><img src="https://img.shields.io/github/stars/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Stars" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/issues"><img src="https://img.shields.io/github/issues/OpenSourceAGI/ai-broker-investing-agent?logo=github" alt="GitHub Issues" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls"><img src="https://img.shields.io/github/issues-pr/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs" alt="Open Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls?q=is%3Apr+is%3Aclosed"><img src="https://img.shields.io/github/issues-pr-closed/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs%20merged&color=8957e5" alt="Merged Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/discussions"><img src="https://img.shields.io/github/discussions/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Discussions" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/commits/master/"><img src="https://img.shields.io/github/last-commit/OpenSourceAGI/ai-broker-investing-agent/master.svg" alt="GitHub last commit" /></a>
    <br />
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/investing-alpaca"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" />
</p>
<!-- template-git-repo:badges:end -->

# investing-alpaca

Alpaca broker **REST client factory** and **MCP client** helpers for paper/live trading, market data, and strategy tools.

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

Also available via the [`investing`](../investing) umbrella re-exports for backward-compatible imports.

## Features

- `createAlpacaClient` / `createAlpacaBrokerClient` wrappers around `@alpacahq/alpaca-trade-api`
- Paper trading by default
- Alpaca MCP client types and helpers

## Installation

```bash
bun add investing-alpaca
# or
npm install investing-alpaca
# or
pnpm add investing-alpaca
```

From this monorepo (workspace link):

```bash
bun install
bunx turbo run build --filter=investing-alpaca
```

## Usage

```ts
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
```

## API surface

| Export | Description |
| --- | --- |
| `createAlpacaClient(config?)` | Trading API client (`paper` default `true`) |
| `createAlpacaBrokerClient(config?)` | Broker API client |
| `AlpacaConfig` | `paper`, `keyId`, `secretKey`, `baseUrl` |
| Alpaca MCP helpers | Types + client for the Alpaca MCP server |

## Environment

```env
ALPACA_API_KEY=          # or APCA_API_KEY_ID / ALPACA_KEY_ID
ALPACA_SECRET=           # or APCA_API_SECRET_KEY / ALPACA_SECRET_KEY
ALPACA_BASE_URL=         # optional; paper vs live defaults apply
NEXT_PUBLIC_ALPACA_MCP_URL=  # MCP client (default http://localhost:3001)
```


## Scripts

```bash
bunx turbo run build --filter=investing-alpaca
bunx turbo run test --filter=investing-alpaca
bunx turbo run type-check --filter=investing-alpaca
```

## Related

- [`investing` umbrella](../investing)
- [`PATH_MAP.md`](../investing/PATH_MAP.md)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
