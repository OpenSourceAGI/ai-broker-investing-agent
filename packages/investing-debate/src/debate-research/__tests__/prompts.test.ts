import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PromptRegistry,
  parseMarkdownPrompt,
  serializeMarkdownPrompt,
} from '../prompts.js';

const promptsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../prompts');

const EXPECTED_PROMPTS = {
  bear_researcher: {
    version: '2.4',
    requiresTools: false,
    sha256: '753a0d087f6e31b4fb57190a7ab1cc27512a11744dd749f140901caac821794d',
    riskPhrase: 'P/E >25',
  },
  bull_researcher: {
    version: '2.3',
    requiresTools: false,
    sha256: '39f25fad4d9130b7252249d892d94f01b4d8ccef9e49a27b30ce874d2db90e98',
    riskPhrase: 'P/E >25 is never acceptable (hard thesis violation)',
  },
  consultant: {
    version: '1.0',
    requiresTools: false,
    sha256: '38cb5a9629d2248454b2f38f9ed70f2026585cbaec9c7af4f584e9881d09dc03',
    riskPhrase: 'FACT-CHECK SOURCE DATA',
  },
  fundamentals_analyst: {
    version: '6.3',
    requiresTools: true,
    sha256: '248febef5eed97a4699d8d299ea801dc27663245a3e9e0640b89cc723b2ccf27',
    riskPhrase: 'YOU MUST CALCULATE ACTUAL SCORES BASED ON REAL DATA',
  },
  market_analyst: {
    version: '4.7',
    requiresTools: true,
    sha256: 'fc71705a9508bc05bd6e6ae6dca03e26c08f211ba668f42e4284eb753bc450cb',
    riskPhrase: '<$100k daily**: HARD FAIL (mandatory SELL)',
  },
  neutral_analyst: {
    version: '5.0',
    requiresTools: false,
    sha256: 'a42c5937dd1587fb83397dab965d7b6d52eb7c1f31feee66cf15774fb1d1f3c3',
    riskPhrase: 'THIS POSITION ONLY',
  },
  news_analyst: {
    version: '4.6',
    requiresTools: true,
    sha256: '47f3c66dc364618a70f6362aedcf79336cc926381370b0cb1a45c3dcdfd07724',
    riskPhrase: '>35%: FAIL (hard fail - triggers mandatory SELL)',
  },
  portfolio_manager: {
    version: '7.0',
    requiresTools: false,
    sha256: '192fefa6db2c9a59c0f8f274d4481c849d194c4d8b1e513d7f22685f6b016c34',
    riskPhrase: 'FINAL AUTHORITY on all trading decisions',
  },
  research_manager: {
    version: '4.5',
    requiresTools: false,
    sha256: '180048bbbe69bf525facac9c34c3adcaa3f8c641cac2fcdc5d103b4e26ebe8f9',
    riskPhrase: 'STRICT thesis enforcement',
  },
  risky_analyst: {
    version: '5.0',
    requiresTools: false,
    sha256: '1830136788c099d7bfe4821411f4da61f32b1c4a61b44005152e716402f55697',
    riskPhrase: 'THIS POSITION ONLY',
  },
  safe_analyst: {
    version: '5.0',
    requiresTools: false,
    sha256: '3f85d56dc75842c50828873cfc0f5331730a9b7d61ebe6f6881d93514cbf4f09',
    riskPhrase: 'SMALLER position sizes when risks are elevated',
  },
  sentiment_analyst: {
    version: '5.1',
    requiresTools: true,
    sha256: 'cbff7ac494e5aa7280c1107a7cac8ddca086a6e2561f9f4f8a205d590cb2cc14',
    riskPhrase: 'DISCOVERED',
  },
  trader: {
    version: '3.0',
    requiresTools: false,
    sha256: 'ee42f8523d912f2c38cc2b80b440b9f6c37ca45e787064360cf996793456e80f',
    riskPhrase: 'proposing specific execut',
  },
} as const;

function sha256(text: string) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

