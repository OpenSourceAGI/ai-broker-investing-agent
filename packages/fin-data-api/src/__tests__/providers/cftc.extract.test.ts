import { CftcCotFetcher } from '../../providers/cftc/models/cot';
import { makeRequest } from '../../utils/http';

jest.mock('../../utils/http', () => ({ makeRequest: jest.fn() }));
const mockRequest = makeRequest as jest.Mock;

const fetcher = new CftcCotFetcher();

beforeEach(() => {
  mockRequest.mockReset();
  mockRequest.mockResolvedValue([{ id: 1 }]);
});

afterEach(() => jest.useRealTimers());

const lastUrl = () => mockRequest.mock.calls[0][0] as string;

describe('CftcCotFetcher.extractData', () => {
  it('requests the legacy combined dataset by default, from the most recent Tuesday', async () => {
    // Friday 2024-05-10 -> most recent Tuesday is 2024-05-07
    jest.useFakeTimers().setSystemTime(new Date(2024, 4, 10, 12));
    await fetcher.extractData(fetcher.transformQuery({ id: 'corn' }));
    const url = lastUrl();
    expect(url).toContain('/resource/jun7-fc8e.json');
    expect(url).toContain("Report_Date_as_YYYY_MM_DD between '2024-05-07' AND '2024-12-31'");
    expect(url).toContain("UPPER(contract_market_name) like UPPER('%corn%')");
    expect(url.endsWith('&$order=Report_Date_as_YYYY_MM_DD ASC')).toBe(true);
  });

  it.each([
    [new Date(2024, 4, 12, 12), '2024-05-07'], // Sunday -> 5 days back
    [new Date(2024, 4, 13, 12), '2024-05-07'], // Monday -> 6 days back
    [new Date(2024, 4, 14, 12), '2024-05-14'], // Tuesday -> today
  ])('picks the most recent Tuesday for %s', async (now, expected) => {
    jest.useFakeTimers().setSystemTime(now);
    await fetcher.extractData(fetcher.transformQuery({ id: 'gold' }));
    expect(lastUrl()).toContain(`between '${expected}'`);
  });

  it('starts from 1995 for numeric contract codes', async () => {
    await fetcher.extractData(fetcher.transformQuery({ id: '001602' }));
    const url = lastUrl();
    expect(url).toContain("between '1995-01-01'");
    expect(url).toContain("like UPPER('001602')");
  });

  it('treats id "500" as a non-historical code (recent Tuesday)', async () => {
    jest.useFakeTimers().setSystemTime(new Date(2024, 4, 10, 12));
    await fetcher.extractData(fetcher.transformQuery({ id: '500' }));
    expect(lastUrl()).toContain("between '2024-05-07'");
  });

  it('uses explicit string and Date bounds', async () => {
    await fetcher.extractData(fetcher.transformQuery({ id: 'all', start_date: '2020-01-01', end_date: new Date(2020, 11, 31) }));
    expect(lastUrl()).toContain("between '2020-01-01' AND '2020-12-31'");
    mockRequest.mockClear();
    await fetcher.extractData(fetcher.transformQuery({ id: 'all', start_date: new Date(2019, 0, 2), end_date: '2019-06-30' }));
    expect(lastUrl()).toContain("between '2019-01-02' AND '2019-06-30'");
  });

  it('omits the id filter for "all"', async () => {
    await fetcher.extractData(fetcher.transformQuery({ id: 'all' }));
    expect(lastUrl()).not.toContain('UPPER(');
  });

  it('escapes + and & in ids', async () => {
    await fetcher.extractData(fetcher.transformQuery({ id: 'S&P+X' }));
    expect(lastUrl()).toContain("UPPER('%S%26P%2BX%')");
  });

  it.each([
    [{}, 'jun7-fc8e'],
    [{ futures_only: true }, '6dca-aqww'],
    [{ report_type: 'disaggregated' }, 'kh3c-gbw2'],
    [{ report_type: 'disaggregated', futures_only: true }, '72hh-3qpy'],
    [{ report_type: 'financial' }, 'yw9f-hn96'],
    [{ report_type: 'financial', futures_only: true }, 'gpe5-46if'],
    [{ report_type: 'supplemental' }, '4zgm-a668'],
    [{ report_type: 'supplemental', futures_only: true }, '4zgm-a668'],
  ])('selects the dataset for %j', async (params, dataset) => {
    await fetcher.extractData(fetcher.transformQuery({ id: 'all', ...params } as any));
    expect(lastUrl()).toContain(`/resource/${dataset}.json`);
  });

  it('appends the app token when provided', async () => {
    await fetcher.extractData(fetcher.transformQuery({ id: 'all' }), { cftc_app_token: 'TOK' });
    expect(lastUrl().endsWith('&$$app_token=TOK')).toBe(true);
  });

  it('wraps an empty response as "No data found"', async () => {
    mockRequest.mockResolvedValue([]);
    await expect(fetcher.extractData(fetcher.transformQuery({ id: '%corn%' }))).rejects.toThrow(
      'Failed to fetch CFTC data: Error: No data found for corn.',
    );
  });

  it('wraps network errors', async () => {
    mockRequest.mockRejectedValue(new Error('timeout'));
    await expect(fetcher.extractData(fetcher.transformQuery({}))).rejects.toThrow(
      'Failed to fetch CFTC data: Error: timeout',
    );
  });

  it('rejects an invalid report type at the schema level', () => {
    expect(() => fetcher.transformQuery({ report_type: 'weekly' as any })).toThrow();
  });
});

