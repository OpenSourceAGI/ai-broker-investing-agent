import type { Message } from '../types';
import type { LLMClient, LLMResponse } from './llm-client';
export interface ScriptedRule {
    name: string;
    match: string | RegExp;
    response: string | ((prompt: string) => string);
}
export declare class ScriptedLLMClient implements LLMClient {
    private rules;
    readonly calls: Array<{
        rule: string;
        prompt: string;
    }>;
    constructor(rules: ScriptedRule[]);
    invoke(input: string | Message[]): Promise<LLMResponse>;
}
//# sourceMappingURL=scripted-llm.d.ts.map