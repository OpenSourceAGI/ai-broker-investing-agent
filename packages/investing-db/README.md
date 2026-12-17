<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md"><img src="https://img.shields.io/badge/license-PROSPER-blue" alt="PROSPER license" /></a>
    <br />
    <a href="https://www.npmjs.com/package/investing-db"><img src="https://img.shields.io/npm/v/investing-db.svg" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/investing-db"><img src="https://img.shields.io/npm/dm/investing-db.svg" alt="NPM Monthly Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-db"><img src="https://img.shields.io/npm/dt/investing-db.svg" alt="NPM Total Downloads" /></a>
    <a href="https://www.npmjs.com/package/investing-db"><img src="https://img.shields.io/npm/types/investing-db" alt="TypeScript types" /></a>
    <br />
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/stargazers"><img src="https://img.shields.io/github/stars/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Stars" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/issues"><img src="https://img.shields.io/github/issues/OpenSourceAGI/ai-broker-investing-agent?logo=github" alt="GitHub Issues" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls"><img src="https://img.shields.io/github/issues-pr/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs" alt="Open Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/pulls?q=is%3Apr+is%3Aclosed"><img src="https://img.shields.io/github/issues-pr-closed/OpenSourceAGI/ai-broker-investing-agent?logo=github&label=PRs%20merged&color=8957e5" alt="Merged Pull Requests" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/discussions"><img src="https://img.shields.io/github/discussions/OpenSourceAGI/ai-broker-investing-agent" alt="GitHub Discussions" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/commits/master/"><img src="https://img.shields.io/github/last-commit/OpenSourceAGI/ai-broker-investing-agent/master.svg" alt="GitHub last commit" /></a>
    <br />
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/investing-db"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" /> <img src="https://img.shields.io/badge/Drizzle%20ORM-C5F74F?logo=drizzle&logoColor=white" alt="Drizzle ORM" />
</p>
<!-- template-git-repo:badges:end -->

# investing-db

Drizzle ORM schema and **Cloudflare D1** database client for investing data (stocks, positions, prediction markets, leaders, etc.).

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

Also available via the [`investing`](../investing) umbrella re-exports for backward-compatible imports.

## Features

- Drizzle schema + relations for the broker D1 database
- Workers binding via `globalThis.__CLOUDFLARE_ENV__` (no `cloudflare:workers` import)
- HTTP D1 driver for scripts/CI outside Workers

## Installation

```bash
bun add investing-db
# or
npm install investing-db
# or
pnpm add investing-db
```

From this monorepo (workspace link):

```bash
bun install
bunx turbo run build --filter=investing-db
```

## Usage

```ts
import { db } from "investing-db"
// schema tables are re-exported from this package
```

`drizzle-orm` is a **peer dependency** — install it in the consuming app/workspace.

## API surface

| Export | Description |
| --- | --- |
| `db` | Lazy Drizzle client (D1 binding or HTTP proxy) |
| schema / relations | Table definitions used by the web app and sync jobs |
| D1 HTTP helpers | Credentials + driver for non-Workers runtimes |

## Environment

```env
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_D1_TOKEN=
CLOUDFLARE_DATABASE_ID=
```

On Workers, the `DB` binding is injected by the app worker — do not import `cloudflare:workers` here.

## Notes

This package must stay runnable on both Cloudflare Workers and plain Node/Bun scripts.

## Scripts

```bash
bunx turbo run build --filter=investing-db
bunx turbo run test --filter=investing-db
bunx turbo run type-check --filter=investing-db
```

## Related

- [`investing` umbrella](../investing)
- [`PATH_MAP.md`](../investing/PATH_MAP.md)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
