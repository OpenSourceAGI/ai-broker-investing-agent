import { CBOEIndexFetcher } from '../../providers/cboe/models/index';
import { IntrinioStockPriceFetcher } from '../../providers/intrinio/models/stockPrice';
import { StockgridOptionsFlowFetcher } from '../../providers/stockgrid/models/optionsFlow';
import { TradierQuoteFetcher } from '../../providers/tradier/models/quote';
import { YFinanceQuoteFetcher } from '../../providers/yfinance/models/quote';
import { FMPQuoteFetcher } from '../../providers/fmp/models/quote';
import { GovernmentUSDatasetFetcher } from '../../providers/government_us/models/datasets';
import { NasdaqQuoteFetcher } from '../../providers/nasdaq/models/quote';
import { DeribitOptionsFetcher } from '../../providers/deribit/models/options';
import { PolygonStockQuoteFetcher } from '../../providers/polygon/models/stockQuote';
import { FamaFrenchFactorDataFetcher } from '../../providers/famafrench/models/factorData';
import { makeRequest } from '../../utils/http';

jest.mock('../../utils/http', () => ({ makeRequest: jest.fn() }));
const mockRequest = makeRequest as jest.Mock;

beforeEach(() => mockRequest.mockReset());

const paramsOf = (url: string) => Object.fromEntries(new URL(url).searchParams);

describe('CBOEIndexFetcher', () => {
  const f = new CBOEIndexFetcher();

  it('upper-cases the symbol and returns response.data', async () => {
    mockRequest.mockResolvedValue({ data: [{ date: '2024-01-02', close: 13 }] });
    const rows = await f.extractData(f.transformQuery({ symbol: 'vix' }));
    expect(mockRequest.mock.calls[0][0]).toBe('https://cdn.cboe.com/api/global/delayed_quotes/historical/VIX.json');
    expect(rows).toHaveLength(1);
  });

  it('errors without data', async () => {
    mockRequest.mockResolvedValue(null);
    await expect(f.extractData(f.transformQuery({ symbol: 'VIX' }))).rejects.toThrow('No data returned from CBOE API');
    mockRequest.mockResolvedValue({});
    await expect(f.extractData(f.transformQuery({ symbol: 'VIX' }))).rejects.toThrow('No data returned from CBOE API');
  });

  it('filters by an inclusive date window and defaults interval to 1d', () => {
    const rows = [
      { date: '2024-01-01', close: 1 },
      { date: '2024-02-01', close: 2 },
      { date: '2024-03-01', close: 3 },
    ];
    expect(f.transformQuery({ symbol: 'VIX' }).interval).toBe('1d');
    expect(f.transformData(f.transformQuery({ symbol: 'VIX' }), rows)).toHaveLength(3);
    expect(f.transformData(f.transformQuery({ symbol: 'VIX', start_date: '2024-02-01', end_date: '2024-03-01' }), rows).map((r) => r.close)).toEqual([2, 3]);
    expect(f.transformData(f.transformQuery({ symbol: 'VIX', end_date: new Date('2024-01-15') }), rows).map((r) => r.close)).toEqual([1]);
    expect(f.transformData(f.transformQuery({ symbol: 'VIX', start_date: new Date('2024-02-15') }), rows).map((r) => r.close)).toEqual([3]);
  });

  it('rejects rows without a close', () => {
    expect(() => f.transformData(f.transformQuery({ symbol: 'VIX' }), [{ date: '2024-01-01' }])).toThrow();
  });
});

