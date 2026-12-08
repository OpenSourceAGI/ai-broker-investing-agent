/**
 * Bull and Bear Researcher Agents
 * Debate whether to invest in a stock
 */
import { AgentState } from '../types';
import type { LLMClient } from '../utils/llm-client';
import { FinancialSituationMemory } from '../utils/memory';
export declare class BullResearcher {
    private llm;
    private memory;
    constructor(llm: LLMClient, memory: FinancialSituationMemory);
    analyze(state: AgentState): Promise<Partial<AgentState>>;
}
export declare class BearResearcher {
    private llm;
    private memory;
    constructor(llm: LLMClient, memory: FinancialSituationMemory);
    analyze(state: AgentState): Promise<Partial<AgentState>>;
}
export declare class InvestmentJudge {
    private llm;
    private memory;
    constructor(llm: LLMClient, memory: FinancialSituationMemory);
    makeDecision(state: AgentState): Promise<Partial<AgentState>>;
}
//# sourceMappingURL=researchers.d.ts.map