# CLAUDE.md — `internal-markets`

Internally created prediction markets for AI Broker. Domain helpers and fee/order
risk rules are adapted from
[kuest/prediction-market](https://github.com/kuest/prediction-market)
(Kuest MIT+Commons — keep `LICENSE` / `NOTICE` intact).

## What this package is

- Framework-free trading primitives: authentic Kuest contracts, fee math, event
  creation helpers, order validation.
- `createInternalMarket` / `InternalMarketCatalog` for operator-created binary
  drafts.
- `<InternalMarketsPanel />` under `internal-markets/components`.

## What this package is not

- Not a full white-label Next.js fork of Kuest.
- Not the Polymarket/Kalshi browse UI — that stays at `/predict` via
  `packages/investing`.
- Not a place to invent alternate CTF/exchange addresses or loosen min-order /
  fee-share guards (Commons Clause + trading risk rules).

## App surface

| Path | Role |
| --- | --- |
| `/internal-markets` | Draft/list internal markets (`InternalMarketsPanel`) |
| Sidebar / dock "Internal Markets" | Nav entry under Trade |

## Commands

```bash
bunx turbo run build --filter=internal-markets
bunx turbo run test --filter=internal-markets
```

Packages are consumed from built `dist/` (or via the app's source aliases in
`vite.config.ts` / `tsconfig.json`). Rebuild after package edits.

## Related

Open-source TypeScript prediction-market / MetaMask resources (where to start,
SDKs, license/audit caveats):

[`devdocs/typescript-prediction-market-resources.md`](../../../devdocs/typescript-prediction-market-resources.md)