describe('IntrinioStockPriceFetcher', () => {
  const f = new IntrinioStockPriceFetcher();

  it('requires an API key', async () => {
    await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }), {})).rejects.toThrow('Intrinio API key is required');
  });

  it('builds the request with page size and optional bounds', async () => {
    mockRequest.mockResolvedValue({ stock_prices: [] });
    await f.extractData(
      f.transformQuery({ symbol: 'AAPL', limit: 10, start_date: '2024-01-01', end_date: new Date('2024-02-01T00:00:00Z') }),
      { intrinio_api_key: 'K' },
    );
    const url = mockRequest.mock.calls[0][0] as string;
    expect(url.startsWith('https://api-v2.intrinio.com/securities/AAPL/prices?')).toBe(true);
    expect(paramsOf(url)).toEqual({ api_key: 'K', page_size: '10', start_date: '2024-01-01', end_date: '2024-02-01' });
  });

  it('defaults the page size to 100 and errors on missing prices', async () => {
    mockRequest.mockResolvedValueOnce({ stock_prices: [{ a: 1 }] });
    await f.extractData(f.transformQuery({ symbol: 'AAPL' }), { intrinio_api_key: 'K' });
    expect(paramsOf(mockRequest.mock.calls[0][0]).page_size).toBe('100');
    mockRequest.mockResolvedValueOnce({});
    await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }), { intrinio_api_key: 'K' })).rejects.toThrow('No data returned from Intrinio API');
  });

  it('maps prices and rejects incomplete rows', () => {
    const q = f.transformQuery({ symbol: 'AAPL' });
    expect(f.transformData(q, [{ date: 'd', open: 1, high: 2, low: 0.5, close: 1.5, volume: 9, adj_close: 1.4 }])).toEqual([
      { date: 'd', open: 1, high: 2, low: 0.5, close: 1.5, volume: 9, adj_close: 1.4 },
    ]);
    expect(() => f.transformData(q, [{ date: 'd', open: 1 }])).toThrow();
  });
});

describe('StockgridOptionsFlowFetcher', () => {
  const f = new StockgridOptionsFlowFetcher();
  const creds = { stockgrid_api_key: 'K' };

  it('requires an API key', async () => {
    await expect(f.extractData(f.transformQuery({}), {})).rejects.toThrow('Stockgrid API key is required');
  });

  it('adds symbol and min_premium only when set', async () => {
    mockRequest.mockResolvedValue([]);
    await f.extractData(f.transformQuery({}), creds);
    expect(mockRequest.mock.calls[0][0]).toBe('https://api.stockgrid.io/optionsflow?apikey=K&limit=100');
    await f.extractData(f.transformQuery({ symbol: 'TSLA', min_premium: 50000, limit: 5 }), creds);
    expect(mockRequest.mock.calls[1][0]).toBe('https://api.stockgrid.io/optionsflow?apikey=K&limit=5&symbol=TSLA&min_premium=50000');
  });

  it('errors on non-array payloads', async () => {
    mockRequest.mockResolvedValue({ error: 'x' });
    await expect(f.extractData(f.transformQuery({}), creds)).rejects.toThrow('No data returned from Stockgrid API');
  });

  it('accepts either timestamp/time and option_type/type field names', () => {
    const base = { symbol: 'TSLA', strike: 200, expiration: '2024-06-21', premium: 1000, volume: 10 };
    const q = f.transformQuery({});
    const [a, b] = f.transformData(q, [
      { ...base, timestamp: 't1', option_type: 'call', sentiment: 'bullish' },
      { ...base, time: 't2', type: 'put' },
    ]);
    expect(a).toMatchObject({ timestamp: 't1', option_type: 'call', sentiment: 'bullish' });
    expect(b).toMatchObject({ timestamp: 't2', option_type: 'put' });
    expect(() => f.transformData(q, [{ ...base, option_type: 'call' }])).toThrow();
  });
});

describe('TradierQuoteFetcher', () => {
  const f = new TradierQuoteFetcher();

  it('requires an API key', async () => {
    await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }), {})).rejects.toThrow('Tradier API key is required');
  });

  it('sends a Bearer token and normalizes a single quote object into an array', async () => {
    mockRequest.mockResolvedValueOnce({ quotes: { quote: { symbol: 'AAPL', last: 1 } } });
    await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }), { tradier_api_key: 'K' })).resolves.toEqual([{ symbol: 'AAPL', last: 1 }]);
    const [url, options] = mockRequest.mock.calls[0];
    expect(url).toBe('https://api.tradier.com/v1/markets/quotes?symbols=AAPL');
    expect(options.headers).toEqual({ Authorization: 'Bearer K', Accept: 'application/json' });

    mockRequest.mockResolvedValueOnce({ quotes: { quote: [{ symbol: 'A' }, { symbol: 'B' }] } });
    await expect(f.extractData(f.transformQuery({ symbol: 'A,B' }), { tradier_api_key: 'K' })).resolves.toHaveLength(2);
  });

  it('errors when Tradier returns no quotes (e.g. unknown symbol)', async () => {
    mockRequest.mockResolvedValue({ quotes: { unmatched_symbols: { symbol: 'ZZZ' } } });
    await expect(f.extractData(f.transformQuery({ symbol: 'ZZZ' }), { tradier_api_key: 'K' })).rejects.toThrow('No data returned from Tradier API');
  });

  it('maps bidsize/asksize and requires a last price', () => {
    const q = f.transformQuery({ symbol: 'AAPL' });
    expect(f.transformData(q, [{ symbol: 'AAPL', last: 10, bid: 9.9, ask: 10.1, bidsize: 3, asksize: 4, change_percentage: 1.2 }])[0]).toMatchObject({
      last: 10, bid_size: 3, ask_size: 4, change_percentage: 1.2,
    });
    expect(() => f.transformData(q, [{ symbol: 'AAPL' }])).toThrow();
  });
});