describe('debate markdown prompts', () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'debug').mockImplementation(() => {});

  afterEach(() => {
    delete process.env.PROMPT_BULL_RESEARCHER;
  });

  it('loads every debate agent from markdown files next to the registry', () => {
    const registry = new PromptRegistry(promptsDir);
    expect(registry.listKeys().sort()).toEqual(Object.keys(EXPECTED_PROMPTS).sort());
    expect(fs.readdirSync(promptsDir).filter((file) => file.endsWith('.json'))).toEqual([]);
    expect(fs.readdirSync(promptsDir).filter((file) => file.endsWith('.md')).sort()).toEqual(
      Object.keys(EXPECTED_PROMPTS).map((key) => `${key}.md`).sort(),
    );
  });

  it.each(Object.entries(EXPECTED_PROMPTS))(
    'keeps %s system message and risk language identical to the JSON source',
    (agentKey, expected) => {
      const registry = new PromptRegistry(promptsDir);
      const prompt = registry.get(agentKey);
      expect(prompt).toBeDefined();
      expect(prompt.version).toBe(expected.version);
      expect(prompt.requiresTools).toBe(expected.requiresTools);
      expect(sha256(prompt.systemMessage)).toBe(expected.sha256);
      expect(prompt.systemMessage).toContain(expected.riskPhrase);
    },
  );

  it('parses nested metadata, including list values', () => {
    const raw = fs.readFileSync(path.join(promptsDir, 'news_analyst.md'), 'utf8');
    const { data, systemMessage } = parseMarkdownPrompt(raw, 'news_analyst.md');
    expect(data.agent_key).toBe('news_analyst');
    expect(data.version).toBe('4.6');
    expect(data.requires_tools).toBe(true);
    expect(data.metadata.critical_outputs).toEqual(['us_revenue', 'catalysts', 'local_insights']);
    expect(systemMessage.startsWith('You are a NEWS & CATALYST ANALYST')).toBe(true);
    expect(systemMessage.endsWith('\n')).toBe(true);
  });

  it('round-trips a loaded prompt through markdown export', () => {
    const registry = new PromptRegistry(promptsDir);
    const prompt = registry.get('bull_researcher');
    const serialized = serializeMarkdownPrompt(prompt);
    const parsed = parseMarkdownPrompt(serialized, 'bull_researcher.md');
    expect(parsed.data.agent_key).toBe('bull_researcher');
    expect(parsed.systemMessage).toBe(prompt.systemMessage);
    expect(parsed.data.metadata.changes).toContain('P/E thresholds');
  });

  it('lets an environment override replace the markdown system message', () => {
    process.env.PROMPT_BULL_RESEARCHER = 'override text';
    const registry = new PromptRegistry(promptsDir);
    const prompt = registry.get('bull_researcher');
    expect(prompt.systemMessage).toBe('override text');
    expect(prompt.version).toBe('2.3-env');
  });

  it('loads a leftover JSON prompt only when markdown does not already define that agent', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'debate-prompts-'));
    fs.writeFileSync(
      path.join(tmp, 'custom_agent.json'),
      JSON.stringify({
        agent_key: 'custom_agent',
        agent_name: 'Custom Agent',
        version: '1.0',
        category: 'research',
        requires_tools: false,
        system_message: 'JSON fallback body',
        metadata: { last_updated: '2026-01-01' },
      }),
    );
    fs.writeFileSync(
      path.join(tmp, 'bull_researcher.md'),
      fs.readFileSync(path.join(promptsDir, 'bull_researcher.md')),
    );
    fs.writeFileSync(
      path.join(tmp, 'bull_researcher.json'),
      JSON.stringify({
        agent_key: 'bull_researcher',
        agent_name: 'Bull Analyst',
        version: '0.0',
        system_message: 'should not win',
      }),
    );

    const registry = new PromptRegistry(tmp);
    expect(registry.get('custom_agent').systemMessage).toBe('JSON fallback body');
    expect(registry.get('bull_researcher').systemMessage).not.toBe('should not win');
    expect(registry.get('bull_researcher').version).toBe('2.3');
  });
});
