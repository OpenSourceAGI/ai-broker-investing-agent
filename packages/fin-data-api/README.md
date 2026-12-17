<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license" /></a>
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
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/fin-data-api"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Express-000000?logo=express&logoColor=white" alt="Express" /> <img src="https://img.shields.io/badge/Zod-3E67B1?logo=zod&logoColor=white" alt="Zod" /> <img src="https://img.shields.io/badge/Jest-C21325?logo=jest&logoColor=white" alt="Jest" />
</p>
<!-- template-git-repo:badges:end -->

# fin-data-api

TypeScript financial data **HTTP API** with Scalar OpenAPI docs — Congress.gov bills, Seeking Alpha earnings calendar, and CFTC Commitment of Traders reports. Converted from OpenBB Finance API provider patterns.

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

## Features

- Express server with Zod validation and OBBject-style responses
- Scalar interactive docs at `/docs` (+ `/openapi.json`)
- Providers: Congress.gov, Seeking Alpha earnings, CFTC COT
- Jest test suite (`bun run test` / `npm test`)

## Installation

This is a **private workspace package**. Use it from the monorepo (or a git dependency), not as a public npm install:

```bash
# from the monorepo root
bun install
bunx turbo run build --filter=fin-data-api
```

```ts
import { /* … */ } from "fin-data-api"
```

## Quick start

```bash
cd packages/fin-data-api
cp .env.example .env
# CONGRESS_GOV_API_KEY=…
# CFTC_APP_TOKEN=…

bun run dev      # tsx watch
bun run build && bun start
```

Server defaults to http://localhost:3000 — docs at http://localhost:3000/docs.

API keys: [Congress.gov signup](https://api.congress.gov/sign-up/), [CFTC data portal](https://data.cftc.gov/login).

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/congress/bills` | Congressional bills (congress, bill_type, dates, limit, offset, sort_by) |
| `GET` | `/api/earnings/calendar` | Earnings calendar (`start_date`, `end_date`, `country` us/ca) |
| `GET` | `/api/cftc/cot` | COT reports (`id`, dates, `report_type`, `futures_only`) |
| `GET` | `/health` | Health check |
| `GET` | `/docs` | Scalar UI |
| `GET` | `/openapi.json` | OpenAPI document |

### Example

```bash
curl "http://localhost:3000/api/congress/bills?bill_type=hr&congress=118&limit=10"
curl "http://localhost:3000/api/earnings/calendar?start_date=2024-01-01&end_date=2024-01-07&country=us"
curl "http://localhost:3000/api/cftc/cot?id=gold&report_type=legacy"
```

### Response shape

```json
{
  "results": [ … ],
  "provider": "congress_gov",
  "warnings": [],
  "extra": {}
}
```

Keys may also be passed per-request via `X-Congress-Api-Key` / `X-Cftc-App-Token`.

## Scripts

```bash
bunx turbo run build --filter=fin-data-api
bunx turbo run test --filter=fin-data-api
bunx turbo run type-check --filter=fin-data-api
bun run dev
bun start
```

## Related

- [Agent note](../../docs/agents/packages/fin-data-api/CLAUDE.md)
- [OpenBB](https://openbb.co/) (upstream provider inspiration)

## License

MIT — see this package and/or the repository license files.
