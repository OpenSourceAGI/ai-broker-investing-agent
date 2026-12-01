import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EthereumMCPClient, getEthereumMCPClient, resetEthereumMCPClient } from '../mcp-client';
import { toolConfigMap, toolConfigs } from '../mcp/tools-config.js';

function stubFetch(response: Partial<{ ok: boolean; status: number; statusText: string; json: () => Promise<unknown> }> = {}) {
  const fetchMock = vi.fn(async () => ({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ({ result: 'ok' }),
    ...response,
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('EthereumMCPClient.callTool', () => {
  const queryTool = toolConfigs.find((t) => t.method === 'get' && (t.executionParameters ?? []).some((p: any) => p.in === 'query'));
  const postTool = toolConfigs.find((t) => t.method.toLowerCase() !== 'get');

  it('has both a GET-with-query and a body-carrying tool to exercise', () => {
    expect(queryTool).toBeDefined();
    expect(postTool).toBeDefined();
  });

  it('adds only declared query params and returns parsed JSON', async () => {
    const fetchMock = stubFetch({ json: async () => ({ balance: '1' }) });
    const client = new EthereumMCPClient({ serverUrl: 'http://mcp.test' });
    const param = (queryTool!.executionParameters as any[]).find((p) => p.in === 'query');

    const result = await client.callTool(queryTool!.name, { [param.name]: 'abc', ignored: 'x' });

    const [url, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`http://mcp.test${queryTool!.pathTemplate}?${param.name}=abc`);
    expect(options.method).toBe(queryTool!.method.toUpperCase());
    expect(options.body).toBeUndefined();
    expect(result).toEqual({ ok: true, data: { balance: '1' }, error: undefined });
  });

  it('omits the query string when no declared params are supplied', async () => {
    const fetchMock = stubFetch();
    await new EthereumMCPClient({ serverUrl: 'http://mcp.test' }).callTool(queryTool!.name, {});
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe(`http://mcp.test${queryTool!.pathTemplate}`);
  });

  it('defaults to the local MCP server', async () => {
    const fetchMock = stubFetch();
    await new EthereumMCPClient().callTool(queryTool!.name);
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toMatch(/^http:\/\/localhost:3000\//);
  });

  it('sends the request body as JSON on non-GET tools', async () => {
    const fetchMock = stubFetch();
    const body = { jsonrpc: '2.0', method: 'eth_chainId' };
    await new EthereumMCPClient({ serverUrl: 'http://mcp.test' }).callTool(postTool!.name, { requestBody: body });
    const [, options] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(options.method).toBe(postTool!.method.toUpperCase());
    expect(options.body).toBe(JSON.stringify(body));
    expect(options.headers).toEqual({ 'Content-Type': 'application/json' });
  });

  it('sends no body on a non-GET tool when requestBody is absent', async () => {
    const fetchMock = stubFetch();
    await new EthereumMCPClient({ serverUrl: 'http://mcp.test' }).callTool(postTool!.name, {});
    expect((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body).toBeUndefined();
  });

  it('reports HTTP failures with status and text but keeps the body', async () => {
    stubFetch({ ok: false, status: 502, statusText: 'Bad Gateway', json: async () => ({ error: 'upstream' }) });
    const result = await new EthereumMCPClient().callTool(queryTool!.name);
    expect(result).toEqual({ ok: false, data: { error: 'upstream' }, error: 'HTTP 502: Bad Gateway' });
  });

  it('turns a network failure into an error result', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));
    expect(await new EthereumMCPClient().callTool(queryTool!.name)).toEqual({
      ok: false,
      data: null,
      error: 'ECONNREFUSED',
    });
  });

  it('turns a non-JSON response into an error result', async () => {
    stubFetch({ json: async () => { throw new SyntaxError('Unexpected token <'); } });
    const result = await new EthereumMCPClient().callTool(queryTool!.name);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Unexpected token');
  });

  it('falls back to a generic message for errors without one', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue({}));
    expect((await new EthereumMCPClient().callTool(queryTool!.name)).error).toBe('Unknown error occurred');
  });
});

describe('client helpers', () => {
  beforeEach(() => resetEthereumMCPClient());

  it('lists tools and looks up a config by name', () => {
    const client = new EthereumMCPClient();
    expect(client.getAvailableTools()).toEqual([...toolConfigMap.keys()]);
    expect(client.getToolConfig('ethGetBalance')).toBe(toolConfigMap.get('ethGetBalance'));
    expect(client.getToolConfig('missing')).toBeUndefined();
  });

  it('getEthereumMCPClient is a singleton until reset', () => {
    const first = getEthereumMCPClient({ serverUrl: 'http://one' });
    expect(getEthereumMCPClient({ serverUrl: 'http://two' })).toBe(first);
    resetEthereumMCPClient();
    expect(getEthereumMCPClient()).not.toBe(first);
  });
});
