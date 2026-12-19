# investing → investing-* path map

| Old path | New package |
| --- | --- |
| `packages/investing/src/utils` | `investing-core` |
| `packages/investing/src/db` | `investing-db` |
| `packages/investing/src/alpaca` | `investing-alpaca` |
| `packages/investing/src/stocks` | `investing-stocks` |
| `packages/investing/src/stock-names-data` | `investing-stocks` |
| `packages/investing/src/prediction` | `investing-prediction` |
| `packages/investing/src/prediction-markets` | `investing-prediction-markets` |
| `packages/investing/src/strategy-signals` | `investing-strategy-signals` |
| `packages/investing/src/trading-agents` | `investing-trading-agents` |
| `packages/investing/src/leaders` | `investing-leaders` |
| `packages/investing/src/live-data` | `investing-live-data` |
| `packages/investing/src/correlate` | `investing-correlate` |
| `packages/investing/src/backtest` | `investing-backtest` |
| `packages/investing/src/debate-research` | `investing-debate` |
| `packages/investing/src/llm` | `investing-debate` |
| `packages/investing/src/qwksearch` | `investing-research` |
| `packages/investing/src/trending-topics` | `investing-research` |
| `packages/investing/src/algo-stategies` | `investing-algo` (`src/algo-strategies/`) |
| `packages/investing/src/tradingview` | `investing-algo` |
| `packages/investing` (barrel / subpaths) | `investing` umbrella (re-exports) |

Shared types (`TradeSignal`, `StockData`, `StructuredReport`) live in `investing-core` to keep the package graph acyclic for production code. `investing-strategy-signals/demo` depends on `investing-trading-agents` for paper demos only.
