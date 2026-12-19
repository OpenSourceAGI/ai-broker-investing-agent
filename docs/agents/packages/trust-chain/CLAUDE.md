# CLAUDE.md — `trust-chain`

Private workspace for the TRUSTCHAIN pooled-vault MVP. Solidity lives in
`packages/trust-chain/contracts/`; TypeScript helpers in `src/`. Compile with
Hardhat before tests. Do not deploy to mainnet from this package.

> **This code reasons about money.** Never loosen a RiskGuard cap, lower
> `MIN_BOND`, widen slippage, or delay the drawdown breaker to make a test pass.

## What this package is

- `TRUSTToken` — OZ v5 votes/permit/pause. Launch 60% / emission cap 40%.
- `ManagerRegistry` — TRUST bond, active/paused/slashed, slash to treasury.
- `TrustAllocator` — manager bps `<= 10_000`, remainder to cash, stored sum `== 10_000`.
- `TrustVault` — ERC-4626-style shares with isolated manager sleeves and marked NAV.
- `RiskGuard` + `OrderRouter` — allowlist, max position, slippage, 1x leverage,
  drawdown breaker. Router is a guarded spot stub, not a live DEX adapter.

## What this package is not

- Not a claim that the protocol is legally compliant. **Legal review is required.**
  Pooled funds directed by third-party managers may be securities, a collective
  investment scheme, or investment-adviser activity depending on jurisdiction.
- Not a governance frontend, subgraph, or mainnet deployment script.
- Not FeeModule, Chainlink/TWAP, epoch cooldown, or a withdrawal queue — those
  are later roadmap items.

## Risk limits (pinned)

| Guard | Value | Boundary the tests pin |
| --- | --- | --- |
| Max position | 2_000 bps | 2_000 allowed, 2_001 reverts |
| Max slippage | 50 bps | 50 allowed, 51 reverts |
| Drawdown | 2_000 bps | 1_999 open, 2_000 trips and pauses the manager |
| Leverage | 10_000 bps | 10_001 reverts (spot only) |
| Manager bond | 1_000 TRUST | `MIN_BOND - 1` reverts |

## Commands

```bash
bunx turbo run build --filter=trust-chain
bunx turbo run test --filter=trust-chain
bunx turbo run type-check --filter=trust-chain
```

Hardhat writes `artifacts/` and `cache/` (gitignored). `viaIR` is on because
`TrustVault` otherwise hits stack-too-deep.

## Related

Package README: [`packages/trust-chain/README.md`](../../../../packages/trust-chain/README.md)
