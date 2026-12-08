export class ScriptedLLMClient {
    rules;
    calls = [];
    constructor(rules) {
        this.rules = rules;
    }
    async invoke(input) {
        const prompt = typeof input === 'string' ? input : JSON.stringify(input, null, 2);
        const rule = this.rules.find(r => typeof r.match === 'string' ? prompt.includes(r.match) : r.match.test(prompt));
        if (!rule)
            throw new Error('No scripted rule matched prompt');
        this.calls.push({ rule: rule.name, prompt });
        return { content: typeof rule.response === 'string' ? rule.response : rule.response(prompt) };
    }
}
//# sourceMappingURL=scripted-llm.js.map