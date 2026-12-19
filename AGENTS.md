<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

# AGENTS.md — AI Broker Investing Agent

Orientation for coding agents working in this repository. Read this first; the
detailed notes live in [`docs/agents/architecture/`](docs/agents/architecture/)
and are linked from each section below.

A **Bun + Turborepo monorepo**. Multi-agent trading research — LLM analyst
agents that debate a position, algorithmic entry/exit signals, copy-trading
leaderboards and prediction-market arbitrage — shipped as one Next.js app on
Cloudflare Workers at [autoinvestment.broker](https://autoinvestment.broker).

> **This code reasons about money.** Trading logic, position sizing and risk
> limits are not ordinary business rules — a wrong sign or an off-by-one on a
> threshold moves real capital. Never loosen a risk guard, widen a position cap
> or disable a validation to make a test pass.

## Ground rules

1. **Bun, never npm or yarn.** `packageManager` pins `bun@1.3.11` and CI
   installs with it. The README's `npm` examples are stale — use `bun`.
2. **Lockfiles are deliberately not committed here.** CI runs a plain
   `bun install` *without* `--frozen-lockfile`. Do not add `bun.lock`.
3. **Find the owning package before you edit.** Trading behaviour lives in
   `packages/investing`, not in the app that renders it. See [`architecture/overview.md`](docs/agents/architecture/overview.md).
4. **Packages are consumed as built `dist/`, not live source.** A package edit
   that "doesn't show up" almost always means it was not rebuilt. See
   [`architecture/monorepo.md`](docs/agents/architecture/monorepo.md).
5. **`third-party-trading-bots/` is vendored reference material.** It is
   outside the workspace globs, turbo never fans out into it, and nothing there
   ships. Read it as prior art; do not edit it, import from it, or fix its
   lint.
6. **Generated code is not hand-edited.** `packages/ai-broker-api-client` is
   generated from the OpenAPI spec and `packages/mcp-server` from the same
   spec — change the source route, then regenerate.
7. **Respect package boundaries.** Import from a package's public entry point,
   never reach into its internals.
8. **Never commit secrets**, API keys, broker credentials, or build output.
   Broker and LLM keys belong in Worker secrets — see
   [`architecture/web-app.md`](docs/agents/architecture/web-app.md).

## Where things live

| You want to change… | Go to |
| --- | --- |
| Trading agents, signals, market data, brokers | `packages/investing-*` (umbrella: `packages/investing`) |
| Prediction markets, cross-venue arbitrage | `packages/investing-prediction-markets` |
| Internally created (Kuest) prediction markets | `packages/prediction-market` |
| Congress / earnings / CFTC data providers | `packages/fin-data-api` |
| Crypto wallet UI, Ethereum tools, wallet MCP client | `packages/crypto-wallet` |
| TRUSTCHAIN pooled vault contracts (MVP, not deployed) | `packages/trust-chain` |
| The typed API client (generated) | `packages/ai-broker-api-client` |
| The MCP server (generated) | `packages/mcp-server` |
| Routes, `/api` handlers, auth, D1 schema, crons | `apps/ai-broker-web` |
| The native desktop/mobile app (Tauri shell around the site) | `apps/ai-broker-native-wrapper` |
| User-facing documentation | `apps/ai-broker-web/content/docs` |
| Internal runbooks and decision records | `devdocs/` |

Full map: [`architecture/overview.md`](docs/agents/architecture/overview.md) ·
trading domain: [`architecture/trading.md`](docs/agents/architecture/trading.md).

## Commands

```bash
bun install                    # never npm/yarn
bun run dev                    # turbo run dev
bun run build                  # turbo run build across the graph
bun run test                   # turbo run test
bun run test:coverage          # per-workspace coverage, merged to coverage/lcov.info
bun run type-check             # tsc --noEmit everywhere

bunx turbo run test --filter=investing --filter=investing-*     # much faster while iterating
```

Database and deploy commands live in
[`architecture/web-app.md`](docs/agents/architecture/web-app.md).

## Before you open a PR

- Run the touched workspace's own tests, then `bun run test` from the root.
- Run `bun run build` if you changed anything a sibling workspace imports.
- Add or update a test for every behaviour change — especially anything that
  sizes a position, sets a threshold, or decides a trade.
- Update the workspace's `README.md` and its note under
  [`docs/agents/`](docs/agents/) when behaviour or public API changes.
- Commit style is **gitmoji + conventional commits**:
  `✨ feat(scope): what changed`. See
  [`architecture/conventions.md`](docs/agents/architecture/conventions.md).
- Target `master`. Keep the PR focused; no drive-by refactors.

## Detailed notes

| Note | Covers |
| --- | --- |
| [overview.md](docs/agents/architecture/overview.md) | System architecture, the request path, every package and app |
| [monorepo.md](docs/agents/architecture/monorepo.md) | Workspaces, the `dist` trap, turbo, the test-runner split |
| [web-app.md](docs/agents/architecture/web-app.md) | The deployed Cloudflare app: Worker, D1, auth, crons, deploy, migrations |
| [trading.md](docs/agents/architecture/trading.md) | Agents, strategies, brokers, prediction markets, and the rules around risk |
| [conventions.md](docs/agents/architecture/conventions.md) | Code style, commits, PRs, CI, publishing, security |

## Per-workspace notes

Each app and package has its own note. They live under `docs/agents/` mirroring the
workspace path — `packages/investing` is documented in
`docs/agents/packages/investing/CLAUDE.md` — so every agent instruction in the repo
sits in one tree rather than beside the source.

| Workspace | Note |
| --- | --- |
| `apps/ai-broker-web` | [docs/agents/apps/ai-broker-web/CLAUDE.md](docs/agents/apps/ai-broker-web/CLAUDE.md) |
| `apps/ai-broker-native-wrapper` | [docs/agents/apps/ai-broker-native-wrapper/CLAUDE.md](docs/agents/apps/ai-broker-native-wrapper/CLAUDE.md) |
| `packages/ai-broker-api-client` | [docs/agents/packages/ai-broker-api-client/CLAUDE.md](docs/agents/packages/ai-broker-api-client/CLAUDE.md) |
| `packages/crypto-wallet` | [docs/agents/packages/crypto-wallet/CLAUDE.md](docs/agents/packages/crypto-wallet/CLAUDE.md) |
| `packages/fin-data-api` | [docs/agents/packages/fin-data-api/CLAUDE.md](docs/agents/packages/fin-data-api/CLAUDE.md) |
| `packages/investing` | [docs/agents/packages/investing/CLAUDE.md](docs/agents/packages/investing/CLAUDE.md) |
| `packages/prediction-market` | [docs/agents/packages/prediction-market/CLAUDE.md](docs/agents/packages/prediction-market/CLAUDE.md) |
| `packages/trust-chain` | [docs/agents/packages/trust-chain/CLAUDE.md](docs/agents/packages/trust-chain/CLAUDE.md) |
| `packages/mcp-server` | [docs/agents/packages/mcp-server/CLAUDE.md](docs/agents/packages/mcp-server/CLAUDE.md) |

## Agent config layout

| Path | Role |
| --- | --- |
| `AGENTS.md` | Shared instructions (this file) — source of truth for Cursor, Claude Code, Gemini, and Codex |
| `CLAUDE.md` / `GEMINI.md` | Thin adapters that import `@AGENTS.md` |
| `.agents/skills/` | Shared Agent Skills (`SKILL.md` folders) |
| `.claude/skills` | Symlink to `.agents/skills` for Claude Code |
| `.claude/settings.json` | Claude Code permissions / hooks (Claude-only) |
| `.cursor/skills` | Symlink to `.agents/skills` for Cursor |
| `.cursor/rules/*.mdc` | Optional Cursor-only glob-scoped rules |
| `.cursor/agents/` / `.cursor/commands/` | Cursor adapters for subagents and slash commands |
| `docs/agents/` | Architecture and per-workspace agent notes |