describe('YFinanceQuoteFetcher', () => {
  const f = new YFinanceQuoteFetcher();

  it('trims the comma-separated symbols and sends a browser User-Agent', async () => {
    mockRequest.mockResolvedValue({ quoteResponse: { result: [] } });
    await f.extractData(f.transformQuery({ symbol: 'AAPL , MSFT,  GOOG' }));
    const [url, options] = mockRequest.mock.calls[0];
    expect(url).toBe('https://query2.finance.yahoo.com/v7/finance/quote?symbols=AAPL,MSFT,GOOG');
    expect(options.headers['User-Agent']).toContain('Mozilla');
  });

  it('errors when the response has no result', async () => {
    mockRequest.mockResolvedValue({ quoteResponse: {} });
    await expect(f.extractData(f.transformQuery({ symbol: 'A' }))).rejects.toThrow('No data returned from Yahoo Finance API');
  });

  it('maps Yahoo field names with long/short name and trailing/forward PE fallbacks', () => {
    const q = f.transformQuery({ symbol: 'AAPL' });
    const [a, b] = f.transformData(q, [
      {
        symbol: 'AAPL', longName: 'Apple Inc.', shortName: 'Apple', regularMarketPrice: 190, regularMarketChange: 1,
        regularMarketChangePercent: 0.5, regularMarketVolume: 10, marketCap: 3e12, trailingPE: 30, forwardPE: 28,
        dividendYield: 0.005, fiftyTwoWeekHigh: 200, fiftyTwoWeekLow: 120, averageDailyVolume3Month: 9,
        regularMarketOpen: 189, regularMarketPreviousClose: 189, regularMarketDayHigh: 191, regularMarketDayLow: 188,
      },
      { symbol: 'X', shortName: 'X Corp', regularMarketPrice: 1, forwardPE: 12 },
    ]);
    expect(a).toMatchObject({ name: 'Apple Inc.', price: 190, percent_change: 0.5, pe_ratio: 30, week_52_high: 200, previous_close: 189, day_low: 188 });
    expect(b).toMatchObject({ name: 'X Corp', pe_ratio: 12 });
    expect(() => f.transformData(q, [{ symbol: 'X' }])).toThrow();
  });
});

describe('FMPQuoteFetcher', () => {
  const f = new FMPQuoteFetcher();

  it('requires an API key', async () => {
    await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }), {})).rejects.toThrow('FMP API key is required');
  });

  it('requests the quote and rejects empty or non-array responses', async () => {
    mockRequest.mockResolvedValueOnce([{ symbol: 'AAPL' }]);
    await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }), { fmp_api_key: 'K' })).resolves.toHaveLength(1);
    expect(mockRequest.mock.calls[0][0]).toBe('https://financialmodelingprep.com/api/v3/quote/AAPL?apikey=K');
    for (const bad of [[], { 'Error Message': 'Limit Reach' }]) {
      mockRequest.mockResolvedValueOnce(bad);
      await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }), { fmp_api_key: 'K' })).rejects.toThrow('No data returned from FMP API');
    }
  });

  it('maps changesPercentage, avgVolume and others', () => {
    const [row] = f.transformData(f.transformQuery({ symbol: 'AAPL' }), [
      { symbol: 'AAPL', price: 190, changesPercentage: 1.1, avgVolume: 5, marketCap: 3e12, pe: 30, eps: 6, sharesOutstanding: 15e9, timestamp: 1700000000 },
    ]);
    expect(row).toMatchObject({ percent_change: 1.1, avg_volume: 5, market_cap: 3e12, pe_ratio: 30, eps: 6, shares_outstanding: 15e9 });
  });
});

