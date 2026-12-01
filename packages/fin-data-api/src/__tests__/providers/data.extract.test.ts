import { BenzingaWorldNewsFetcher } from '../../providers/benzinga/models/worldNews';
import { BizTocNewsFetcher } from '../../providers/biztoc/models/news';
import { IMFEconomicDataFetcher } from '../../providers/imf/models/economicData';
import { TiingoStockPriceFetcher } from '../../providers/tiingo/models/stockPrice';
import { EIASeriesFetcher } from '../../providers/eia/models/series';
import { MultplSP500MultiplesFetcher } from '../../providers/multpl/models/sp500Multiples';
import { TradingEconomicsIndicatorsFetcher } from '../../providers/tradingeconomics/models/indicators';
import { makeRequest } from '../../utils/http';

jest.mock('../../utils/http', () => ({ makeRequest: jest.fn() }));
const mockRequest = makeRequest as jest.Mock;

beforeEach(() => mockRequest.mockReset());

const paramsOf = (url: string) => Object.fromEntries(new URL(url).searchParams);

describe('BenzingaWorldNewsFetcher', () => {
  const f = new BenzingaWorldNewsFetcher();

  it('requires an API key', async () => {
    await expect(f.extractData(f.transformQuery({}), {})).rejects.toThrow('Benzinga API key is required');
  });

  it('applies defaults and only the filters supplied', async () => {
    mockRequest.mockResolvedValue([{ id: '1' }]);
    await f.extractData(f.transformQuery({}), { benzinga_api_key: 'K' });
    expect(paramsOf(mockRequest.mock.calls[0][0])).toEqual({
      token: 'K',
      displayOutput: 'full',
      pageSize: '100',
      sortBy: 'created:desc',
    });
  });

  it('maps every filter to the Benzinga parameter name', async () => {
    mockRequest.mockResolvedValue([]);
    const q = f.transformQuery({
      symbols: 'AAPL,MSFT',
      start_date: '2024-01-01',
      end_date: new Date('2024-02-01T00:00:00Z'),
      channels: 'ch',
      topics: 'tp',
      authors: 'au',
      limit: 5,
      sort: 'updated',
      order: 'asc',
      display: 'headline',
    });
    await f.extractData(q, { benzinga_api_key: 'K' });
    expect(paramsOf(mockRequest.mock.calls[0][0])).toEqual({
      token: 'K',
      displayOutput: 'headline',
      pageSize: '5',
      sortBy: 'updated:asc',
      dateFrom: '2024-01-01',
      dateTo: '2024-02-01T00:00:00.000Z',
      tickers: 'AAPL,MSFT',
      channels: 'ch',
      topics: 'tp',
      author: 'au',
    });
  });

  it('rejects non-array responses', async () => {
    mockRequest.mockResolvedValue({ error: 'x' });
    await expect(f.extractData(f.transformQuery({}), { benzinga_api_key: 'K' })).rejects.toThrow(
      'Invalid response from Benzinga API',
    );
    mockRequest.mockResolvedValue(null);
    await expect(f.extractData(f.transformQuery({}), { benzinga_api_key: 'K' })).rejects.toThrow(
      'Invalid response from Benzinga API',
    );
  });

  it('flattens list fields and normalizes images', () => {
    const q = f.transformQuery({});
    const [a, b, c] = f.transformData(q, [
      {
        created: '2024-01-01', date: 'ignored', title: 'T', body: 'B', teaser: 'E', url: 'u', id: '1',
        channels: ['a', 'b'], stocks: ['X', 'Y'], tags: ['t'], image: 'i.png',
      },
      { date: '2024-01-02', title: 'T2', url: 'u', id: '2', channels: 'solo', images: ['1', '2'], image: 'ignored' },
      { date: '2024-01-03', title: 'T3', url: 'u', id: '3' },
    ]);
    expect(a).toMatchObject({ date: '2024-01-01', text: 'B', excerpt: 'E', channels: 'a,b', stocks: 'X,Y', tags: 't', images: ['i.png'] });
    expect(b).toMatchObject({ date: '2024-01-02', channels: 'solo', images: ['1', '2'] });
    expect(c.images).toBeUndefined();
  });

  it('rejects articles without a title', () => {
    expect(() => f.transformData(f.transformQuery({}), [{ date: 'd', url: 'u', id: '1' }])).toThrow();
  });
});