describe('CftcCotFetcher.transformData', () => {
  const query = fetcher.transformQuery({});
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
  afterEach(() => jest.restoreAllMocks());

  it('maps a realistic Socrata row to the data schema', () => {
    const [row] = fetcher.transformData(query, [
      {
        report_date_as_yyyy_mm_dd: '2024-05-07T00:00:00.000',
        yyyy_report_week_ww: '2024 Report Week 19',
        commodity_group_name: 'AGRICULTURE',
        commodity_name: 'CORN',
        commodity_subgroup_name: 'GRAINS',
        market_and_exchange_names: 'CORN - CHICAGO BOARD OF TRADE',
        cftc_contract_market_code: '002602',
        open_interest_all: '1500000',
      },
    ]);
    expect(row).toMatchObject({
      date: '2024-05-07',
      report_week: '2024 Report Week 19',
      commodity_group: 'AGRICULTURE',
      commodity: 'CORN',
      commodity_subgroup: 'GRAINS',
      market_and_exchange_names: 'CORN - CHICAGO BOARD OF TRADE',
      cftc_contract_market_code: '002602',
      open_interest_all: 1500000,
    });
  });

  it('processes pct_ and conc_ columns without breaking the row (the schema only retains known fields)', () => {
    const rows = fetcher.transformData(query, [
      { report_date_as_yyyy_mm_dd: '2024-05-07T00:00:00', pct_of_oi_all: '25', conc_gross_le_4_tdr_long: '31.5' },
    ]);
    expect(rows).toEqual([{ date: '2024-05-07' }]);
  });

  it('parses integer strings to numbers, and drops rows whose numeric field is not an integer', () => {
    const ok = fetcher.transformData(query, [
      { report_date_as_yyyy_mm_dd: '2024-05-07T00:00:00', open_interest_all: '12' },
    ]);
    expect(ok[0].open_interest_all).toBe(12);

    const dropped = fetcher.transformData(query, [
      { report_date_as_yyyy_mm_dd: '2024-05-07T00:00:00', open_interest_all: '12.5' },
    ]);
    expect(dropped).toEqual([]);
    expect(console.error).toHaveBeenCalled();
  });

  it('skips empty values and rows with nothing usable', () => {
    expect(fetcher.transformData(query, [{ a: '', b: 0 }])).toEqual([]);
  });

  it('logs and drops rows that fail schema validation', () => {
    const rows = fetcher.transformData(query, [{ commodity: 'CORN' }]);
    expect(rows).toEqual([]);
    expect(console.error).toHaveBeenCalled();
  });
});