describe('GovernmentUSDatasetFetcher', () => {
  const f = new GovernmentUSDatasetFetcher();

  it('wraps the package_show result in an array', async () => {
    mockRequest.mockResolvedValue({ success: true, result: { title: 'T' } });
    await expect(f.extractData(f.transformQuery({ dataset_id: 'abc' }))).resolves.toEqual([{ title: 'T' }]);
    expect(mockRequest.mock.calls[0][0]).toBe('https://catalog.data.gov/api/3/action/package_show?id=abc');
  });

  it('errors when the call is unsuccessful or has no result', async () => {
    mockRequest.mockResolvedValueOnce({ success: false });
    await expect(f.extractData(f.transformQuery({ dataset_id: 'abc' }))).rejects.toThrow('No data returned from Data.gov API');
    mockRequest.mockResolvedValueOnce({ success: true });
    await expect(f.extractData(f.transformQuery({ dataset_id: 'abc' }))).rejects.toThrow('No data returned from Data.gov API');
  });

  it('maps CKAN fields and tolerates missing organization and tags', () => {
    const q = f.transformQuery({ dataset_id: 'abc' });
    const [full, bare] = f.transformData(q, [
      { title: 'T', notes: 'N', metadata_modified: 'm', organization: { title: 'Org' }, tags: [{ name: 'a' }, { name: 'b' }], resources: [{ url: 'u' }] },
      { title: 'Bare' },
    ]);
    expect(full).toEqual({ title: 'T', description: 'N', modified: 'm', publisher: 'Org', keyword: ['a', 'b'], distribution: [{ url: 'u' }] });
    expect(bare).toEqual({ title: 'Bare' });
  });
});

describe('NasdaqQuoteFetcher', () => {
  const f = new NasdaqQuoteFetcher();

  it('requests the quote page with headers and wraps data', async () => {
    mockRequest.mockResolvedValue({ data: { companyName: 'Apple' } });
    await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }))).resolves.toEqual([{ companyName: 'Apple' }]);
    const [url, options] = mockRequest.mock.calls[0];
    expect(url).toBe('https://api.nasdaq.com/api/quote/AAPL/info?assetclass=stocks');
    expect(options.headers.Accept).toBe('application/json');
  });

  it('errors without data', async () => {
    mockRequest.mockResolvedValue({ data: null });
    await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }))).rejects.toThrow('No data returned from NASDAQ API');
  });

  it('parses currency, percent and thousands-separated strings', () => {
    const [row] = f.transformData(f.transformQuery({ symbol: 'BRK.A' }), [
      {
        companyName: 'Berkshire',
        primaryData: { lastSalePrice: '$1,234.50', netChange: '-2.5', percentageChange: '-0.20%', lastTradeTimestamp: 'ts' },
        keyStats: { High: { value: '$1,250.00' }, Low: { value: '$1,200.25' }, Volume: { value: '1,234,567' } },
      },
    ]);
    expect(row).toEqual({
      symbol: 'BRK.A', name: 'Berkshire', last_price: 1234.5, change: -2.5, percent_change: -0.2,
      high: 1250, low: 1200.25, volume: 1234567, timestamp: 'ts',
    });
  });

  it('falls back to zeros when the fields are absent', () => {
    expect(f.transformData(f.transformQuery({ symbol: 'X' }), [{}])[0]).toMatchObject({ last_price: 0, change: 0, high: 0, low: 0, volume: 0 });
  });

  it('rejects unparsable prices such as "N/A"', () => {
    expect(() => f.transformData(f.transformQuery({ symbol: 'X' }), [{ primaryData: { lastSalePrice: 'N/A' } }])).toThrow();
  });
});