describe('BizTocNewsFetcher', () => {
  const f = new BizTocNewsFetcher();
  const creds = { rapidapi_key: 'R' };

  it('requires a RapidAPI key', async () => {
    await expect(f.extractData(f.transformQuery({}), {})).rejects.toThrow('RapidAPI key is required for BizToc');
  });

  it.each([
    [{}, '/news/latest'],
    [{ term: 'a b&c' }, '/search?q=a%20b%26c'],
    [{ source: 'wsj' }, '/news/source/wsj'],
    [{ tag: 'tech' }, '/tag/tech'],
    [{ term: 'x', source: 'wsj', tag: 'tech' }, '/search?q=x'],
    [{ source: 'wsj', tag: 'tech' }, '/news/source/wsj'],
  ])('routes %j to %s', async (params, endpoint) => {
    mockRequest.mockResolvedValue([]);
    await f.extractData(f.transformQuery(params), creds);
    const [url, options] = mockRequest.mock.calls[0];
    expect(url).toBe(`https://biztoc.p.rapidapi.com${endpoint}`);
    expect(options.headers).toEqual({ 'X-RapidAPI-Key': 'R', 'X-RapidAPI-Host': 'biztoc.p.rapidapi.com' });
  });

  it('accepts either a bare array or {stories} and applies the limit', async () => {
    mockRequest.mockResolvedValueOnce([1, 2, 3]);
    await expect(f.extractData(f.transformQuery({ limit: 2 }), creds)).resolves.toEqual([1, 2]);
    mockRequest.mockResolvedValueOnce({ stories: [1, 2, 3] });
    await expect(f.extractData(f.transformQuery({ limit: 5 }), creds)).resolves.toEqual([1, 2, 3]);
    mockRequest.mockResolvedValueOnce({});
    await expect(f.extractData(f.transformQuery({}), creds)).resolves.toEqual([]);
  });

  it('errors on an empty response and validates rows', async () => {
    mockRequest.mockResolvedValue(null);
    await expect(f.extractData(f.transformQuery({}), creds)).rejects.toThrow('No data returned from BizToc API');
    const q = f.transformQuery({});
    expect(f.transformData(q, [{ id: '1', title: 't', url: 'u', created: 'c' }])).toHaveLength(1);
    expect(() => f.transformData(q, [{ id: 1, title: 't', url: 'u', created: 'c' }])).toThrow();
  });
});

describe('IMFEconomicDataFetcher', () => {
  const f = new IMFEconomicDataFetcher();
  const payload = { values: { NGDP: { US: { '2019': 1, '2020': 2, '2021': null, '2022': 4 } } } };

  it('requests indicator/country and returns every year by default', async () => {
    mockRequest.mockResolvedValue(payload);
    const rows = await f.extractData(f.transformQuery({ country: 'US', indicator: 'NGDP' }));
    expect(mockRequest.mock.calls[0][0]).toBe('https://www.imf.org/external/datamapper/api/v1/NGDP/US');
    expect(rows.map((r) => r.date)).toEqual(['2019', '2020', '2021', '2022']);
  });

  it('filters the year range inclusively', async () => {
    mockRequest.mockResolvedValue(payload);
    const rows = await f.extractData(f.transformQuery({ country: 'US', indicator: 'NGDP', start_year: 2020, end_year: 2021 }));
    expect(rows.map((r) => r.date)).toEqual(['2020', '2021']);
  });

  it('errors when the payload or the country is missing', async () => {
    mockRequest.mockResolvedValueOnce({});
    await expect(f.extractData(f.transformQuery({ country: 'US', indicator: 'NGDP' }))).rejects.toThrow('No data returned from IMF API');
    mockRequest.mockResolvedValueOnce({ values: { NGDP: {} } });
    await expect(f.extractData(f.transformQuery({ country: 'US', indicator: 'NGDP' }))).rejects.toThrow('No data found for country US');
  });

  it('defaults frequency to annual and validates rows', () => {
    expect(f.transformQuery({ country: 'US', indicator: 'NGDP' }).frequency).toBe('A');
    const q = f.transformQuery({ country: 'US', indicator: 'NGDP' });
    expect(f.transformData(q, [{ date: '2021', value: null, country: 'US', indicator: 'NGDP' }])).toHaveLength(1);
    expect(() => f.transformData(q, [{ date: '2021', value: 'n/a', country: 'US', indicator: 'NGDP' }])).toThrow();
  });
});

