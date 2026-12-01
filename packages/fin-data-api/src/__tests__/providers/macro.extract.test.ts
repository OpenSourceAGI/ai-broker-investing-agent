import { BLSSeriesFetcher } from '../../providers/bls/models/series';
import { SECFilingsFetcher } from '../../providers/sec/models/filings';
import { ECBExchangeRatesFetcher } from '../../providers/ecb/models/exchangeRates';
import { OECDEconomicDataFetcher } from '../../providers/oecd/models/economicData';
import { EconDBEconomicDataFetcher } from '../../providers/econdb/models/economicData';
import { FREDSeriesFetcher } from '../../providers/fred/models/series';
import { makeRequest } from '../../utils/http';

jest.mock('../../utils/http', () => ({ makeRequest: jest.fn() }));
const mockRequest = makeRequest as jest.Mock;

beforeEach(() => mockRequest.mockReset());

const sdmx = (obs: Record<string, unknown[]>, ids: string[]) => ({
  dataSets: [{ series: { '0:0:0': { observations: obs } } }],
  structure: { dimensions: { observation: [{ values: ids.map((id) => ({ id })) }] } },
});

describe('BLSSeriesFetcher', () => {
  const f = new BLSSeriesFetcher();

  it('POSTs the series with year bounds and optional registration key', async () => {
    mockRequest.mockResolvedValue({ status: 'REQUEST_SUCCEEDED', Results: { series: [{ data: [{ year: '2024' }] }] } });
    const q = f.transformQuery({ series_id: 'CUUR0000SA0', start_date: '2020-05', end_date: '2024' });
    const data = await f.extractData(q, { bls_api_key: 'K' });
    expect(data).toEqual([{ year: '2024' }]);
    const [url, options] = mockRequest.mock.calls[0];
    expect(url).toBe('https://api.bls.gov/publicAPI/v2/timeseries/data/');
    expect(options.method).toBe('POST');
    expect(options.data).toEqual({
      seriesid: ['CUUR0000SA0'],
      calculations: false,
      annualaverage: false,
      aspects: false,
      startyear: '2020',
      endyear: '2024',
      registrationkey: 'K',
    });
  });

  it('omits year bounds and key when not provided', async () => {
    mockRequest.mockResolvedValue({ status: 'REQUEST_SUCCEEDED', Results: { series: [{ data: [] }] } });
    await f.extractData(f.transformQuery({ series_id: 'X' }));
    const body = mockRequest.mock.calls[0][1].data;
    expect(body).not.toHaveProperty('startyear');
    expect(body).not.toHaveProperty('endyear');
    expect(body).not.toHaveProperty('registrationkey');
  });

  it('surfaces API errors and empty results', async () => {
    const q = f.transformQuery({ series_id: 'X' });
    mockRequest.mockResolvedValueOnce({ status: 'REQUEST_NOT_PROCESSED', message: 'quota' });
    await expect(f.extractData(q)).rejects.toThrow('BLS API error: quota');
    mockRequest.mockResolvedValueOnce({ status: 'REQUEST_NOT_PROCESSED' });
    await expect(f.extractData(q)).rejects.toThrow('BLS API error: Unknown error');
    mockRequest.mockResolvedValueOnce({ status: 'REQUEST_SUCCEEDED', Results: { series: [] } });
    await expect(f.extractData(q)).rejects.toThrow('No data returned from BLS API');
  });

  it('converts monthly, quarterly and annual periods to dates', () => {
    const q = f.transformQuery({ series_id: 'S' });
    const out = f.transformData(q, [
      { year: '2024', period: 'M03', value: '1.5', periodName: 'March', latest: 'true' },
      { year: '2024', period: 'M12', value: '2' },
      { year: '2023', period: 'Q03', value: '3' },
      { year: '2023', period: 'Q01', value: '4' },
      { year: '2022', period: 'A01', value: '5' },
    ]);
    expect(out.map((r) => r.date)).toEqual(['2024-03', '2024-12', '2023-07', '2023-01', '2022']);
    expect(out[0]).toMatchObject({ value: 1.5, series_id: 'S', period_name: 'March', latest: true });
    expect(out[1].latest).toBe(false);
  });

  it('rejects non-numeric values', () => {
    expect(() => f.transformData(f.transformQuery({ series_id: 'S' }), [{ year: '2024', period: 'M01', value: '-' }])).toThrow();
  });
});

