# Conventions and General Rules

## Language and style

- TypeScript throughout, ESM. A few older files in `packages/investing`
  (`debate-research/`, `llms.js`) are plain JS — leave them JS unless you are
  converting the whole directory.
- `tsconfig.base.json` at the root carries the shared compiler options; each
  workspace extends it.
- Match the surrounding file's style — naming, import order, comment density.
  There is no repo-wide formatter enforcing it in CI.
- **Comments explain why, not what.** The valuable comments in this codebase
  record a constraint and its cause: why `packages/investing` reads D1 off
  `globalThis` instead of importing `cloudflare:workers`, why every env var is
  optional, why the npm publish job strips `always-auth`. `worker/index.ts`,
  `wrangler.jsonc`, `env.ts` and `npm-publish.yml` are the house style — copy
  that register.
- Keep package boundaries clean: import a sibling from its public entry point,
  never from its internals or its `src/`.

## Generated code

Two workspaces are generated from the app's OpenAPI spec and must not be
hand-edited:

- `packages/ai-broker-api-client` — `@hey-api/openapi-ts`; `*.gen.ts` files.
- `packages/mcp-server` — `mcp-use`; 33 tools.

To change either, change the route in `apps/ai-broker-web/app/api/` (and the
spec at `app/api/openapi.json`), then regenerate.

## Commits

Gitmoji + conventional commits, lowercase subject, imperative mood:

```
✨ feat(admin): add an ADMIN_EMAILS-gated admin area with users and database controls
🐛 fix(stocks): correct API validation, caching, and chart zoom resolution
📝 docs(ai-broker): restructure docs into sections and adopt the shared Fumadocs template
👷 ci: add Codecov coverage reporting across the monorepo
🔒 docs: add SECURITY.md with private vulnerability reporting policy
```

Scope is the workspace or subsystem name. Version-bump commits are generated
(`chore: bump published package versions [skip ci]`) — do not write them by
hand.

## Pull requests

- Target `main`. One concern per PR; no drive-by refactors.
- Say what changed, why, which workspaces are affected, and whether a published
  package needs a version bump.
- **Call out every change to a risk guard, threshold, or default position size
  in its own line of the description.** See [trading.md](trading.md).
- Include test results; screenshots for UI changes.
- If you could not run a check, say so and why.

## Tests

- Add or update tests for every behaviour change and bug fix.
- Run the touched workspace's own suite first — it is far faster than the root
  run — then `bun run test` from the root.
- Vitest everywhere except `packages/fin-data-api`, which is Jest. See
  [monorepo.md](monorepo.md).
- Tests run under Node. Passing tests do **not** prove the code runs on a
  Cloudflare Worker; see [web-app.md](web-app.md).

## CI

| Workflow | Trigger | What it guards |
| --- | --- | --- |
| `test.yml` | push to `main`/`master`, PR, manual | `bun install` then `bun run test:coverage` (apps + packages), uploads the merged `coverage/lcov.info` to Codecov with per-workspace flags |
| `npm-publish.yml` | push to `master`/`main` | Publishes changed public packages |
| `auto-merge-claude.yml` | PR from trusted actors / `cursor/*` heads | Enables auto-merge; soft-fails approve when Actions cannot approve |
| `auto-merge-and-create-prs.yml` | every 12h | Merges eligible PRs and opens PRs for branches that lack one |
| `update-packages.yml` | weekly / manual | `bun update` + PR (`automation/bun-dependency-updates`) |
| `cloudflare-workers-deploy.yml` | push to `master`/`main` under `apps/**`/`packages/**` | Builds and deploys Workers apps |
| `native-wrapper-ci.yml` | push/PR touching the native wrapper | `cargo check` / clippy / test |
| `native-wrapper-release.yml` | `native-wrapper-v*` tags | Multi-platform installers + GitHub Release |

Codecov's project and patch checks are **informational** — a coverage dip never
blocks a merge on its own. Codecov being down does not fail the job
(`fail_ci_if_error: false`).

### Auto-approve requirements

`GITHUB_TOKEN` cannot approve PRs unless the repo/org setting **Allow GitHub
Actions to create and approve pull requests** is enabled. Even then it cannot
approve a PR authored by `github-actions[bot]` (self-approval). For durable
auto-approve:

1. Turn on that Actions setting, **and/or**
2. Add repository secret `AUTO_APPROVE_TOKEN` — a classic PAT from a user who
   is **not** the usual PR author, with `repo` (or fine-grained PR write)
   scope. `GIT_TOKEN` is used as a fallback if `AUTO_APPROVE_TOKEN` is unset.

When approval is still impossible, the workflow prints a notice and exits 0 so
the check does not block merges.

## Publishing

Only `investing` publishes to npm. The other workspaces are
`"private": true`. Publishing runs on push to `master`/`main` and prefers
**trusted publishing (OIDC)** — no secret at all — falling back to an
`NPM_TOKEN` secret. npm granular tokens expire after at most 90 days, so a red
publish job is usually an expired token, not a code problem; the workflow
prints the exact remedy.

## Documentation

| If it is… | It goes in… |
| --- | --- |
| A guide someone outside the team would read | `apps/ai-broker-web/content/docs` (published to docs.autoinvestment.broker) |
| How a workspace is used or built | That workspace's own `README.md` |
| How an agent should work in a workspace | That workspace's own `CLAUDE.md` |
| An implementation note, runbook, or decision record | `devdocs/` |

## Security

- Never commit secrets, API keys or broker credentials. Worker secrets go in
  with `wrangler secret put`.
- Vulnerability reporting policy is in [`SECURITY.md`](../../../SECURITY.md) —
  private disclosure, not a public issue.
- Treat anything fetched from a venue, a scraped leaderboard, or an LLM as
  untrusted input: validate before it reaches an order path.
