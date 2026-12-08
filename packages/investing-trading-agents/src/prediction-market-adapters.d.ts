import type { AgentState, StructuredReport, TradeSignal } from './types';
import type { AccountSnapshot, NormalizedSignal } from 'investing-strategy-signals';
import { kalshiMomentumSource } from 'investing-strategy-signals';
import type { PaperPortfolioState, PredictionMarketTradeIntent } from 'investing-prediction-markets';
export declare function predictionMarketResearch(intent: PredictionMarketTradeIntent, portfolio: PaperPortfolioState): StructuredReport;
/** Use the existing strategy-signal graph and typed approval; never create a replacement order. */
export declare function reviewPredictionMarketIntent(graph: {
    propagate(market: string, date: string, run: {
        instrument: NormalizedSignal["instrument"];
        strategySignals: NormalizedSignal[];
        account: AccountSnapshot;
        evaluationTime: string;
        sources: Record<string, typeof kalshiMomentumSource>;
    }): Promise<{
        state: AgentState;
        signal: TradeSignal;
    }>;
}, intent: PredictionMarketTradeIntent, portfolio: PaperPortfolioState, options?: {
    fundManagerReview?: boolean;
}): Promise<TradeSignal>;
//# sourceMappingURL=prediction-market-adapters.d.ts.map