/**
 * Market Analyst Agent
 * Analyzes technical market trends using indicators and price action
 */
import { AgentState } from '../types';
import type { LLMClient } from '../utils/llm-client';
export declare class MarketAnalyst {
    private llm;
    constructor(llm: LLMClient);
    analyze(state: AgentState): Promise<Partial<AgentState>>;
}
//# sourceMappingURL=market-analyst.d.ts.map