# prediction-market

Workspace package that powers **internally created prediction markets** in AI
Broker. Domain helpers and risk rules are adapted from
[kuest/prediction-market](https://github.com/kuest/prediction-market)
(Kuest MIT+Commons — see `LICENSE` and `NOTICE`).

This is **not** a full white-label frontend fork. The Next.js app, Supabase
stack, and infra from upstream stay out of the monorepo; we port the trading
primitives needed for operator-created markets and expose a thin UI for the
broker app.

## Public API

| Export | Contents |
| --- | --- |
| `prediction-market` | Contracts, network, constants, fees, event-creation helpers, order validation, `createInternalMarket` |
| `prediction-market/orders` | Order validation + limit expiration |
| `prediction-market/components` | `<InternalMarketsPanel />` (client) |

## Risk rules (do not loosen)

- Market buy minimum (`MIN_MARKET_BUY_AMOUNT = 1`) and limit share floor (`0.01`)
- Buy funding buffer (`+200` bps) in `calculateBuyOrderFundingRequirement`
- Operator taker fee share band **2000–4500 bps** (20–45%, default 30%)
- Authentic Kuest CTF / exchange contract addresses in `contracts.ts`

## App wiring

`apps/ai-broker-web` mounts the panel at `/internal-markets` and lists it in the
sidebar under Trade (next to Polymarket/Kalshi `/predict`).

## Commands

```bash
bunx turbo run build --filter=prediction-market
bunx turbo run test --filter=prediction-market
```

## Related open-source resources

Broader TypeScript / MetaMask prediction-market prior art (full-stack dApps,
SDKs, collections, caveats):

[`devdocs/typescript-prediction-market-resources.md`](../../devdocs/typescript-prediction-market-resources.md)

## License

Kuest Modified MIT + Commons Clause. Production deployments must keep authentic
Kuest contracts and orderbook modules.