describe('TiingoStockPriceFetcher', () => {
  const f = new TiingoStockPriceFetcher();
  const creds = { tiingo_api_key: 'K' };

  it('requires an API key', async () => {
    await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }), {})).rejects.toThrow('Tiingo API key is required');
  });

  it('uses the daily endpoint with date bounds for 1day', async () => {
    mockRequest.mockResolvedValue([]);
    await f.extractData(
      f.transformQuery({ symbol: 'AAPL', start_date: '2024-01-01', end_date: new Date('2024-02-01T00:00:00Z') }),
      creds,
    );
    expect(mockRequest.mock.calls[0][0]).toBe(
      'https://api.tiingo.com/tiingo/daily/AAPL/prices?token=K&startDate=2024-01-01&endDate=2024-02-01',
    );
  });

  it('switches to the IEX endpoint and resamples for intraday intervals', async () => {
    mockRequest.mockResolvedValue([]);
    await f.extractData(f.transformQuery({ symbol: 'AAPL', interval: '5min' }), creds);
    expect(mockRequest.mock.calls[0][0]).toBe('https://api.tiingo.com/tiingo/iex/AAPL/prices?token=K&resampleFreq=5min');
  });

  it('errors when the response is not an array (Tiingo returns an object with detail on failure)', async () => {
    mockRequest.mockResolvedValue({ detail: 'Not found.' });
    await expect(f.extractData(f.transformQuery({ symbol: 'ZZZ' }), creds)).rejects.toThrow('No data returned from Tiingo API');
  });

  it('maps Tiingo field names and strips the time from dates', () => {
    const [row] = f.transformData(f.transformQuery({ symbol: 'AAPL' }), [
      {
        date: '2024-01-02T00:00:00.000Z', open: 1, high: 2, low: 0.5, close: 1.5, volume: 100,
        adjClose: 1.4, adjOpen: 0.9, adjHigh: 1.9, adjLow: 0.4, adjVolume: 90, divCash: 0.1, splitFactor: 2,
      },
    ]);
    expect(row).toEqual({
      date: '2024-01-02', open: 1, high: 2, low: 0.5, close: 1.5, volume: 100,
      adj_close: 1.4, adj_open: 0.9, adj_high: 1.9, adj_low: 0.4, adj_volume: 90, dividend: 0.1, split_factor: 2,
    });
  });

  it('rejects an unsupported interval and rows with missing prices', () => {
    expect(() => f.transformQuery({ symbol: 'A', interval: '2min' as any })).toThrow();
    expect(() => f.transformData(f.transformQuery({ symbol: 'A' }), [{ date: '2024-01-01T00:00:00Z', open: 1 }])).toThrow();
  });
});

describe('EIASeriesFetcher', () => {
  const f = new EIASeriesFetcher();

  it('requires an API key', async () => {
    await expect(f.extractData(f.transformQuery({ series_id: 'S' }), {})).rejects.toThrow('EIA API key is required');
  });

  it('builds the URL with optional bounds and unwraps response.data', async () => {
    mockRequest.mockResolvedValue({ response: { data: [{ period: '2024-01', value: '1' }] } });
    const rows = await f.extractData(
      f.transformQuery({ series_id: 'PET.RWTC.D', start_date: '2024-01-01', end_date: new Date('2024-02-01T00:00:00Z') }),
      { eia_api_key: 'K' },
    );
    expect(rows).toEqual([{ period: '2024-01', value: '1' }]);
    const url = mockRequest.mock.calls[0][0] as string;
    expect(url.startsWith('https://api.eia.gov/v2/seriesid/PET.RWTC.D?')).toBe(true);
    expect(paramsOf(url)).toEqual({ api_key: 'K', series_id: 'PET.RWTC.D', start: '2024-01-01', end: '2024-02-01' });
  });

  it('errors on empty payloads', async () => {
    mockRequest.mockResolvedValue({ response: {} });
    await expect(f.extractData(f.transformQuery({ series_id: 'S' }), { eia_api_key: 'K' })).rejects.toThrow('No data returned from EIA API');
  });

  it('parses string values, keeps null and tags the series id', () => {
    const q = f.transformQuery({ series_id: 'S' });
    expect(f.transformData(q, [{ period: '2024-01', value: '70.5' }, { period: '2024-02', value: null }])).toEqual([
      { date: '2024-01', value: 70.5, series_id: 'S' },
      { date: '2024-02', value: null, series_id: 'S' },
    ]);
  });
});

