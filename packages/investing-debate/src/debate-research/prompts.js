/**
 * Multi-Agent Trading System - Agent Prompts Registry
 * JavaScript port of Python prompts.py
 *
 * Prompt files are markdown with YAML frontmatter. The markdown body is the
 * agent system message; frontmatter carries the same metadata the JSON files
 * used (`agent_key`, `version`, `requires_tools`, nested `metadata`, …).
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_PROMPTS_DIR = path.join(__dirname, 'prompts');

/**
 * AgentPrompt class - structured prompt with metadata
 */
export class AgentPrompt {
  constructor({
    agentKey,
    agentName,
    version,
    systemMessage,
    category = 'general',
    requiresTools = false,
    metadata = {},
  }) {
    this.agentKey = agentKey;
    this.agentName = agentName;
    this.version = version;
    this.systemMessage = systemMessage;
    this.category = category;
    this.requiresTools = requiresTools;
    this.metadata = metadata || {};
  }
}

/**
 * Split a markdown prompt into YAML frontmatter text and the body.
 * The body is the system message and is returned unchanged aside from one
 * optional blank line after the closing frontmatter fence.
 */
export function splitMarkdownPrompt(raw, filename = 'prompt.md') {
  const text = String(raw).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (!text.startsWith('---\n')) {
    throw new Error(`Markdown prompt missing frontmatter: ${filename}`);
  }

  const close = text.indexOf('\n---\n', 4);
  if (close === -1) {
    throw new Error(`Markdown prompt missing closing frontmatter fence: ${filename}`);
  }

  const yamlText = text.slice(4, close);
  let body = text.slice(close + '\n---\n'.length);
  if (body.startsWith('\n')) {
    body = body.slice(1);
  }
  return { yamlText, body };
}

function parseYamlScalar(raw) {
  const value = raw.trim();
  if (value === '') return '';
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value === 'null') return null;
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    if (value.startsWith('"')) {
      return JSON.parse(value);
    }
    return value.slice(1, -1).replace(/''/g, "'");
  }
  if (/^-?\d+(\.\d+)?$/.test(value)) {
    return value.includes('.') ? Number(value) : Number(value);
  }
  return value;
}

/**
 * Parse a markdown prompt file into the registry record shape.
 */
export function parseMarkdownPrompt(raw, filename = 'prompt.md') {
  const { yamlText, body } = splitMarkdownPrompt(raw, filename);
  const data = parsePromptFrontmatter(yamlText);
  return { data, systemMessage: body };
}

/**
 * Parse the constrained YAML subset used by debate prompt frontmatter:
 * scalars, nested maps, and lists of scalars.
 */
export function parsePromptFrontmatter(yamlText) {
  const lines = String(yamlText).replace(/\r\n/g, '\n').split('\n');
  const root = {};
  const stack = [{ indent: -1, container: root, kind: 'map' }];
  const current = () => stack[stack.length - 1];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    if (!rawLine.trim() || rawLine.trim().startsWith('#')) continue;

    const indent = rawLine.match(/^ */)[0].length;
    const line = rawLine.trim();

    while (stack.length > 1 && indent <= current().indent) {
      stack.pop();
    }

    if (line.startsWith('- ')) {
      let parent = current();
      if (parent.kind === 'map' && parent.key) {
        const list = [];
        parent.owner[parent.key] = list;
        parent.container = list;
        parent.kind = 'list';
      }
      parent = current();
      if (parent.kind !== 'list') {
        throw new Error(`YAML list item without a list parent: ${line}`);
      }
      parent.container.push(parseYamlScalar(line.slice(2)));
      continue;
    }

    const sep = line.indexOf(':');
    if (sep === -1) {
      throw new Error(`YAML line missing ':': ${line}`);
    }

    const key = line.slice(0, sep).trim();
    const rest = line.slice(sep + 1).trim();
    const parent = current();
    if (parent.kind !== 'map') {
      throw new Error(`YAML key inside a list: ${line}`);
    }

    if (rest === '') {
      const child = {};
      parent.container[key] = child;
      stack.push({ indent, container: child, kind: 'map', key, owner: parent.container });
      continue;
    }

    parent.container[key] = parseYamlScalar(rest);
  }

  return root;
}

function yamlScalar(value) {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') return String(value);
  return JSON.stringify(String(value));
}

function dumpPromptFrontmatter(data, indent = 0) {
  const pad = '  '.repeat(indent);
  const lines = [];
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value)) {
      lines.push(`${pad}${key}:`);
      for (const item of value) {
        lines.push(`${pad}  - ${yamlScalar(item)}`);
      }
    } else if (value && typeof value === 'object') {
      lines.push(`${pad}${key}:`);
      lines.push(...dumpPromptFrontmatter(value, indent + 1));
    } else {
      lines.push(`${pad}${key}: ${yamlScalar(value)}`);
    }
  }
  return lines;
}

export function serializeMarkdownPrompt(prompt) {
  const data = {
    agent_key: prompt.agentKey,
    agent_name: prompt.agentName,
    version: prompt.version,
    category: prompt.category,
    requires_tools: Boolean(prompt.requiresTools),
    metadata: prompt.metadata || {},
  };
  const yaml = dumpPromptFrontmatter(data).join('\n');
  return `---\n${yaml}\n---\n\n${prompt.systemMessage}`;
}

function promptFromRecord(data, systemMessage) {
  const agentKey = data.agent_key || data.agentKey;
  if (!agentKey) return null;
  return new AgentPrompt({
    agentKey,
    agentName: data.agent_name || data.agentName,
    version: data.version == null ? undefined : String(data.version),
    systemMessage,
    category: data.category,
    requiresTools: Boolean(data.requires_tools ?? data.requiresTools),
    metadata: data.metadata,
  });
}

