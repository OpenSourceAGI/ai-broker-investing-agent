<!-- template-git-repo:badges:start -->
<p align="center">
    <a href="https://docs.autoinvestment.broker/"><img src="https://img.shields.io/badge/Docs-blue?logo=ReadTheDocs&logoColor=white" alt="Documentation" /></a>
    <a href="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent"><img src="https://codecov.io/gh/OpenSourceAGI/ai-broker-investing-agent/graph/badge.svg" alt="Coverage" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml"><img src="https://github.com/OpenSourceAGI/ai-broker-investing-agent/actions/workflows/test.yml/badge.svg?branch=master" alt="CI status" /></a>
    <a href="https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md"><img src="https://img.shields.io/badge/license-PROSPER-blue" alt="PROSPER license" /></a>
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
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/mcp-server"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/Zod-3E67B1?logo=zod&logoColor=white" alt="Zod" /> <img src="https://img.shields.io/badge/MCP-412991?logoColor=white" alt="MCP" />
</p>
<!-- template-git-repo:badges:end -->

# api-mcp-server

MCP server **auto-generated** from the Auto Investment Broker OpenAPI spec using [mcp-use](https://mcp-use.com). Exposes the broker HTTP API as MCP tools (inspector + streamable HTTP).

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

**Do not hand-edit generated tool registrations.** Change the OpenAPI source route/spec, then regenerate.

## Features

- 33 API tools covering stocks, agents, backtests, strategies, portfolio, Polymarket, ZuluTrade, SEC filings
- Built-in inspector UI at `/inspector`
- Streamable HTTP MCP transport
- Bearer token / custom auth header support
- UI widgets compatible with ChatGPT and MCP-UI

## Installation

This is a **private workspace package**. Use it from the monorepo (or a git dependency), not as a public npm install:

```bash
# from the monorepo root
bun install
bunx turbo run build --filter=api-mcp-server
```

```ts
import { /* … */ } from "api-mcp-server"
```

## Quick start

```bash
cd packages/mcp-server
cp .env.example .env   # set API_BASE_URL / API_KEY as needed
bun install            # from repo root ideally
bun run dev            # or: bun start
```

Open http://localhost:3000/inspector to exercise tools.

## Environment variables

| Variable | Description | Default |
| --- | --- | --- |
| `PORT` | Server port | `3000` |
| `NODE_ENV` | `development` / `production` | `development` |
| `API_BASE_URL` | Upstream broker API | `https://autoinvestment.broker/api` |
| `API_KEY` | Bearer token | — |
| `API_AUTH_HEADER` | Custom header (`Header:value`) | — |
| `MCP_URL` | Public MCP URL (widgets) | `http://localhost:3000` |
| `ALLOWED_ORIGINS` | CORS allow-list in production | — |

## Connect

Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "api-mcp-server": {
      "url": "http://localhost:3000/mcp"
    }
  }
}
```

ChatGPT Apps SDK / MCP clients: `http://localhost:3000/mcp`.

## HTTP endpoints

| Endpoint | Description |
| --- | --- |
| `GET /inspector` | Interactive tool testing UI |
| `POST /mcp` | MCP protocol endpoint |
| `GET /sse` | Server-Sent Events endpoint |
| `GET /health` | Health check |

## Available tools (summary)

Tools mirror the OpenAPI operations, including `get_stocks_trending`, `get_stocks_quote_symbol`, `post_trading_agents`, `post_debate_agents`, `post_backtest`, `get_polymarket_markets`, `get_zulu_top_rank`, portfolio/strategy CRUD, and SEC filings. See the inspector or `src/tools-config.js` for the full list.

## Scripts

```bash
bunx turbo run build --filter=api-mcp-server
bunx turbo run test --filter=api-mcp-server
bunx turbo run type-check --filter=api-mcp-server
bun run start
bun run dev
```

## Related

- [`packages/ai-broker-api-client`](../ai-broker-api-client) — typed HTTP client for the same API
- [Agent note](../../docs/agents/packages/mcp-server/CLAUDE.md)
- [mcp-use](https://mcp-use.com)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
