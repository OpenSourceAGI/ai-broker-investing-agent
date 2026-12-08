/**
 * Fund Manager Agent
 * Final approval authority for all trading decisions
 */
import { AgentState } from '../types';
import type { LLMClient } from '../utils/llm-client';
import type { FundManagerApproval } from 'investing-strategy-signals';
export declare function parseFundManagerApproval(text: string, proposalId: string): FundManagerApproval;
export declare class FundManager {
    private llm;
    constructor(llm: LLMClient);
    /**
     * Review all analysis and make final approval decision
     */
    makeDecision(state: AgentState): Promise<Partial<AgentState>>;
}
//# sourceMappingURL=fund-manager.d.ts.map