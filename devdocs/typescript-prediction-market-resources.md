# Open-source TypeScript prediction markets (and MetaMask)

Curated starting points for building or studying **TypeScript / Web3 prediction
markets** that typically connect through an injected wallet such as MetaMask
(`window.ethereum`, wagmi/viem, SIWE). This is an engineering map for AI Broker
work on `packages/prediction-market`, `investing-prediction-markets`, and the
crypto wallet stack — not product documentation and not investment advice.

Related in-repo surfaces:

- Internally created markets: [`packages/prediction-market`](../packages/prediction-market)
  (adapted from [kuest/prediction-market](https://github.com/kuest/prediction-market))
- Venue intelligence / arbitrage: `packages/investing-prediction-markets`
- Wallet + MetaMask / SIWE: [`packages/crypto-wallet`](../packages/crypto-wallet)
  and [Crypto Wallet user docs](https://docs.autoinvestment.broker/docs/trading/crypto-wallet)
- Vendored bot prior art: [`third-party-trading-bots/`](../third-party-trading-bots)
  (read-only; do not import)

## Caveat: license, audit, and regulation

Treat every repo below as **reference material**, not a drop-in production
dependency.

| Concern | What to verify before reuse |
| --- | --- |
| **License** | Confirm SPDX terms and any Commons Clause / non-commercial / AGPL copyleft. Kuest uses Modified MIT + Commons Clause — keep authentic contracts and do not loosen fee/order risk rules when adapting. |
| **Security audit** | Public GitHub ≠ audited contracts. Prefer projects with published audit reports; assume unaudited Solidity is unsafe for mainnet funds. |
| **Oracles & resolution** | Settlement design (UMA, Chainlink, multi-sig, human admin) determines who can steal or freeze payouts. |
| **Regulation** | Prediction markets and event contracts can be restricted by jurisdiction (CFTC / gambling / securities framing). Shipping a clone that takes user stakes may require counsel — OSS code does not grant a license to operate. |
| **Wallet UX** | MetaMask connection, chain switching, allowance approvals, and SIWE are separate from market logic. Never store private keys in the app; signing stays in the wallet. |

Do not weaken AI Broker risk guards to match a looser upstream template.

## Where to start

1. **Need a Polymarket-like operator stack in this monorepo?** Start with our
   adapted package and upstream
   [kuest/prediction-market](https://github.com/kuest/prediction-market), then
   read this list for wallet UX and oracle patterns.
2. **Need multi-venue TypeScript clients (Polymarket, Kalshi, …)?** Start with
   [gtg7784/dr-manhattan-ts](https://github.com/gtg7784/dr-manhattan-ts) and
   compare with our existing venue clients under `investing-prediction-markets`.
3. **Need a full React + Hardhat + wagmi reference app?** Start with
   [Sealva-Devs/Prediction-Market-Web3](https://github.com/Sealva-Devs/Prediction-Market-Web3)
   or Circle’s
   [arc-prediction-markets](https://github.com/circlefin/arc-prediction-markets)
   (UMA on Arc).
4. **Need historical protocol depth?** Skim
   [AugurProject/augur](https://github.com/AugurProject/augur) for market /
   dispute design; expect a large, older monorepo.
5. **Browsing more projects?** Use the
   [openpredictionmarkets](https://github.com/openpredictionmarkets) org and the
   GitHub [`prediction-market` topic](https://github.com/topics/prediction-market).

## Full-stack dApps

| Repository | Notes |
| --- | --- |
| [Sealva-Devs/Prediction-Market-Web3](https://github.com/Sealva-Devs/Prediction-Market-Web3) | TypeScript React + Hardhat + wagmi/viem prediction market: P2P wagering, multi-sig escrow, Solidity contracts. Strong MetaMask / injected-wallet frontend reference. License not clearly SPDX-tagged on GitHub — verify before shipping. |
| [circlefin/arc-prediction-markets](https://github.com/circlefin/arc-prediction-markets) | Circle sample app: decentralized prediction markets on Arc with **UMA** resolution. Apache-2.0. Useful for oracle-settled market UX and stablecoin-oriented deployment patterns. |
| [YashJain14/prediction-markets](https://github.com/YashJain14/prediction-markets) | TypeScript full-stack demo (Vercel-hosted). Apache-2.0. Smaller learning surface than Kuest/Augur. |
| [kuest/prediction-market](https://github.com/kuest/prediction-market) | “Launch your own Polymarket-like market” TypeScript stack. **Already adapted** into `packages/prediction-market` (primitives + panel only — not the full Next.js/Supabase fork). Modified MIT + Commons Clause. |
| [YuxiangJiangCT/oracle-settler](https://github.com/YuxiangJiangCT/oracle-settler) | TypeScript + Solidity prediction market with dual-source price verification, AI arbitration, and Chainlink CRE. MIT. Good reference for oracle / settlement plumbing. |

## SDKs and agent tooling

| Repository | Notes |
| --- | --- |
| [AugurProject/augur](https://github.com/AugurProject/augur) | Augur v2 protocol and client (TypeScript). Foundational prediction-market protocol design; large historical codebase. MIT. |
| [gtg7784/dr-manhattan-ts](https://github.com/gtg7784/dr-manhattan-ts) | CCXT-style unified TypeScript API across Polymarket, Limitless, Opinion, Kalshi, Predict.fun. MIT. Natural comparison point for cross-venue clients and arbitrage research. |
| [PredictDotFun/sdk](https://github.com/PredictDotFun/sdk) | Official TypeScript SDK for the Predict.fun protocol. MIT. |
| [gnosis/prediction-market-agent](https://github.com/gnosis/prediction-market-agent) | Agent-oriented prediction-market tooling from Gnosis (Python/notebooks-heavy; useful agent patterns even when not TypeScript-first). LGPL-3.0 — check copyleft obligations before linking. |

## Collections and discovery

| Resource | Notes |
| --- | --- |
| [github.com/openpredictionmarkets](https://github.com/openpredictionmarkets) | Organization aggregating open prediction-market projects. |
| [GitHub topic: `prediction-market`](https://github.com/topics/prediction-market) | Live discovery feed; filter by TypeScript / Solidity as needed. |
| [jamesbachini/Prediction-Markets](https://github.com/jamesbachini/Prediction-Markets) | Compact Solidity prediction-market factory examples — useful for contract shape, not a full TS app. |

## MetaMask and wallet wiring (in this repo)

Prediction-market UIs almost always need:

1. Detect injected provider (`window.ethereum`) or wallet connector (wagmi).
2. Request accounts / switch chain.
3. Optional **SIWE** login for session binding (see crypto-wallet).
4. ERC-20 allowances and order signing for on-chain or hybrid CLOB flows.

In AI Broker:

- User guide: [Crypto Wallet](https://docs.autoinvestment.broker/docs/trading/crypto-wallet)
- Package docs: `packages/crypto-wallet/docs/` (`WALLET_INTEGRATION.md`, `metamask-api.md`)

## How this maps to AI Broker

| Goal | Prefer |
| --- | --- |
| Operator-created internal markets | `packages/prediction-market` (+ Kuest upstream for full-app context) |
| Polymarket / Kalshi research & bots | `packages/investing-prediction-markets` + vendored bots under `third-party-trading-bots/` |
| Wallet connect / SIWE / ETH tools | `packages/crypto-wallet` |
| New venue SDK evaluation | Compare against `dr-manhattan-ts` / Predict.fun SDK; port behind adapters — do not import vendored trees into Workers |

When integrating third-party code, follow the same discipline as
[third-party trading bots](./third-party-trading-bots-overview.md): adapt
behind boundaries, retain notices, keep paper and live paths distinguishable,
and never loosen risk thresholds to make a demo pass.
