import { SACalendarEarningsFetcher } from '../../providers/seeking_alpha/models/calendarEarnings';
import { HEADERS, getSeekingAlphaId } from '../../providers/seeking_alpha/utils/helpers';
import { makeRequest } from '../../utils/http';

jest.mock('../../utils/http', () => ({ makeRequest: jest.fn() }));
const mockRequest = makeRequest as jest.Mock;

const fetcher = new SACalendarEarningsFetcher();

beforeEach(() => {
  mockRequest.mockReset();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('getSeekingAlphaId', () => {
  it('searches by symbol with browser-like headers and returns the first id as a string', async () => {
    mockRequest.mockResolvedValue({ symbols: [{ id: 146 }, { id: 999 }] });
    await expect(getSeekingAlphaId('AAPL')).resolves.toBe('146');
    const [url, options] = mockRequest.mock.calls[0];
    expect(url).toBe('https://seekingalpha.com/api/v3/searches');
    expect(options.headers).toBe(HEADERS);
    expect(options.params).toMatchObject({ 'filter[type]': 'symbols', 'filter[query]': 'AAPL' });
  });

  it('returns an empty string when there are no matches or no id', async () => {
    mockRequest.mockResolvedValueOnce({ symbols: [] });
    await expect(getSeekingAlphaId('ZZZZ')).resolves.toBe('');
    mockRequest.mockResolvedValueOnce({});
    await expect(getSeekingAlphaId('ZZZZ')).resolves.toBe('');
    mockRequest.mockResolvedValueOnce({ symbols: [{}] });
    await expect(getSeekingAlphaId('ZZZZ')).resolves.toBe('');
  });
});

describe('SACalendarEarningsFetcher.transformQuery', () => {
  it('defaults to today through three days ahead, for the US', () => {
    jest.useFakeTimers().setSystemTime(new Date(2024, 0, 30, 9));
    const q = fetcher.transformQuery({});
    expect(q.country).toBe('us');
    const start = q.start_date as Date;
    const end = q.end_date as Date;
    expect([start.getMonth(), start.getDate()]).toEqual([0, 30]);
    expect([end.getMonth(), end.getDate()]).toEqual([1, 2]);
  });

  it('rejects an unsupported country', () => {
    expect(() => fetcher.transformQuery({ country: 'uk' as any })).toThrow();
  });
});

describe('SACalendarEarningsFetcher.extractData', () => {
  const q = (over: object = {}) =>
    fetcher.transformQuery({ start_date: new Date(2024, 0, 30), end_date: new Date(2024, 1, 1), ...over });

  it('requests one calendar day per date with the right currency and flattens results', async () => {
    mockRequest.mockImplementation(async (url: string) => ({ data: [{ id: url.match(/selected_date%5D=([\d-]+)/)![1] }] }));
    const rows = await fetcher.extractData(q());
    expect(rows.map((r) => r.id)).toEqual(['2024-01-30', '2024-01-31', '2024-02-01']);
    expect(mockRequest.mock.calls[0][0]).toContain('currency%5D=USD');
    expect(mockRequest.mock.calls[0][1]).toEqual({ headers: HEADERS });
  });

  it('uses CAD for Canada and accepts string dates', async () => {
    mockRequest.mockResolvedValue({ data: [{ id: 1 }] });
    await fetcher.extractData(q({ country: 'ca', start_date: '2024-01-30', end_date: '2024-01-30' }));
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockRequest.mock.calls[0][0]).toContain('currency%5D=CAD');
  });

  it('retries a blocked response once and uses the retry data', async () => {
    mockRequest
      .mockResolvedValueOnce('<script>blockScript</script>')
      .mockResolvedValueOnce({ data: [{ id: 'retried' }] });
    const rows = await fetcher.extractData(q({ start_date: '2024-01-30', end_date: '2024-01-30' }));
    expect(rows).toEqual([{ id: 'retried' }]);
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it('reports a persistently blocked day', async () => {
    mockRequest.mockResolvedValue('blockScript');
    await expect(fetcher.extractData(q({ start_date: '2024-01-30', end_date: '2024-01-30' }))).rejects.toThrow(
      'Error with the Seeking Alpha request -> "blockScript"',
    );
    expect(console.warn).toHaveBeenCalled();
  });

  it('keeps data from good days when another day errors', async () => {
    mockRequest.mockImplementation(async (url: string) => {
      if (url.includes('2024-01-31')) throw new Error('500');
      return { data: [{ id: 'ok' }] };
    });
    const rows = await fetcher.extractData(q());
    expect(rows).toHaveLength(2);
    expect(console.error).toHaveBeenCalledTimes(1);
  });

  it('fails with the collected error messages when every day fails or is empty', async () => {
    mockRequest.mockRejectedValue(new Error('down'));
    await expect(fetcher.extractData(q({ start_date: '2024-01-30', end_date: '2024-01-31' }))).rejects.toThrow(
      /Error fetching data for 2024-01-30: Error: down, Error fetching data for 2024-01-31/,
    );

    mockRequest.mockReset();
    mockRequest.mockResolvedValue({ data: [] });
    await expect(fetcher.extractData(q({ start_date: '2024-01-30', end_date: '2024-01-30' }))).rejects.toThrow(
      'Error with the Seeking Alpha request -> ',
    );
  });
});

describe('SACalendarEarningsFetcher.transformData', () => {
  const query = fetcher.transformQuery({});
  const item = (attributes: object) => ({ attributes });

  it('maps attributes and strips the time from release_date', () => {
    const [row] = fetcher.transformData(query, [
      item({
        release_date: '2024-01-30T00:00:00.000-05:00',
        release_time: 'amc',
        slug: 'aapl',
        name: 'Apple Inc.',
        marketcap: 3e12,
        exchange: 'NASDAQ',
        sector_id: 45,
      }),
    ]);
    expect(row).toEqual({
      report_date: '2024-01-30',
      reporting_time: 'amc',
      symbol: 'aapl',
      name: 'Apple Inc.',
      market_cap: 3e12,
      exchange: 'NASDAQ',
      sector_id: 45,
    });
  });

  it('sorts by release date ascending', () => {
    const out = fetcher.transformData(query, [
      item({ release_date: '2024-02-01', slug: 'c' }),
      item({ release_date: '2024-01-30', slug: 'a' }),
      item({ release_date: '2024-01-31', slug: 'b' }),
    ]);
    expect(out.map((r) => r.symbol)).toEqual(['a', 'b', 'c']);
  });

  it('drops (and logs) rows that fail validation, such as a missing symbol', () => {
    const out = fetcher.transformData(query, [item({ release_date: '2024-01-30' }), item({ release_date: '2024-01-30', slug: 'ok' })]);
    expect(out.map((r) => r.symbol)).toEqual(['ok']);
    expect(console.error).toHaveBeenCalledTimes(1);
  });

  it('tolerates rows without attributes', () => {
    expect(fetcher.transformData(query, [{}])).toEqual([]);
  });
});
