/**
 * Trading Agents Graph
 * Main orchestrator for the multi-agent trading system
 */
import type { AgentState, TradingConfig, TradeSignal, AnalystType } from '../types';
import type { LLMClient } from '../utils/llm-client';
import type { AccountSnapshot, Instrument, NormalizedSignal, RiskLimits, RiskPosture, StrategySource, VenueMarket } from 'investing-strategy-signals';
export interface GraphOptions {
    llm?: {
        deep: LLMClient;
        quick: LLMClient;
    };
    riskReview?: boolean;
    riskLimits?: RiskLimits;
    riskPosture?: RiskPosture;
}
export interface GraphRun {
    instrument?: Instrument;
    strategySignals?: NormalizedSignal[];
    account?: AccountSnapshot;
    evaluationTime?: string;
    event?: VenueMarket;
    sources?: Record<string, StrategySource<any>>;
}
export declare class TradingAgentsGraph {
    private options;
    private config;
    private deepThinkingLLM;
    private quickThinkingLLM;
    private selectedAnalysts;
    private debug;
    private bullMemory;
    private bearMemory;
    private traderMemory;
    private investJudgeMemory;
    private riskManagerMemory;
    private marketAnalyst;
    private bullResearcher;
    private bearResearcher;
    private investmentJudge;
    private trader;
    private newsAnalyst;
    private currentState;
    private ticker;
    private logStatesDict;
    constructor(selectedAnalysts?: AnalystType[], debug?: boolean, config?: TradingConfig, options?: GraphOptions);
    /**
     * Run the trading agents graph for a company on a specific date
     */
    propagate(companyName: string, tradeDate: string, run?: GraphRun): Promise<{
        state: AgentState;
        signal: TradeSignal;
    }>;
    /**
     * Create initial state for the graph
     */
    private createInitialState;
    /**
     * Opt-in risk stage: one selected proposal, risk debate, typed judge,
     * deterministic gate, typed Fund Manager, then the minimum of all caps.
     * Any denial, malformed decision or error leaves the trade at HOLD.
     */
    private runRiskReview;
    /**
     * Extract trading decision from text
     */
    private extractDecision;
    /**
     * Process a trading signal
     */
    private processSignal;
    /**
     * Log the final state
     */
    private logState;
    /**
     * Reflect on decisions and update memory
     */
    reflectAndRemember(returnsLosses: number): Promise<void>;
    /**
     * Get all logged states
     */
    getLogStates(): Record<string, any>;
    /**
     * Get the current state
     */
    getCurrentState(): AgentState | null;
}
//# sourceMappingURL=trading-graph.d.ts.map