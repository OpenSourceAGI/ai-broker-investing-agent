import { AVEquityHistoricalFetcher } from '../../providers/alpha_vantage/models/equityHistorical';
import { extractKeyName, filterByDates, getInterval } from '../../providers/alpha_vantage/utils/helpers';
import { makeRequest } from '../../utils/http';

jest.mock('../../utils/http', () => ({ makeRequest: jest.fn() }));
const mockRequest = makeRequest as jest.Mock;

const fetcher = new AVEquityHistoricalFetcher();
const creds = { alpha_vantage_api_key: 'KEY' };

beforeEach(() => {
  mockRequest.mockReset();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const series = (extra: Record<string, string> = {}) => ({
  '1. open': '10.5',
  '2. high': '11',
  '3. low': '10',
  '4. close': '10.75',
  '5. volume': '1234',
  ...extra,
});

describe('alpha_vantage helpers', () => {
  it.each([
    ['1m', '1min'],
    ['60m', '60min'],
    ['1d', '1day'],
    ['1W', '1week'],
    ['1M', '1month'],
  ])('getInterval(%s) = %s', (input, expected) => {
    expect(getInterval(input)).toBe(expected);
  });

  it('getInterval yields "undefined" suffix for an unknown unit (callers validate first)', () => {
    expect(getInterval('5x')).toBe('5undefined');
  });

  it('extractKeyName pulls the word from Alpha Vantage numbered keys', () => {
    expect(extractKeyName('1. open')).toBe('open');
    expect(extractKeyName('6. adjusted close')).toBe('adjusted');
    expect(extractKeyName('plain')).toBe('plain');
  });

  it('filterByDates is inclusive of both bounds', () => {
    const data = [{ date: '2024-01-01' }, { date: '2024-01-02' }, { date: '2024-01-03' }];
    const out = filterByDates(data, new Date('2024-01-02'), new Date('2024-01-03'));
    expect(out.map((d) => d.date)).toEqual(['2024-01-02', '2024-01-03']);
  });
});

describe('AVEquityHistoricalFetcher.transformQuery', () => {
  it('defaults to the last year ending today', () => {
    jest.useFakeTimers().setSystemTime(new Date(2024, 5, 15, 10));
    const q = fetcher.transformQuery({ symbol: 'AAPL' });
    expect(q.interval).toBe('1d');
    expect(q.adjustment).toBe('splits_only');
    expect((q.start_date as Date).getFullYear()).toBe(2023);
    expect((q.end_date as Date).getFullYear()).toBe(2024);
  });

  it('keeps provided dates', () => {
    const q = fetcher.transformQuery({ symbol: 'AAPL', start_date: '2020-01-01', end_date: '2020-02-01' });
    expect(q.start_date).toBe('2020-01-01');
    expect(q.end_date).toBe('2020-02-01');
  });

  it('rejects an unsupported interval', () => {
    expect(() => fetcher.transformQuery({ symbol: 'AAPL', interval: '2h' as any })).toThrow();
  });
});

describe('AVEquityHistoricalFetcher.extractData', () => {
  const query = (over: object = {}) =>
    fetcher.transformQuery({ symbol: 'AAPL', start_date: '2024-01-01', end_date: '2024-12-31', ...over });

  it('requires an API key', async () => {
    await expect(fetcher.extractData(query(), {})).rejects.toThrow('Alpha Vantage API key is required');
    await expect(fetcher.extractData(query())).rejects.toThrow('API key is required');
  });

  it('uses the adjusted daily function by default and parses numbers', async () => {
    mockRequest.mockResolvedValue({
      'Time Series (Daily)': { '2024-03-01': series({ '6. adjusted close': '10.7', '7. dividend amount': '0.2', '8. split coefficient': '2' }) },
    });
    const rows = await fetcher.extractData(query(), creds);
    expect(mockRequest.mock.calls[0][0]).toContain('function=TIME_SERIES_DAILY_ADJUSTED&symbol=AAPL&apikey=KEY');
    expect(rows).toEqual([
      {
        date: '2024-03-01',
        symbol: undefined,
        open: 10.5,
        high: 11,
        low: 10,
        close: 10.75,
        volume: 1234,
        adj_close: 10.7,
        dividend: 0.2,
        split_ratio: 2,
      },
    ]);
  });

  it('uses the unadjusted function when asked and defaults missing volume to 0', async () => {
    mockRequest.mockResolvedValue({
      'Time Series (Daily)': { '2024-03-01': { '1. open': '1', '2. high': '2', '3. low': '0.5', '4. close': '1.5' } },
    });
    const rows = await fetcher.extractData(query({ adjustment: 'unadjusted' }), creds);
    expect(mockRequest.mock.calls[0][0]).toContain('function=TIME_SERIES_DAILY&');
    expect(rows[0].volume).toBe(0);
  });

  it.each([
    ['1W', 'TIME_SERIES_WEEKLY_ADJUSTED'],
    ['1M', 'TIME_SERIES_MONTHLY_ADJUSTED'],
  ])('maps interval %s to %s', async (interval, fn) => {
    mockRequest.mockResolvedValue({ 'Time Series': { '2024-03-01': series() } });
    await fetcher.extractData(query({ interval }), creds);
    expect(mockRequest.mock.calls[0][0]).toContain(`function=${fn}&`);
  });

  it('adds interval and extended_hours for intraday requests and strips the time from the date', async () => {
    mockRequest.mockResolvedValue({
      'Time Series (5min)': { '2024-03-01 15:55:00': series() },
    });
    const rows = await fetcher.extractData(query({ interval: '5m', extended_hours: true }), creds);
    const url = mockRequest.mock.calls[0][0] as string;
    expect(url).toContain('function=TIME_SERIES_INTRADAY_ADJUSTED');
    expect(url).toContain('&interval=5min&extended_hours=true');
    expect(rows[0].date).toBe('2024-03-01');
  });

  it('tags rows with the symbol when several are requested and trims whitespace', async () => {
    mockRequest.mockImplementation(async (url: string) => ({
      'Time Series (Daily)': { '2024-03-01': series({ '4. close': url.includes('symbol=MSFT') ? '300' : '10' }) },
    }));
    const rows = await fetcher.extractData(query({ symbol: 'AAPL, MSFT' }), creds);
    expect(rows.map((r) => [r.symbol, r.close])).toEqual([['AAPL', 10], ['MSFT', 300]]);
  });

  it('skips a symbol with an error message and continues with the next', async () => {
    mockRequest
      .mockResolvedValueOnce({ 'Error Message': 'Invalid API call' })
      .mockResolvedValueOnce({ 'Time Series (Daily)': { '2024-03-01': series() } });
    const rows = await fetcher.extractData(query({ symbol: 'BAD,AAPL' }), creds);
    expect(rows).toHaveLength(1);
    expect(rows[0].symbol).toBe('AAPL');
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('Invalid API call'));
  });

  it('stops at the rate-limit note and keeps what it already has', async () => {
    mockRequest
      .mockResolvedValueOnce({ 'Time Series (Daily)': { '2024-03-01': series() } })
      .mockResolvedValueOnce({ Note: 'Thank you for using Alpha Vantage!' });
    const rows = await fetcher.extractData(query({ symbol: 'A,B,C' }), creds);
    expect(rows).toHaveLength(1);
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('warns and moves on when the response has no time series', async () => {
    mockRequest.mockResolvedValueOnce({ Meta: 1 }).mockResolvedValueOnce({ 'Time Series (Daily)': null });
    await expect(fetcher.extractData(query({ symbol: 'A,B' }), creds)).rejects.toThrow(
      'No data returned from Alpha Vantage API',
    );
    expect(console.warn).toHaveBeenCalledWith('No data found for A');
    expect(console.warn).toHaveBeenCalledWith('No data found for B');
  });

  it('swallows per-symbol network errors and fails only if nothing came back', async () => {
    mockRequest.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce({
      'Time Series (Daily)': { '2024-03-01': series() },
    });
    const rows = await fetcher.extractData(query({ symbol: 'A,B' }), creds);
    expect(rows).toHaveLength(1);
    expect(console.error).toHaveBeenCalled();

    mockRequest.mockRejectedValue(new Error('down'));
    await expect(fetcher.extractData(query(), creds)).rejects.toThrow('No data returned from Alpha Vantage API');
  });
});

describe('AVEquityHistoricalFetcher.transformData', () => {
  const row = (date: string, over: object = {}) => ({ date, open: 1, high: 2, low: 0.5, close: 1.5, volume: 10, ...over });

  it('filters to the requested window (inclusive) and sorts by date ascending', () => {
    const q = fetcher.transformQuery({ symbol: 'A', start_date: '2024-01-02', end_date: '2024-01-04' });
    const out = fetcher.transformData(q, [row('2024-01-05'), row('2024-01-04'), row('2024-01-01'), row('2024-01-02'), row('2024-01-03')]);
    expect(out.map((r) => r.date)).toEqual(['2024-01-02', '2024-01-03', '2024-01-04']);
  });

  it('breaks date ties by symbol', () => {
    const q = fetcher.transformQuery({ symbol: 'A,B', start_date: new Date('2024-01-01'), end_date: new Date('2024-12-31') });
    const out = fetcher.transformData(q, [row('2024-01-02', { symbol: 'B' }), row('2024-01-02', { symbol: 'A' })]);
    expect(out.map((r) => r.symbol)).toEqual(['A', 'B']);
  });

  it('throws when a row fails validation', () => {
    const q = fetcher.transformQuery({ symbol: 'A', start_date: '2024-01-01', end_date: '2024-12-31' });
    expect(() => fetcher.transformData(q, [row('2024-02-01', { close: Number.NaN })])).toThrow();
  });
});
