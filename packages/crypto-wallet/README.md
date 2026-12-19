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
    <a href="https://stackblitz.com/github/OpenSourceAGI/ai-broker-investing-agent/tree/master/packages/crypto-wallet"><img height="20px" src="https://developer.stackblitz.com/img/open_in_stackblitz.svg" alt="Open in StackBlitz" /></a>
    <img src="https://img.shields.io/badge/Bun-14151A?logo=bun&logoColor=white" alt="Bun" /> <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /> <img src="https://img.shields.io/badge/React-20232A?logo=react&logoColor=white" alt="React" /> <img src="https://img.shields.io/badge/Vitest-6E9F18?logo=vitest&logoColor=white" alt="Vitest" />
</p>
<!-- template-git-repo:badges:end -->

# crypto-wallet

Crypto wallet package for AI Broker: **wallet UI**, wallet-aware **Ethereum LangChain tools**, send helpers, Privy embedded wallet, and an Ethereum **MCP client**. Ported from [vtempest/crypto-wallet-ai](https://github.com/vtempest/crypto-wallet-ai).

This package lives in the [AI Broker Investing Agent](https://github.com/OpenSourceAGI/ai-broker-investing-agent) Bun + Turborepo monorepo. Prefer `bun` over npm/yarn. Consumers use the built `dist/` — rebuild after local edits (`bunx turbo run build --filter=<package>`).

In the app it powers `/wallet`:

- **In-app wallet** (Privy embedded): email/social login, address/balance, send, export key — needs `PRIVY_APP_ID` via `GET /api/wallet/config`
- **Your own wallet**: MetaMask / injected wallet via Sign-In with Ethereum (better-auth `siwe`, `wallet_addresses` table)

## Entry points

| Import | What | Runs on |
| --- | --- | --- |
| `crypto-wallet` | Server tools + MCP client + send helpers | Server (viem, LangChain) |
| `crypto-wallet/wallet` | `summarizeWallets`, `chainName`, `shortenAddress`, explorer helpers | Anywhere |
| `crypto-wallet/send` | `validateSend`, `parseChainId` | Anywhere (viem utils) |
| `crypto-wallet/components` | `<WalletInfo />` | Client (`'use client'`) |
| `crypto-wallet/privy` | `<PrivyWalletProvider>`, `<EmbeddedWallet />` | Client (lazy-load; pulls `@privy-io/react-auth`) |

## Installation

This is a **private workspace package**. Use it from the monorepo (or a git dependency), not as a public npm install:

```bash
# from the monorepo root
bun install
bunx turbo run build --filter=crypto-wallet
```

```ts
import { /* … */ } from "crypto-wallet"
```

## Usage

```tsx
import { WalletInfo } from "crypto-wallet/components"

<WalletInfo variant="card" fallback={<ConnectWallet />} />
```

```ts
import { getWalletAwareTools } from "crypto-wallet"

const tools = getWalletAwareTools({ address, chainId })
```

`ai-broker-web` may consume TypeScript source via Vite aliases during development; `bun run build` still emits `dist/` for other consumers.

## Peer dependencies

`react`, `zod`, `@langchain/core`, `lucide-react` (plus runtime deps `viem`, `@privy-io/react-auth`).

## Layout notes

| Path | Role |
| --- | --- |
| `src/components/` | Wallet UI |
| `src/privy/`, `src/send.ts` | Privy embedded wallet + send validation |
| `src/server-tools.ts`, `src/langchain-tools.ts` | LangChain DynamicStructuredTools |
| `src/mcp-client.ts` | Ethereum MCP HTTP client |
| `server/ethereum-mcp-server/` | Reference Ethereum MCP server (not the generated `packages/mcp-server`) — not built or deployed with the package |
| `docs/`, `examples/` | Upstream docs/examples (paths may still mention crypto-wallet-ai layout) |

## Scripts

```bash
bunx turbo run build --filter=crypto-wallet
bunx turbo run test --filter=crypto-wallet
bunx turbo run type-check --filter=crypto-wallet
```

## Related

- [Agent note](../../docs/agents/packages/crypto-wallet/CLAUDE.md)
- [Upstream crypto-wallet-ai](https://github.com/vtempest/crypto-wallet-ai)

## License

[PROSPER](https://rights.institute/prosper) — see the repository [`LICENSE.md`](https://github.com/OpenSourceAGI/ai-broker-investing-agent/blob/master/LICENSE.md).
