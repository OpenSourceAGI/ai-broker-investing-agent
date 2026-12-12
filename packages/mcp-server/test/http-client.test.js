import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildQueryString, buildUrl, executeRequest } from '../src/http-client.js';

function mockFetch({ status = 200, statusText = 'OK', contentType = 'application/json', body = {} } = {}) {
  const fetchMock = vi.fn(async () => ({
    status,
    statusText,
    ok: status >= 200 && status < 300,
    headers: { get: (name) => (name.toLowerCase() === 'content-type' ? contentType : null) },
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('buildUrl', () => {
  it('substitutes and URI-encodes path parameters', () => {
    const url = buildUrl('https://example.com', '/user/strategies/{id}', { id: 'a b/c' });
    expect(url).toBe('https://example.com/user/strategies/a%20b%2Fc');
  });

  it('stringifies non-string path values', () => {
    expect(buildUrl('https://example.com', '/items/{id}', { id: 42 })).toBe('https://example.com/items/42');
  });

  it('leaves the template untouched when there are no path params', () => {
    expect(buildUrl('https://example.com', '/stocks/trending')).toBe('https://example.com/stocks/trending');
  });

  it('keeps the base URL path prefix (e.g. /api)', () => {
    expect(buildUrl('https://autoinvestment.broker/api', '/stocks/trending')).toBe(
      'https://autoinvestment.broker/api/stocks/trending',
    );
  });

  it('does not double the slash when the base URL has a trailing slash', () => {
    expect(buildUrl('https://example.com/api/', '/stocks')).toBe('https://example.com/api/stocks');
  });

  it('throws on an invalid base URL', () => {
    expect(() => buildUrl('not a url', '/x')).toThrow();
  });
});

describe('buildQueryString', () => {
  it('returns an empty string for no params', () => {
    expect(buildQueryString()).toBe('');
    expect(buildQueryString({})).toBe('');
  });

  it('skips undefined and null but keeps falsy values like 0, false and empty string', () => {
    const qs = buildQueryString({ a: undefined, b: null, c: 0, d: false, e: '' });
    expect(qs).toBe('c=0&d=false&e=');
  });

  it('repeats the key for array values', () => {
    expect(buildQueryString({ symbol: ['AAPL', 'MSFT'], limit: 5 })).toBe('symbol=AAPL&symbol=MSFT&limit=5');
  });

  it('percent-encodes special characters', () => {
    expect(buildQueryString({ q: 'a&b=c d' })).toBe('q=a%26b%3Dc+d');
  });
});

describe('executeRequest', () => {
  const getTool = {
    name: 'get_stocks_delisted',
    method: 'get',
    pathTemplate: '/stocks/delisted',
    baseUrl: 'https://autoinvestment.broker/api',
    executionParameters: [
      { name: 'symbol', in: 'query' },
      { name: 'limit', in: 'query' },
    ],
  };

  it('sends query params on a GET and parses a JSON response', async () => {
    const fetchMock = mockFetch({ body: { delisted: ['XYZ'] } });
    const result = await executeRequest(getTool, { symbol: 'XYZ', limit: 3 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://autoinvestment.broker/api/stocks/delisted?symbol=XYZ&limit=3');
    expect(options.method).toBe('GET');
    expect(options.headers).toEqual({ Accept: 'application/json' });
    expect(options.body).toBeUndefined();
    expect(result).toEqual({ status: 200, statusText: 'OK', data: { delisted: ['XYZ'] }, ok: true });
  });

  it('ignores args that are undefined or not declared as execution parameters', async () => {
    const fetchMock = mockFetch();
    await executeRequest(getTool, { symbol: undefined, limit: 1, extra: 'ignored' });
    expect(fetchMock.mock.calls[0][0]).toBe('https://autoinvestment.broker/api/stocks/delisted?limit=1');
  });

  it('prefers the configured base URL over the tool base URL', async () => {
    const fetchMock = mockFetch();
    await executeRequest(getTool, {}, { baseUrl: 'http://localhost:8787/api' });
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8787/api/stocks/delisted');
  });

  it('appends query params with & when the path already has a query string', async () => {
    const fetchMock = mockFetch();
    const tool = { ...getTool, pathTemplate: '/stocks?kind=all' };
    await executeRequest(tool, { limit: 2 });
    expect(fetchMock.mock.calls[0][0]).toBe('https://autoinvestment.broker/api/stocks?kind=all&limit=2');
  });

  it('throws a descriptive error when no base URL is available', async () => {
    mockFetch();
    const tool = { ...getTool, baseUrl: undefined };
    await expect(executeRequest(tool, {})).rejects.toThrow('No base URL configured for tool: get_stocks_delisted');
  });

  it('substitutes path params and merges header params over config headers', async () => {
    const fetchMock = mockFetch();
    const tool = {
      name: 'delete_user_strategies_id',
      method: 'delete',
      pathTemplate: '/user/strategies/{id}',
      baseUrl: 'https://example.com/api',
      executionParameters: [
        { name: 'id', in: 'path' },
        { name: 'X-Trace', in: 'header' },
      ],
    };
    await executeRequest(tool, { id: 'abc 1', 'X-Trace': 'from-arg' }, {
      headers: { Authorization: 'Bearer k', 'X-Trace': 'from-config' },
    });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://example.com/api/user/strategies/abc%201');
    expect(options.method).toBe('DELETE');
    expect(options.headers).toEqual({
      Accept: 'application/json',
      Authorization: 'Bearer k',
      'X-Trace': 'from-arg',
    });
  });

  it('JSON-encodes object bodies for POST and sets the content type', async () => {
    const fetchMock = mockFetch({ status: 201, statusText: 'Created', body: { id: 1 } });
    const tool = { name: 'post_user_strategies', method: 'post', pathTemplate: '/user/strategies', baseUrl: 'https://example.com' };
    const result = await executeRequest(tool, { requestBody: { name: 'momentum' } });
    const [, options] = fetchMock.mock.calls[0];
    expect(options.method).toBe('POST');
    expect(options.body).toBe('{"name":"momentum"}');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(result.status).toBe(201);
    expect(result.ok).toBe(true);
  });

  it('passes string bodies through unchanged and honours a custom content type', async () => {
    const fetchMock = mockFetch();
    const tool = {
      name: 'put_thing',
      method: 'put',
      pathTemplate: '/thing',
      baseUrl: 'https://example.com',
      requestBodyContentType: 'text/plain',
    };
    await executeRequest(tool, { requestBody: 'hello' });
    const [, options] = fetchMock.mock.calls[0];
    expect(options.body).toBe('hello');
    expect(options.headers['Content-Type']).toBe('text/plain');
  });

  it('does not send a body on methods that do not take one, even if provided', async () => {
    const fetchMock = mockFetch();
    const tool = { name: 'get_thing', method: 'get', pathTemplate: '/thing', baseUrl: 'https://example.com' };
    await executeRequest(tool, { requestBody: { a: 1 } });
    expect(fetchMock.mock.calls[0][1].body).toBeUndefined();
  });

  it('returns text for non-JSON responses', async () => {
    mockFetch({ contentType: 'text/plain', body: 'plain text' });
    const result = await executeRequest(getTool, {});
    expect(result.data).toBe('plain text');
  });

  it('treats a missing content-type as text', async () => {
    mockFetch({ contentType: '', body: 'raw' });
    const result = await executeRequest(getTool, {});
    expect(result.data).toBe('raw');
  });

  it('reports non-2xx responses via ok=false instead of throwing', async () => {
    mockFetch({ status: 404, statusText: 'Not Found', body: { error: 'nope' } });
    const result = await executeRequest(getTool, {});
    expect(result).toEqual({ status: 404, statusText: 'Not Found', data: { error: 'nope' }, ok: false });
  });

  it('propagates network errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('ECONNRESET')));
    await expect(executeRequest(getTool, {})).rejects.toThrow('ECONNRESET');
  });
});
