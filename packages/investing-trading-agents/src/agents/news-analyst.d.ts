/**
 * News Analyst Agent
 * Searches for and analyzes recent news about the target company
 */
import { AgentState } from '../types';
import type { LLMClient } from '../utils/llm-client';
export declare class NewsAnalyst {
    private llm;
    constructor(llm: LLMClient);
    analyze(state: AgentState): Promise<Partial<AgentState>>;
}
//# sourceMappingURL=news-analyst.d.ts.map