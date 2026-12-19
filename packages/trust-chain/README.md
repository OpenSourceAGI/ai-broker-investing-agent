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
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/trust-chain"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" />
</p>
<!-- template-git-repo:badges:end -->

# trust-chain

Workspace package for the **TRUSTCHAIN** pooled-vault MVP: Solidity contracts, a Hardhat compile, and Vitest coverage of allocation, share accounting, sleeve isolation, and risk limits.

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

**Legal review is required** before any public testnet with real funds or any mainnet deployment. A pooled vault whose trades are directed by third-party managers may be treated as a security, a collective investment scheme, or investment-adviser activity depending on jurisdiction. This package does **not** claim the protocol is compliant, audited, or ready to deploy. Nothing here is deployed to mainnet.

## What the MVP includes

| Contract | Role |
| --- | --- |
| `TRUSTToken.sol` | OpenZeppelin v5 ERC-20 with permit, votes, pause. Launch mint is **60%** (30% ecosystem / 20% treasury / 10% team); **40%** is the emission cap. Pool-address updaters do not move tokens. Owner should be a Safe behind a timelock before mainnet. |
| `ManagerRegistry.sol` | TRUST bond (`MIN_BOND = 1_000e18`), status active / paused / slashed, slash sends the bond to treasury. |
| `TrustAllocator.sol` | Per-user manager weights in basis points. Manager bps must be `<= 10_000`; remainder is cash. After a write, manager bps + cash = `10_000`. |
| `TrustVault.sol` | ERC-4626-style share mint/burn. NAV is marked per sleeve so a manager's loss stays with depositors who allocated to that manager. |
| `RiskGuard.sol` | Allowlist, max position, slippage cap, 1x leverage (spot only), drawdown breaker. |
| `OrderRouter.sol` | Guarded stub: allowlisted spot intents scaled by sleeve percent. No live Uniswap / 1inch / Curve adapter. |

## Risk limits (do not loosen)

Pinned in `RiskGuard.sol` and `src/risk-limits.ts`. A wrong sign or off-by-one must fail the suite.

| Limit | Value | Comparison |
| --- | --- | --- |
| Max position | 2_000 bps (20% of sleeve NAV) | allowed when `<= 2_000`; `2_001` reverts |
| Max slippage | 50 bps | allowed when `<= 50`; `51` reverts |
| Drawdown breaker | 2_000 bps | trips when `>= 2_000`; `1_999` does not |
| Max leverage | 10_000 bps (1x spot) | `10_001` reverts |
| Manager bond | 1_000 TRUST | `MIN_BOND - 1` reverts |

## Public API

| Export | Contents |
| --- | --- |
| `trust-chain` | Allocation helper (`normalizeAllocations`), pinned risk-limit constants, TRUST supply split constants |

Solidity sources live in `contracts/`. Compile with Hardhat; tests deploy to Hardhat's in-process network.

## Installation

This is a **private workspace package**. Use it from the monorepo (or a git dependency), not as a public npm install:

```bash
# from the monorepo root
bun install
bunx turbo run build --filter=trust-chain
```

```ts
import { normalizeAllocations, MAX_POSITION_BPS } from "trust-chain"
```

## Scripts

```bash
bunx turbo run build --filter=trust-chain
bunx turbo run test --filter=trust-chain
bunx turbo run type-check --filter=trust-chain
```

## Left for later

Fee module (high-water performance fee, vesting, clawback), Chainlink/TWAP oracle adapter, live DEX routers, epoch reallocation cooldown, withdrawal queue, upgradeable proxies + timelock, subgraph, and any governance or allocation frontend. Independent audits and formal verification of vault accounting are also outstanding.

## Related

- [Agent note](../../docs/agents/packages/trust-chain/CLAUDE.md)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