describe('SECFilingsFetcher', () => {
  const f = new SECFilingsFetcher();
  const recent = {
    filingDate: ['2024-03-01', '2024-02-01', '2024-01-01'],
    acceptanceDateTime: ['a', 'b', 'c'],
    form: ['10-K', '8-K', '10-K'],
    primaryDocument: ['d1', 'd2', 'd3'],
    primaryDocDescription: ['r1', 'r2', 'r3'],
  };

  it('requires a symbol or a CIK', () => {
    expect(() => f.transformQuery({})).toThrow('Either symbol or CIK is required');
    expect(() => f.transformQuery({ cik: '1' })).not.toThrow();
  });

  it('resolves a symbol to a zero-padded CIK case-insensitively, then lists filings', async () => {
    mockRequest
      .mockResolvedValueOnce({ 0: { ticker: 'MSFT', cik_str: 789019 }, 1: { ticker: 'AAPL', cik_str: 320193 } })
      .mockResolvedValueOnce({ filings: { recent } });
    const rows = await f.extractData(f.transformQuery({ symbol: 'aapl' }));
    expect(mockRequest.mock.calls[0][0]).toBe('https://www.sec.gov/files/company_tickers.json');
    expect(mockRequest.mock.calls[1][0]).toBe('https://data.sec.gov/submissions/CIK0000320193.json');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ cik: '0000320193', symbol: 'aapl', form_type: '10-K', filing_date: '2024-03-01' });
    expect(rows[0].filing_url).toContain('CIK=0000320193&type=10-K');
  });

  it('fails clearly when the symbol is unknown', async () => {
    mockRequest.mockResolvedValueOnce({ 0: { ticker: 'MSFT', cik_str: 1 } });
    await expect(f.extractData(f.transformQuery({ symbol: 'NOPE' }))).rejects.toThrow('CIK not found for symbol: NOPE');
  });

  it('uses a provided CIK directly, filters by form type and honors the limit', async () => {
    mockRequest.mockResolvedValue({ filings: { recent } });
    const only8k = await f.extractData(f.transformQuery({ cik: '0000000001', form_type: '8-K' }));
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(only8k.map((r) => r.form_type)).toEqual(['8-K']);

    const limited = await f.extractData(f.transformQuery({ cik: '0000000001', limit: 2 }));
    expect(limited.map((r) => r.filing_date)).toEqual(['2024-03-01', '2024-02-01']);
  });

  it('errors when there are no recent filings', async () => {
    mockRequest.mockResolvedValue({ filings: {} });
    await expect(f.extractData(f.transformQuery({ cik: '1' }))).rejects.toThrow('No filings found');
  });

  it('validates transformed rows', () => {
    const q = f.transformQuery({ cik: '1' });
    expect(f.transformData(q, [{ filing_date: 'd', cik: '1', form_type: '10-K', filing_url: 'u' }])).toHaveLength(1);
    expect(() => f.transformData(q, [{ filing_date: 'd' }])).toThrow();
  });
});

describe('ECBExchangeRatesFetcher', () => {
  const f = new ECBExchangeRatesFetcher();

  it('defaults to USD and builds the SDMX key without a query string', async () => {
    mockRequest.mockResolvedValue(sdmx({ '0': ['1.08'] }, ['2024-01-02']));
    const rows = await f.extractData(f.transformQuery({}));
    expect(mockRequest.mock.calls[0][0]).toBe('https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A');
    expect(rows).toEqual([{ date: '2024-01-02', rate: 1.08, currency: 'USD' }]);
  });

  it('adds period bounds from strings and Dates, and maps observation indexes to dates', async () => {
    mockRequest.mockResolvedValue(sdmx({ '1': ['0.9'], '0': ['0.8'] }, ['2024-01-02', '2024-01-03']));
    const rows = await f.extractData(
      f.transformQuery({ currency: 'GBP', start_date: '2024-01-01', end_date: new Date('2024-02-01T00:00:00Z') }),
    );
    expect(mockRequest.mock.calls[0][0]).toMatch(/D\.GBP\.EUR\.SP00\.A\?startPeriod=2024-01-01&endPeriod=2024-02-01$/);
    expect(rows).toEqual([
      { date: '2024-01-02', rate: 0.8, currency: 'GBP' },
      { date: '2024-01-03', rate: 0.9, currency: 'GBP' },
    ]);
  });

  it('errors on an empty payload and validates rows', async () => {
    mockRequest.mockResolvedValue({ dataSets: [{}] });
    await expect(f.extractData(f.transformQuery({}))).rejects.toThrow('No data returned from ECB API');
    expect(() => f.transformData(f.transformQuery({}), [{ date: 'd', rate: 'x', currency: 'USD' }])).toThrow();
    expect(f.transformData(f.transformQuery({}), [{ date: 'd', rate: 1, currency: 'USD' }])).toHaveLength(1);
  });
});