describe('DeribitOptionsFetcher', () => {
  const f = new DeribitOptionsFetcher();

  it('defaults to non-expired BTC options', async () => {
    mockRequest.mockResolvedValue({ result: [] });
    await f.extractData(f.transformQuery({}));
    expect(mockRequest.mock.calls[0][0]).toBe(
      'https://www.deribit.com/api/v2/public/get_instruments?currency=BTC&kind=option&expired=false',
    );
  });

  it('passes through currency, kind and expired and validates the enums', async () => {
    mockRequest.mockResolvedValue({ result: [{ a: 1 }] });
    await expect(f.extractData(f.transformQuery({ currency: 'ETH', kind: 'future', expired: true }))).resolves.toEqual([{ a: 1 }]);
    expect(mockRequest.mock.calls[0][0]).toContain('currency=ETH&kind=future&expired=true');
    expect(() => f.transformQuery({ currency: 'SOL' as any })).toThrow();
  });

  it('errors without a result and validates instrument rows', () => {
    const row = {
      instrument_name: 'BTC-1JAN25-100000-C', creation_timestamp: 1, expiration_timestamp: 2, strike: 100000,
      option_type: 'call', settlement_period: 'month', is_active: true, tick_size: 0.0005, min_trade_amount: 0.1,
    };
    expect(f.transformData(f.transformQuery({}), [row])).toEqual([row]);
    expect(() => f.transformData(f.transformQuery({}), [{ ...row, is_active: 'yes' }])).toThrow();
  });

  it('rejects an empty response', async () => {
    mockRequest.mockResolvedValue({ error: { code: 1 } });
    await expect(f.extractData(f.transformQuery({}))).rejects.toThrow('No data returned from Deribit API');
  });
});

describe('PolygonStockQuoteFetcher', () => {
  const f = new PolygonStockQuoteFetcher();

  it('requires an API key', async () => {
    await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }), {})).rejects.toThrow('Polygon API key is required');
  });

  it('wraps results of an OK response and rejects other statuses', async () => {
    mockRequest.mockResolvedValueOnce({ status: 'OK', results: { p: 1 } });
    await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }), { polygon_api_key: 'K' })).resolves.toEqual([{ p: 1 }]);
    expect(mockRequest.mock.calls[0][0]).toBe('https://api.polygon.io/v2/last/trade/AAPL?apiKey=K');
    mockRequest.mockResolvedValueOnce({ status: 'ERROR' });
    await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }), { polygon_api_key: 'K' })).rejects.toThrow('No data returned from Polygon API');
    mockRequest.mockResolvedValueOnce({ status: 'OK' });
    await expect(f.extractData(f.transformQuery({ symbol: 'AAPL' }), { polygon_api_key: 'K' })).rejects.toThrow('No data returned from Polygon API');
  });

  it('maps trade fields and uses the requested symbol', () => {
    const q = f.transformQuery({ symbol: 'AAPL' });
    expect(f.transformData(q, [{ p: 190.5, s: 100, t: 1700000000000 }])[0]).toMatchObject({
      symbol: 'AAPL', last_price: 190.5, last_size: 100, timestamp: 1700000000000,
    });
    expect(f.transformData(q, [{ price: 10, size: 5, timestamp: 1 }])[0]).toMatchObject({ last_price: 10, last_size: 5, timestamp: 1 });
    expect(() => f.transformData(q, [{ p: 1 }])).toThrow();
  });
});

describe('FamaFrenchFactorDataFetcher', () => {
  const f = new FamaFrenchFactorDataFetcher();
  const rows = [
    { date: '2024-01', mkt_rf: 1 },
    { date: '2024-02', mkt_rf: 2 },
    { date: '2024-03', mkt_rf: 3 },
  ];

  it('has sensible defaults', () => {
    expect(f.transformQuery({})).toMatchObject({ factor: 'F-F_Research_Data_Factors', frequency: 'monthly' });
    expect(() => f.transformQuery({ frequency: 'weekly' as any })).toThrow();
  });

  it('filters the date window', () => {
    expect(f.transformData(f.transformQuery({}), rows)).toHaveLength(3);
    expect(f.transformData(f.transformQuery({ start_date: '2024-02-01', end_date: '2024-03-31' }), rows).map((r) => r.mkt_rf)).toEqual([2, 3]);
    expect(f.transformData(f.transformQuery({ end_date: new Date('2024-01-31') }), rows).map((r) => r.mkt_rf)).toEqual([1]);
    expect(f.transformData(f.transformQuery({ start_date: new Date('2024-03-01') }), rows).map((r) => r.mkt_rf)).toEqual([3]);
  });
});