/**
 * PromptRegistry class - central registry for all agent prompts
 */
export class PromptRegistry {
  constructor(promptsDir = null) {
    this.promptsDir = path.resolve(promptsDir || process.env.PROMPTS_DIR || DEFAULT_PROMPTS_DIR);
    this.prompts = new Map();

    this._loadMarkdownPrompts();
    this._loadJsonPrompts();
  }

  _registerPromptFile(file, loader) {
    try {
      const filePath = path.join(this.promptsDir, file);
      const prompt = loader(fs.readFileSync(filePath, 'utf8'), file);
      if (!prompt) {
        console.warn(`Prompt file missing agent_key: ${file}`);
        return;
      }
      this.prompts.set(prompt.agentKey, prompt);
      console.log(`Prompt loaded: ${prompt.agentKey} v${prompt.version}`);
    } catch (error) {
      console.error(`Failed to load prompt ${file}:`, error.message);
    }
  }

  /**
   * Load markdown prompts. These are the source of truth.
   */
  _loadMarkdownPrompts() {
    if (!fs.existsSync(this.promptsDir)) {
      console.debug(`No prompts directory found: ${this.promptsDir}`);
      return;
    }

    const mdFiles = fs.readdirSync(this.promptsDir)
      .filter(file => file.endsWith('.md'))
      .sort();

    for (const mdFile of mdFiles) {
      this._registerPromptFile(mdFile, (raw, filename) => {
        const { data, systemMessage } = parseMarkdownPrompt(raw, filename);
        return promptFromRecord(data, systemMessage);
      });
    }
  }

  /**
   * Load leftover JSON prompts for a custom PROMPTS_DIR. Markdown wins when
   * both files define the same agent_key.
   */
  _loadJsonPrompts() {
    if (!fs.existsSync(this.promptsDir)) {
      return;
    }

    const jsonFiles = fs.readdirSync(this.promptsDir)
      .filter(file => file.endsWith('.json'))
      .sort();

    for (const jsonFile of jsonFiles) {
      const filePath = path.join(this.promptsDir, jsonFile);
      try {
        const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const agentKey = data.agent_key || data.agentKey;
        if (agentKey && this.prompts.has(agentKey)) {
          continue;
        }
        this._registerPromptFile(jsonFile, (raw) => {
          const parsed = JSON.parse(raw);
          return promptFromRecord(parsed, parsed.system_message || parsed.systemMessage);
        });
      } catch (error) {
        console.error(`Failed to load prompt ${jsonFile}:`, error.message);
      }
    }
  }

  /**
   * Get prompt by agent key, checking env var override first
   */
  get(agentKey) {
    const envVar = `PROMPT_${agentKey.toUpperCase()}`;
    if (process.env[envVar]) {
      const basePrompt = this.prompts.get(agentKey);
      if (basePrompt) {
        return new AgentPrompt({
          agentKey,
          agentName: basePrompt.agentName,
          version: `${basePrompt.version}-env`,
          systemMessage: process.env[envVar],
          category: basePrompt.category,
          requiresTools: basePrompt.requiresTools,
          metadata: { source: 'environment' },
        });
      }
    }

    return this.prompts.get(agentKey);
  }

  /**
   * Get all registered prompts
   */
  getAll() {
    return new Map(this.prompts);
  }

  /**
   * List all registered prompt keys
   */
  listKeys() {
    return Array.from(this.prompts.keys());
  }

  /**
   * Export all prompts to markdown files
   */
  exportToMarkdown(outputDir = null) {
    const exportDir = outputDir || this.promptsDir;
    if (!fs.existsSync(exportDir)) {
      fs.mkdirSync(exportDir, { recursive: true });
    }

    for (const [agentKey, prompt] of this.prompts) {
      const outputFile = path.join(exportDir, `${agentKey}.md`);
      fs.writeFileSync(outputFile, serializeMarkdownPrompt(prompt));
      console.log(`Prompt exported: ${agentKey} -> ${outputFile}`);
    }
  }

  /**
   * Export all prompts to JSON files (legacy interoperability).
   */
  exportToJson(outputDir = null) {
    const exportDir = outputDir || this.promptsDir;
    if (!fs.existsSync(exportDir)) {
      fs.mkdirSync(exportDir, { recursive: true });
    }

    for (const [agentKey, prompt] of this.prompts) {
      const outputFile = path.join(exportDir, `${agentKey}.json`);

      const promptDict = {
        agent_key: prompt.agentKey,
        agent_name: prompt.agentName,
        version: prompt.version,
        system_message: prompt.systemMessage,
        category: prompt.category,
        requires_tools: prompt.requiresTools,
        metadata: prompt.metadata,
      };

      fs.writeFileSync(outputFile, JSON.stringify(promptDict, null, 2));
      console.log(`Prompt exported: ${agentKey} -> ${outputFile}`);
    }
  }
}

// Global registry instance
let _registry = null;

/**
 * Get or create the global prompt registry
 */
export function getRegistry() {
  if (_registry === null) {
    _registry = new PromptRegistry();
  }
  return _registry;
}

/**
 * Convenience function to get a prompt by key
 */
export function getPrompt(agentKey) {
  return getRegistry().get(agentKey);
}

/**
 * Convenience function to get all prompts
 */
export function getAllPrompts() {
  return getRegistry().getAll();
}

/**
 * Convenience function to export prompts
 */
export function exportPrompts(outputDir = null) {
  getRegistry().exportToMarkdown(outputDir);
}

/** @deprecated Use exportToMarkdown. Kept so older callers still write files. */
export function exportPromptsJson(outputDir = null) {
  getRegistry().exportToJson(outputDir);
}
