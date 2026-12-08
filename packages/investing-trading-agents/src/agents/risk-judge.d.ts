import type { AgentState } from '../types';
import type { LLMClient } from '../utils/llm-client';
import type { JudgeDecision } from 'investing-strategy-signals';
export declare function parseJudgeDecision(text: string): {
    decision: JudgeDecision;
    reason?: string;
};
export declare class RiskJudge {
    private llm;
    constructor(llm: LLMClient);
    makeDecision(state: AgentState): Promise<Partial<AgentState>>;
}
//# sourceMappingURL=risk-judge.d.ts.map