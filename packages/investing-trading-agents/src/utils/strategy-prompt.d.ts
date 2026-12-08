import type { AgentState } from '../types';
export type PromptRole = 'a Bull Analyst' | 'a Bear Analyst' | 'an Investment Judge' | 'a trading agent' | 'a Risk-Seeking Analyst' | 'a Risk-Conservative Analyst' | 'a Neutral Risk Analyst' | 'a Risk Judge' | 'the **Fund Manager**';
/** No additions for legacy callers; event variants avoid stock-specific instructions. */
export declare function strategyPrompt(legacy: string, state: AgentState, role: PromptRole): string;
export declare const EVENT_STANCE_TEXT: Readonly<Record<PromptRole, string>>;
//# sourceMappingURL=strategy-prompt.d.ts.map