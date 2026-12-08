/**
 * Trader Agent
 * Makes final trading decisions based on research and analysis
 */
import { AgentState } from '../types';
import type { LLMClient } from '../utils/llm-client';
import { FinancialSituationMemory } from '../utils/memory';
export declare class Trader {
    private llm;
    private memory;
    constructor(llm: LLMClient, memory: FinancialSituationMemory);
    makeDecision(state: AgentState): Promise<Partial<AgentState>>;
}
//# sourceMappingURL=trader.d.ts.map