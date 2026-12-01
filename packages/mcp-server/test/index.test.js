import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const serverState = vi.hoisted(() => ({ instances: [] }));

vi.mock('dotenv/config', () => ({}));
vi.mock('mcp-use/server', () => ({
  MCPServer: class {
    constructor(options) {
      this.options = options;
      this.tools = new Map();
      this.listen = vi.fn();
      serverState.instances.push(this);
    }
    tool(name, definition) {
      this.tools.set(name, definition);
    }
  },
}));

const ENV_KEYS = ['PORT', 'NODE_ENV', 'API_BASE_URL', 'API_KEY', 'API_AUTH_HEADER', 'MCP_URL', 'ALLOWED_ORIGINS'];

async function loadServer(env = {}) {
  vi.resetModules();
  serverState.instances.length = 0;
  for (const key of ENV_KEYS) vi.stubEnv(key, undefined);
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  await import('../src/index.js');
  expect(serverState.instances).toHaveLength(1);
  return serverState.instances[0];
}

function mockApiResponse({ status = 200, contentType = 'application/json', body = {} } = {}) {
  const fetchMock = vi.fn(async () => ({
    status,
    statusText: String(status),
    ok: status < 400,
    headers: { get: () => contentType },
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('MCP server wiring', () => {
  let toolConfigs;

  beforeEach(async () => {
    ({ toolConfigs } = await import('../src/tools-config.js'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('registers exactly one tool per tool config, with matching descriptions', async () => {
    const server = await loadServer();
    expect([...server.tools.keys()].sort()).toEqual(toolConfigs.map((t) => t.name).sort());
    for (const config of toolConfigs) {
      expect(server.tools.get(config.name).description).toBe(config.description);
    }
  });

  it('declares every execution parameter in the tool input schema', async () => {
    const server = await loadServer();
    for (const config of toolConfigs) {
      const shape = server.tools.get(config.name).parameters.shape;
      for (const param of config.executionParameters ?? []) {
        expect(shape, `${config.name} is missing "${param.name}"`).toHaveProperty(param.name);
      }
      if (config.requestBodyContentType) {
        expect(shape, `${config.name} is missing requestBody`).toHaveProperty('requestBody');
      }
    }
  });

  it('starts listening on the default port 3000 and logs the banner', async () => {
    const server = await loadServer();
    expect(server.listen).toHaveBeenCalledWith(3000);
    expect(console.log).toHaveBeenCalledTimes(1);
    expect(console.log.mock.calls[0][0]).toContain('http://localhost:3000/mcp');
  });

  it('honours PORT, MCP_URL and production mode with allowed origins', async () => {
    const server = await loadServer({
      PORT: '4100',
      NODE_ENV: 'production',
      MCP_URL: 'https://mcp.example.com',
      ALLOWED_ORIGINS: 'https://a.example.com, https://b.example.com',
    });
    expect(server.listen).toHaveBeenCalledWith(4100);
    expect(server.options.baseUrl).toBe('https://mcp.example.com');
    expect(server.options.allowedOrigins).toEqual(['https://a.example.com', 'https://b.example.com']);
  });

  it('allows all origins in development and none by default in production', async () => {
    expect((await loadServer({ NODE_ENV: 'development' })).options.allowedOrigins).toBeUndefined();
    expect((await loadServer({ NODE_ENV: 'production' })).options.allowedOrigins).toEqual([]);
  });

  describe('tool execution', () => {
    it('calls the API with the default base URL and returns pretty JSON', async () => {
      const server = await loadServer();
      const fetchMock = mockApiResponse({ body: { symbols: ['AAPL'] } });

      const output = await server.tools.get('get_stocks_delisted').execute({ symbol: 'AAPL', limit: 2 });

      expect(fetchMock.mock.calls[0][0]).toBe('https://autoinvestment.broker/api/stocks/delisted?symbol=AAPL&limit=2');
      expect(output).toBe(JSON.stringify({ symbols: ['AAPL'] }, null, 2));
    });

    it('returns string responses as-is', async () => {
      const server = await loadServer();
      mockApiResponse({ contentType: 'text/plain', body: 'OK' });
      await expect(server.tools.get('get_stocks_trending').execute({})).resolves.toBe('OK');
    });

    it('throws an API Error carrying the status and JSON body on failure', async () => {
      const server = await loadServer();
      mockApiResponse({ status: 401, body: { error: 'unauthorized' } });
      await expect(server.tools.get('get_user_settings').execute({})).rejects.toThrow(
        'API Error (401): {"error":"unauthorized"}',
      );
    });

    it('throws an API Error carrying a text body on failure', async () => {
      const server = await loadServer();
      mockApiResponse({ status: 500, contentType: 'text/html', body: 'boom' });
      await expect(server.tools.get('get_user_signals').execute({})).rejects.toThrow('API Error (500): boom');
    });

    it('uses API_BASE_URL and sends a bearer token from API_KEY', async () => {
      const server = await loadServer({ API_BASE_URL: 'http://localhost:8787/api', API_KEY: 'secret' });
      const fetchMock = mockApiResponse();
      await server.tools.get('get_user_settings').execute({});
      const [url, options] = fetchMock.mock.calls[0];
      expect(url).toBe('http://localhost:8787/api/user/settings');
      expect(options.headers.Authorization).toBe('Bearer secret');
    });

    it('parses API_AUTH_HEADER, keeping colons inside the value', async () => {
      const server = await loadServer({ API_AUTH_HEADER: ' X-Api-Key : abc:def ' });
      const fetchMock = mockApiResponse();
      await server.tools.get('get_user_settings').execute({});
      expect(fetchMock.mock.calls[0][1].headers['X-Api-Key']).toBe('abc:def');
    });

    it('ignores a malformed API_AUTH_HEADER without a value', async () => {
      const server = await loadServer({ API_AUTH_HEADER: 'OnlyKey' });
      const fetchMock = mockApiResponse();
      await server.tools.get('get_user_settings').execute({});
      expect(Object.keys(fetchMock.mock.calls[0][1].headers)).toEqual(['Accept']);
    });

    it('substitutes path parameters and sends the request body', async () => {
      const server = await loadServer();
      const fetchMock = mockApiResponse({ body: { ok: true } });
      await server.tools.get('put_user_strategies_id').execute({ id: 's 1', requestBody: { name: 'x' } });
      const [url, options] = fetchMock.mock.calls[0];
      expect(url).toBe('https://autoinvestment.broker/api/user/strategies/s%201');
      expect(options.method).toBe('PUT');
      expect(options.body).toBe('{"name":"x"}');
    });

    it('surfaces API failures and plain-text responses from every registered tool', async () => {
      const server = await loadServer();
      for (const config of toolConfigs) {
        const args = Object.fromEntries((config.executionParameters ?? []).map((p) => [p.name, 'v']));
        const execute = server.tools.get(config.name).execute;

        mockApiResponse({ status: 503, body: { error: config.name } });
        await expect(execute(args), config.name).rejects.toThrow(`API Error (503): {"error":"${config.name}"}`);

        mockApiResponse({ status: 502, contentType: 'text/plain', body: 'bad gateway' });
        await expect(execute(args), config.name).rejects.toThrow('API Error (502): bad gateway');

        mockApiResponse({ contentType: 'text/plain', body: 'pong' });
        await expect(execute(args), config.name).resolves.toBe('pong');
      }
    });

    it('executes every registered tool against its configured method and path', async () => {
      const server = await loadServer();
      for (const config of toolConfigs) {
        const fetchMock = mockApiResponse({ body: { tool: config.name } });
        const args = Object.fromEntries((config.executionParameters ?? []).map((p) => [p.name, 'v']));
        const output = await server.tools.get(config.name).execute(args);
        expect(JSON.parse(output)).toEqual({ tool: config.name });
        expect(fetchMock.mock.calls[0][1].method).toBe(config.method.toUpperCase());
        expect(fetchMock.mock.calls[0][0]).toContain(
          `/api${config.pathTemplate.replace(/\{[^}]+\}/g, 'v')}`,
        );
      }
    });
  });
});

describe('tools-config', () => {
  it('has unique names, valid methods and path templates, and a lookup map that mirrors the list', async () => {
    const { toolConfigs, toolConfigMap } = await import('../src/tools-config.js');
    const names = toolConfigs.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    expect(toolConfigMap.size).toBe(toolConfigs.length);
    for (const config of toolConfigs) {
      expect(['get', 'post', 'put', 'patch', 'delete']).toContain(config.method);
      expect(config.pathTemplate.startsWith('/')).toBe(true);
      expect(toolConfigMap.get(config.name)).toBe(config);
      for (const match of config.pathTemplate.matchAll(/\{(\w+)\}/g)) {
        expect(config.executionParameters.some((p) => p.in === 'path' && p.name === match[1])).toBe(true);
      }
    }
  });
});