describe('OECDEconomicDataFetcher', () => {
  const f = new OECDEconomicDataFetcher();

  it('builds the URL with optional time bounds and returns series rows', async () => {
    mockRequest.mockResolvedValue(sdmx({ '0': [1.5], '1': [null] }, ['2023', '2024']));
    const rows = await f.extractData(
      f.transformQuery({ country: 'USA', indicator: 'CLI', start_date: '2023', end_date: new Date('2024-12-31T00:00:00Z') }),
    );
    expect(mockRequest.mock.calls[0][0]).toBe('https://stats.oecd.org/sdmx-json/data/CLI/USA?startTime=2023&endTime=2024-12-31');
    expect(rows).toEqual([
      { date: '2023', value: 1.5, country: 'USA', indicator: 'CLI' },
      { date: '2024', value: null, country: 'USA', indicator: 'CLI' },
    ]);
  });

  it('omits the query string when no dates are given, errors on empty data', async () => {
    mockRequest.mockResolvedValueOnce(sdmx({ '0': [1] }, ['2023']));
    await f.extractData(f.transformQuery({ country: 'USA', indicator: 'CLI' }));
    expect(mockRequest.mock.calls[0][0]).toBe('https://stats.oecd.org/sdmx-json/data/CLI/USA');
    mockRequest.mockResolvedValueOnce({});
    await expect(f.extractData(f.transformQuery({ country: 'USA', indicator: 'CLI' }))).rejects.toThrow('No data returned from OECD API');
  });

  it('validates rows and the frequency enum', () => {
    expect(() => f.transformQuery({ country: 'USA', indicator: 'CLI', frequency: 'X' as any })).toThrow();
    const q = f.transformQuery({ country: 'USA', indicator: 'CLI' });
    expect(() => f.transformData(q, [{ date: 'd', value: 'NaN', country: 'USA', indicator: 'CLI' }])).toThrow();
    expect(f.transformData(q, [{ date: 'd', value: null, country: 'USA', indicator: 'CLI' }])).toHaveLength(1);
  });
});

describe('EconDBEconomicDataFetcher', () => {
  const f = new EconDBEconomicDataFetcher();

  it('builds the URL with key, bounds and transform', async () => {
    mockRequest.mockResolvedValue({ data: { dates: ['2024-01-01', '2024-02-01'], values: [1, null] } });
    const rows = await f.extractData(
      f.transformQuery({ ticker: 'RGDPUS', start_date: '2020-01-01', end_date: new Date('2024-06-01T00:00:00Z'), transform: 'pch' }),
      { econdb_api_key: 'K' },
    );
    expect(mockRequest.mock.calls[0][0]).toBe(
      'https://www.econdb.com/api/series/RGDPUS/?format=json&api_key=K&from=2020-01-01&to=2024-06-01&transform=pch',
    );
    expect(rows).toEqual([
      { date: '2024-01-01', value: 1, ticker: 'RGDPUS' },
      { date: '2024-02-01', value: null, ticker: 'RGDPUS' },
    ]);
  });

  it('keeps the minimal URL without options and errors on missing data', async () => {
    mockRequest.mockResolvedValueOnce({ data: { dates: [], values: [] } });
    await expect(f.extractData(f.transformQuery({ ticker: 'T' }))).resolves.toEqual([]);
    expect(mockRequest.mock.calls[0][0]).toBe('https://www.econdb.com/api/series/T/?format=json');
    mockRequest.mockResolvedValueOnce({});
    await expect(f.extractData(f.transformQuery({ ticker: 'T' }))).rejects.toThrow('No data returned from EconDB API');
  });

  it('rejects an invalid transform and validates rows', () => {
    expect(() => f.transformQuery({ ticker: 'T', transform: 'nope' as any })).toThrow();
    expect(() => f.transformData(f.transformQuery({ ticker: 'T' }), [{ date: 'd', value: 'x', ticker: 'T' }])).toThrow();
  });
});

describe('FREDSeriesFetcher', () => {
  const f = new FREDSeriesFetcher();

  it('requires an API key', async () => {
    await expect(f.extractData(f.transformQuery({ series_id: 'GDP' }), {})).rejects.toThrow('FRED API key is required');
    await expect(f.extractData(f.transformQuery({ series_id: 'GDP' }))).rejects.toThrow('FRED API key is required');
  });

  it('sends only the provided options as query parameters', async () => {
    mockRequest.mockResolvedValue({ observations: [{ date: '2024-01-01', value: '1' }] });
    const rows = await f.extractData(
      f.transformQuery({
        series_id: 'GDP',
        start_date: '2020-01-01',
        end_date: new Date('2024-01-01T00:00:00Z'),
        frequency: 'q',
        transform: 'pch',
      }),
      { fred_api_key: 'K' },
    );
    expect(rows).toHaveLength(1);
    const params = new URL(mockRequest.mock.calls[0][0]).searchParams;
    expect(Object.fromEntries(params)).toEqual({
      series_id: 'GDP',
      api_key: 'K',
      file_type: 'json',
      observation_start: '2020-01-01',
      observation_end: '2024-01-01',
      frequency: 'q',
      aggregation_method: 'avg',
      units: 'pch',
    });
  });

  it('errors when the response has no observations', async () => {
    mockRequest.mockResolvedValue({ error_message: 'Bad Request' });
    await expect(f.extractData(f.transformQuery({ series_id: 'GDP' }), { fred_api_key: 'K' })).rejects.toThrow(
      'No data returned from FRED API',
    );
  });

  it('maps FRED "." missing markers to null and parses numbers', () => {
    const q = f.transformQuery({ series_id: 'GDP' });
    expect(
      f.transformData(q, [
        { date: '2024-01-01', value: '.' },
        { date: '2024-02-01', value: '3.25' },
      ]),
    ).toEqual([
      { date: '2024-01-01', value: null },
      { date: '2024-02-01', value: 3.25 },
    ]);
  });
});
