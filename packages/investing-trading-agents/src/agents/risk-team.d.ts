/**
 * Risk Management Team
 * Three perspectives: Risky (aggressive), Neutral (balanced), Safe (conservative)
 */
import { AgentState } from '../types';
import type { LLMClient } from '../utils/llm-client';
import { FinancialSituationMemory } from '../utils/memory';
export declare class RiskyAnalyst {
    private llm;
    private memory;
    constructor(llm: LLMClient, memory: FinancialSituationMemory);
    analyze(state: AgentState): Promise<Partial<AgentState>>;
}
export declare class SafeAnalyst {
    private llm;
    private memory;
    constructor(llm: LLMClient, memory: FinancialSituationMemory);
    analyze(state: AgentState): Promise<Partial<AgentState>>;
}
export declare class NeutralAnalyst {
    private llm;
    private memory;
    constructor(llm: LLMClient, memory: FinancialSituationMemory);
    analyze(state: AgentState): Promise<Partial<AgentState>>;
}
//# sourceMappingURL=risk-team.d.ts.map