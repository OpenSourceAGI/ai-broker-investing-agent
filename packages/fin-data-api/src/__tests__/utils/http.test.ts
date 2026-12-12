import axios from 'axios';
import {
  DEFAULT_HEADERS,
  buildUrl,
  makeParallelRequests,
  makeRequest,
  makeRequestWithRetry,
} from '../../utils/http';

jest.mock('axios', () => {
  const fn: any = jest.fn();
  fn.isAxiosError = jest.fn((e: any) => Boolean(e && e.isAxiosError));
  return { __esModule: true, default: fn };
});

const mockedAxios = axios as unknown as jest.Mock & { isAxiosError: jest.Mock };

function axiosError(status: number, statusText: string, message = 'Request failed') {
  return Object.assign(new Error(message), { isAxiosError: true, response: { status, statusText } });
}

beforeEach(() => {
  mockedAxios.mockReset();
});

describe('makeRequest', () => {
  it('returns response data and defaults to GET', async () => {
    mockedAxios.mockResolvedValue({ data: { ok: true } });
    await expect(makeRequest('https://api.test/x')).resolves.toEqual({ ok: true });
    expect(mockedAxios).toHaveBeenCalledWith({ url: 'https://api.test/x', method: 'GET' });
  });

  it('passes through axios options, letting them override the method', async () => {
    mockedAxios.mockResolvedValue({ data: 'posted' });
    await makeRequest('https://api.test/x', { method: 'POST', data: { a: 1 }, headers: { 'X-Test': '1' } });
    expect(mockedAxios).toHaveBeenCalledWith({
      url: 'https://api.test/x',
      method: 'POST',
      data: { a: 1 },
      headers: { 'X-Test': '1' },
    });
  });

  it('wraps axios errors with status, status text and message', async () => {
    mockedAxios.mockRejectedValue(axiosError(404, 'Not Found', 'Request failed with status code 404'));
    await expect(makeRequest('https://api.test/x')).rejects.toThrow(
      'HTTP Request failed: 404 Not Found - Request failed with status code 404',
    );
  });

  it('wraps axios errors that have no response (network failure)', async () => {
    mockedAxios.mockRejectedValue(Object.assign(new Error('socket hang up'), { isAxiosError: true }));
    await expect(makeRequest('https://api.test/x')).rejects.toThrow(
      'HTTP Request failed: undefined undefined - socket hang up',
    );
  });

  it('rethrows non-axios errors untouched', async () => {
    const boom = new TypeError('bad config');
    mockedAxios.mockRejectedValue(boom);
    await expect(makeRequest('https://api.test/x')).rejects.toBe(boom);
  });
});

describe('makeParallelRequests', () => {
  it('returns results in input order', async () => {
    mockedAxios.mockImplementation(async ({ url }: { url: string }) => ({ data: `data:${url}` }));
    await expect(makeParallelRequests(['a', 'b', 'c'])).resolves.toEqual(['data:a', 'data:b', 'data:c']);
  });

  it('rejects when any request fails', async () => {
    mockedAxios.mockImplementation(async ({ url }: { url: string }) => {
      if (url === 'bad') throw axiosError(500, 'Server Error');
      return { data: url };
    });
    await expect(makeParallelRequests(['ok', 'bad'])).rejects.toThrow('HTTP Request failed: 500');
  });

  it('resolves to an empty array for no urls', async () => {
    await expect(makeParallelRequests([])).resolves.toEqual([]);
    expect(mockedAxios).not.toHaveBeenCalled();
  });
});

describe('makeRequestWithRetry', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('returns immediately on success without sleeping', async () => {
    mockedAxios.mockResolvedValue({ data: 1 });
    await expect(makeRequestWithRetry('u')).resolves.toBe(1);
    expect(mockedAxios).toHaveBeenCalledTimes(1);
  });

  it('retries with exponential backoff until success', async () => {
    mockedAxios
      .mockRejectedValueOnce(axiosError(503, 'Unavailable'))
      .mockRejectedValueOnce(axiosError(503, 'Unavailable'))
      .mockResolvedValueOnce({ data: 'finally' });

    const promise = makeRequestWithRetry('u', { retryDelay: 100 });
    await jest.advanceTimersByTimeAsync(99);
    expect(mockedAxios).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(mockedAxios).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(199);
    expect(mockedAxios).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(1);
    await expect(promise).resolves.toBe('finally');
    expect(mockedAxios).toHaveBeenCalledTimes(3);
  });

  it('gives up after maxRetries and throws the last error', async () => {
    mockedAxios.mockRejectedValue(axiosError(500, 'Server Error'));
    const promise = makeRequestWithRetry('u', { maxRetries: 2, retryDelay: 10 });
    const assertion = expect(promise).rejects.toThrow('HTTP Request failed: 500 Server Error');
    await jest.advanceTimersByTimeAsync(10 + 20);
    await assertion;
    expect(mockedAxios).toHaveBeenCalledTimes(3);
  });
});

describe('buildUrl', () => {
  it('appends params and URL-encodes values', () => {
    expect(buildUrl('https://api.test/q', { symbol: 'BRK.B', note: 'a b&c' })).toBe(
      'https://api.test/q?symbol=BRK.B&note=a+b%26c',
    );
  });

  it('skips null and undefined but keeps 0 and false', () => {
    expect(buildUrl('https://api.test/q', { a: null, b: undefined, c: 0, d: false })).toBe(
      'https://api.test/q?c=0&d=false',
    );
  });

  it('preserves an existing query string', () => {
    expect(buildUrl('https://api.test/q?x=1', { y: 2 })).toBe('https://api.test/q?x=1&y=2');
  });

  it('throws for an invalid base URL', () => {
    expect(() => buildUrl('not-a-url', {})).toThrow();
  });
});

describe('DEFAULT_HEADERS', () => {
  it('asks for JSON with a browser user agent', () => {
    expect(DEFAULT_HEADERS.Accept).toBe('application/json');
    expect(DEFAULT_HEADERS['User-Agent']).toMatch(/Mozilla/);
  });
});