describe('MultplSP500MultiplesFetcher', () => {
  const f = new MultplSP500MultiplesFetcher();

  it('defaults to the Shiller P/E series', () => {
    expect(f.transformQuery({}).series_name).toBe('shiller_pe_month');
  });

  it('rejects an unknown series name before making any request', async () => {
    await expect(f.extractData(f.transformQuery({ series_name: 'bogus' }))).rejects.toThrow('Invalid series name: bogus');
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('requests the multpl.com page for a known series with a browser User-Agent', async () => {
    mockRequest.mockResolvedValue('<html></html>');
    await f.extractData(f.transformQuery({}));
    const [url, options] = mockRequest.mock.calls[0];
    expect(url).toMatch(/^https:\/\/www\.multpl\.com\/shiller-pe/);
    expect(options.headers['User-Agent']).toContain('Mozilla');
  });

  it('filters by an inclusive date window, and keeps everything when unbounded', () => {
    const rows = [
      { date: '2024-01-01', value: 1, name: 'n' },
      { date: '2024-02-01', value: 2, name: 'n' },
      { date: '2024-03-01', value: 3, name: 'n' },
    ];
    expect(f.transformData(f.transformQuery({}), rows)).toHaveLength(3);
    expect(f.transformData(f.transformQuery({ start_date: '2024-02-01', end_date: '2024-03-01' }), rows).map((r) => r.value)).toEqual([2, 3]);
    expect(f.transformData(f.transformQuery({ start_date: new Date('2024-02-15') }), rows).map((r) => r.value)).toEqual([3]);
    expect(f.transformData(f.transformQuery({ end_date: new Date('2024-01-15') }), rows).map((r) => r.value)).toEqual([1]);
  });
});

describe('TradingEconomicsIndicatorsFetcher', () => {
  const f = new TradingEconomicsIndicatorsFetcher();

  it('requires an API key', async () => {
    await expect(f.extractData(f.transformQuery({ country: 'united states', indicator: 'gdp' }), {})).rejects.toThrow(
      'Trading Economics API key is required',
    );
  });

  it('builds the URL with date bounds', async () => {
    mockRequest.mockResolvedValue([]);
    await f.extractData(
      f.transformQuery({ country: 'united states', indicator: 'gdp', start_date: '2020-01-01', end_date: new Date('2024-01-01T00:00:00Z') }),
      { tradingeconomics_api_key: 'K' },
    );
    expect(mockRequest.mock.calls[0][0]).toBe(
      'https://api.tradingeconomics.com/historical/country/united states/indicator/gdp?c=K&format=json&d1=2020-01-01&d2=2024-01-01',
    );
  });

  it('errors on non-array responses', async () => {
    mockRequest.mockResolvedValue({ message: 'forbidden' });
    await expect(
      f.extractData(f.transformQuery({ country: 'x', indicator: 'y' }), { tradingeconomics_api_key: 'K' }),
    ).rejects.toThrow('No data returned from Trading Economics API');
  });

  it('maps DateTime/Date, Value, Previous and Forecast', () => {
    const q = f.transformQuery({ country: 'united states', indicator: 'gdp' });
    expect(
      f.transformData(q, [
        { DateTime: '2024-01-01T00:00:00', Value: 1, Previous: 0.5, Forecast: 1.2 },
        { Date: '2023-01-01', Value: null },
      ]),
    ).toEqual([
      { date: '2024-01-01T00:00:00', value: 1, country: 'united states', indicator: 'gdp', previous: 0.5, forecast: 1.2 },
      { date: '2023-01-01', value: null, country: 'united states', indicator: 'gdp' },
    ]);
  });
});
