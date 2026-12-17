<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md"><img src="https://img.shields.io/badge/license-PROSPER-blue" alt="PROSPER license" /></a>
    <br />
    <a href="https://www.npmjs.com/package/investing-live-data"><img src="https://img.shields.io/npm/v/investing-live-data.svg" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/investing-live-data"><img src="https://img.shields.io/npm/dm/investing-live-data.svg" alt="NPM Monthly Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-live-data"><img src="https://img.shields.io/npm/dt/investing-live-data.svg" alt="NPM Total Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-live-data"><img src="https://img.shields.io/npm/types/investing-live-data" alt="TypeScript types" /></a>
    <br />
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/stargazers"><img src="https://img.shields.io/github/stars/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Stars" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/issues"><img src="https://img.shields.io/github/issues/OpenSourceAGI/ai-broker-investing-agent?logo=github" alt="GitHub Issues" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls"><img src="https://img.shields.io/github/issues-pr/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs" alt="Open Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls?q=is%3Apr+is%3Aclosed"><img src="https://img.shields.io/github/issues-pr-closed/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs%20merged&color=8957e5" alt="Merged Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/discussions"><img src="https://img.shields.io/github/discussions/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Discussions" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/commits/master/"><img src="https://img.shields.io/github/last-commit/OpenSourceAGI/ai-broker-investing-agent/master.svg" alt="GitHub last commit" /></a>
    <br />
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/investing-live-data"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" />
</p>
<!-- template-git-repo:badges:end -->

# investing-live-data

**Workers-safe Dukascopy** price/FX client. Rebuilds the dukascopy-node pipeline without `new Function` / headless Chrome WAF recovery so it runs on Cloudflare Workers.

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

Also available via the [`investing`](../investing) umbrella re-exports for backward-compatible imports.

## Features

- Historical and near-real-time rate helpers
- Instrument / timeframe / format types
- Bundled symbol table (`dukascopy-symbols.json`)
- Failure-soft API (`{ success: false }` on upstream errors) for stale-cache routes

## Installation

```bash
bun add investing-live-data
# or
npm install investing-live-data
# or
pnpm add investing-live-data
```

From this monorepo (workspace link):

```bash
bun install
bunx turbo run build --filter=investing-live-data
```

## Usage

```ts
import {
  getHistoricalData,
  getRealTimeData,
  searchInstruments,
} from "investing-live-data"

const bars = await getHistoricalData({
  instrument: "eurusd",
  dates: { from: "2024-01-01", to: "2024-01-31" },
  timeframe: "h1",
})

const live = await getRealTimeData({ instrument: "btcusd", last: 100 })
const matches = searchInstruments("gold")
```

Never call dukascopy-node's `getHistoricalRates` / `getRealTimeRates` directly in Workers — use this package's client.

## API surface

| Export | Description |
| --- | --- |
| `getHistoricalData` / `getRealTimeData` | Workers-safe Dukascopy fetch |
| `searchInstruments` / `getInstrumentBySymbol` | Symbol table helpers |
| `ALL_INSTRUMENTS` / category lists | Bundled instrument metadata |
| Config types | `DukascopyConfig`, `RealTimeConfig`, timeframes, asset categories |


## Notes

Uses `wafMode: "off"` plus browser-like fetch headers. Upstream failures should not crash `/api/markets/global`-style routes.

## Scripts

```bash
bunx turbo run build --filter=investing-live-data
bunx turbo run test --filter=investing-live-data
bunx turbo run type-check --filter=investing-live-data
```

## Related

- [`investing` umbrella](../investing)
- [`PATH_MAP.md`](../investing/PATH_MAP.md)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
