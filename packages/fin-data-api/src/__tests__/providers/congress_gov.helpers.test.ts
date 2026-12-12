import {
  getAllBillsByType,
  getBillTextVersions,
  getBillsByType,
  yearToCongress,
} from '../../providers/congress_gov/utils/helpers';
import { BASE_URL, BillTypes, billTypeOptions } from '../../providers/congress_gov/utils/constants';
import { CongressBillsFetcher } from '../../providers/congress_gov/models/congressBills';
import { makeRequest } from '../../utils/http';

jest.mock('../../utils/http', () => ({ makeRequest: jest.fn() }));
const mockRequest = makeRequest as jest.Mock;

beforeEach(() => {
  mockRequest.mockReset();
  jest.restoreAllMocks();
});

describe('constants', () => {
  it('exposes a label for every bill type', () => {
    expect(billTypeOptions.map((o) => o.value).sort()).toEqual([...BillTypes].sort());
  });
});

describe('yearToCongress', () => {
  it.each([
    [1935, 74],
    [1936, 74],
    [1937, 75],
    [2023, 118],
    [2024, 118],
    [2025, 119],
  ])('maps %i to the %ith Congress', (year, congress) => {
    expect(yearToCongress(year)).toBe(congress);
  });

  it('rejects years before 1935', () => {
    expect(() => yearToCongress(1934)).toThrow('Year must be 1935 or later.');
  });
});

describe('getBillsByType', () => {
  it('builds a query with defaults and the api key', async () => {
    mockRequest.mockResolvedValue({ bills: [] });
    await getBillsByType({ congress: 118 }, 'KEY');
    expect(mockRequest).toHaveBeenCalledWith(
      `${BASE_URL}bill/118/hr?limit=10&offset=0&sort=updateDate+desc&format=json&api_key=KEY`,
    );
  });

  it('adds date bounds as full timestamps', async () => {
    mockRequest.mockResolvedValue({});
    await getBillsByType(
      { congress: 117, billType: 's', startDate: '2022-01-01', endDate: '2022-02-01', limit: 5, offset: 20, sortBy: 'asc' },
      'K',
    );
    const url = mockRequest.mock.calls[0][0] as string;
    expect(url).toContain('/bill/117/s?');
    expect(url).toContain('fromDateTime=2022-01-01T00:00:00Z');
    expect(url).toContain('toDateTime=2022-02-01T23:59:59Z');
    expect(url).toContain('limit=5&offset=20&sort=updateDate+asc');
  });

  it('rejects an unknown bill type before calling the API', async () => {
    await expect(getBillsByType({ congress: 118, billType: 'xx' as any }, 'K')).rejects.toThrow(
      'Invalid bill type: xx. Must be one of hr, s, hjres',
    );
    expect(mockRequest).not.toHaveBeenCalled();
  });

  describe('congress inference', () => {
    afterEach(() => jest.useRealTimers());

    it('derives it from startDate', async () => {
      mockRequest.mockResolvedValue({});
      await getBillsByType({ startDate: '2019-06-01' }, 'K');
      expect(mockRequest.mock.calls[0][0]).toContain('/bill/116/hr');
    });

    it('derives it from endDate when there is no startDate', async () => {
      mockRequest.mockResolvedValue({});
      await getBillsByType({ endDate: '2011-03-01' }, 'K');
      expect(mockRequest.mock.calls[0][0]).toContain('/bill/112/hr');
    });

    it('falls back to the current year', async () => {
      jest.useFakeTimers().setSystemTime(new Date(2026, 5, 1));
      mockRequest.mockResolvedValue({});
      await getBillsByType({}, 'K');
      expect(mockRequest.mock.calls[0][0]).toContain('/bill/119/hr');
    });
  });
});

describe('getAllBillsByType', () => {
  const bill = (updateDate: string) => ({ updateDate, title: updateDate });

  it('rejects an invalid bill type', async () => {
    await expect(getAllBillsByType(118, 'bogus' as any)).rejects.toThrow('Invalid bill type: bogus');
  });

  it('returns one page sorted newest-first when there is no next page', async () => {
    mockRequest.mockResolvedValue({
      bills: [bill('2024-01-01'), bill('2024-03-01'), bill('2024-02-01')],
      pagination: { count: 3 },
    });
    const result = await getAllBillsByType(118, 'hr', undefined, undefined, 'K');
    expect(result.map((b) => b.updateDate)).toEqual(['2024-03-01', '2024-02-01', '2024-01-01']);
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockRequest.mock.calls[0][0]).toContain('limit=250&offset=0');
  });

  it('copes with a response that has no bills or pagination', async () => {
    mockRequest.mockResolvedValue({});
    await expect(getAllBillsByType(118)).resolves.toEqual([]);
  });

  it('fetches remaining pages in parallel and merges them, skipping failed pages', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const next = 'https://api.congress.gov/v3/bill/118/hr?offset=250&limit=250&sort=updateDate desc&format=json';
    mockRequest.mockImplementation(async (url: string) => {
      if (url.includes('offset=0')) {
        return { bills: [bill('2024-05-01')], pagination: { count: 700, next } };
      }
      if (url.includes('offset=250')) return { bills: [bill('2024-06-01')] };
      if (url.includes('offset=500')) throw new Error('page 3 failed');
      throw new Error(`unexpected ${url}`);
    });

    const result = await getAllBillsByType(118, 'hr', undefined, undefined, 'K');

    expect(result.map((b) => b.updateDate)).toEqual(['2024-06-01', '2024-05-01']);
    expect(mockRequest).toHaveBeenCalledTimes(3);
    const pageUrls = mockRequest.mock.calls.map((c) => c[0] as string);
    expect(pageUrls[1]).toContain('offset=250');
    expect(pageUrls[1]).toContain('updateDate+desc');
    expect(pageUrls[1].endsWith('&api_key=K')).toBe(true);
    expect(console.error).toHaveBeenCalledTimes(1);
  });

  it('ignores a page response that has no bills array', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const next = 'https://x/bill?offset=250&limit=250';
    mockRequest
      .mockResolvedValueOnce({ bills: [bill('2024-01-01')], pagination: { count: 300, next } })
      .mockResolvedValueOnce({ error: 'rate limited' });
    const result = await getAllBillsByType(118);
    expect(result).toHaveLength(1);
  });
});

describe('getBillTextVersions', () => {
  it('requests the /text endpoint with the api key', async () => {
    mockRequest.mockResolvedValue({ textVersions: [{ type: 'x', date: 'd', formats: [{ type: 'PDF', url: 'u' }] }] });
    await getBillTextVersions('https://api.congress.gov/v3/bill/118/hr/1?format=json', 'K');
    expect(mockRequest).toHaveBeenCalledWith('https://api.congress.gov/v3/bill/118/hr/1/text?format=json&api_key=K');
  });

  it('maps each version to its format URLs, lower-casing and stripping "Formatted "', async () => {
    mockRequest.mockResolvedValue({
      textVersions: [
        {
          type: 'Introduced in House',
          date: '2023-01-09T05:00:00Z',
          formats: [
            { type: 'Formatted Text', url: 'https://t/txt' },
            { type: 'PDF', url: 'https://t/pdf' },
            { type: 'Formatted XML', url: 'https://t/xml' },
            { url: 'https://t/no-type' },
          ],
        },
      ],
    });
    await expect(getBillTextVersions('https://b?x=1', 'K')).resolves.toEqual([
      {
        versionType: 'Introduced in House',
        versionDate: '2023-01-09T05:00:00Z',
        text: 'https://t/txt',
        pdf: 'https://t/pdf',
        xml: 'https://t/xml',
      },
    ]);
  });

  it('skips versions with no date but keeps dated versions that list no formats', async () => {
    mockRequest.mockResolvedValue({
      textVersions: [
        { type: 'A', date: '', formats: [{ type: 'PDF', url: 'u' }] },
        { type: 'B', date: '2023', formats: [] },
        { type: 'C', date: '2023', formats: [{ type: 'PDF', url: 'u' }] },
      ],
    });
    const out = await getBillTextVersions('https://b?x=1', 'K');
    expect(out.map((v) => v.versionType)).toEqual(['B', 'C']);
  });

  it('throws when the bill has no text', async () => {
    mockRequest.mockResolvedValue({});
    await expect(getBillTextVersions('https://b?x=1', 'K')).rejects.toThrow(
      'No text available for this bill currently.',
    );
    mockRequest.mockResolvedValue({ textVersions: [] });
    await expect(getBillTextVersions('https://b?x=1', 'K')).rejects.toThrow('No text available');
  });
});

describe('CongressBillsFetcher.extractData / transformData', () => {
  const fetcher = new CongressBillsFetcher();
  const creds = { congress_gov_api_key: 'K' };

  afterEach(() => jest.useRealTimers());

  it('infers the congress from start_date and returns bills', async () => {
    mockRequest.mockResolvedValue({ bills: [{ title: 'one' }] });
    const query = fetcher.transformQuery({ bill_type: 's', start_date: '2015-03-01' });
    await expect(fetcher.extractData(query, creds)).resolves.toEqual([{ title: 'one' }]);
    const url = mockRequest.mock.calls[0][0] as string;
    expect(url).toContain('/bill/114/s?');
    expect(url).toContain('limit=100');
  });

  it('infers the congress from end_date alone, and formats Date inputs', async () => {
    mockRequest.mockResolvedValue({});
    const query = fetcher.transformQuery({ bill_type: 'hr', end_date: new Date('2009-02-01T12:00:00Z') });
    await expect(fetcher.extractData(query, creds)).resolves.toEqual([]);
    const url = mockRequest.mock.calls[0][0] as string;
    expect(url).toContain('/bill/111/hr?');
    expect(url).toContain('toDateTime=2009-02-01T23:59:59Z');
  });

  it('formats a Date start_date', async () => {
    mockRequest.mockResolvedValue({ bills: [] });
    const query = fetcher.transformQuery({ bill_type: 'hr', start_date: new Date('2021-01-05T00:00:00Z') });
    await fetcher.extractData(query, creds);
    expect(mockRequest.mock.calls[0][0]).toContain('fromDateTime=2021-01-05T00:00:00Z');
  });

  it('uses the current Congress when only bill_type is given', async () => {
    jest.useFakeTimers().setSystemTime(new Date(2022, 6, 1));
    mockRequest.mockResolvedValue({ bills: [] });
    await fetcher.extractData(fetcher.transformQuery({ bill_type: 'hr' }), creds);
    expect(mockRequest.mock.calls[0][0]).toContain('/bill/117/hr?');
  });

  it('honours an explicit congress, limit and offset', async () => {
    mockRequest.mockResolvedValue({ bills: [] });
    const query = fetcher.transformQuery({ congress: 110, bill_type: 'hr', limit: 7, offset: 14, sort_by: 'asc' });
    await fetcher.extractData(query, creds);
    expect(mockRequest.mock.calls[0][0]).toContain('/bill/110/hr?limit=7&offset=14&sort=updateDate+asc');
  });

  it('fetches every page when limit is 0', async () => {
    mockRequest.mockResolvedValue({ bills: [{ updateDate: '2024-01-01' }], pagination: { count: 1 } });
    const query = fetcher.transformQuery({ congress: 118, bill_type: 'hr', limit: 0 });
    await expect(fetcher.extractData(query, creds)).resolves.toEqual([{ updateDate: '2024-01-01' }]);
    expect(mockRequest.mock.calls[0][0]).toContain('limit=250');
  });

  it('maps an API-key error to Unauthorized', async () => {
    mockRequest.mockResolvedValue({ error: { code: 'API_KEY_INVALID', message: 'bad key' } });
    const query = fetcher.transformQuery({ congress: 118, bill_type: 'hr' });
    await expect(fetcher.extractData(query, creds)).rejects.toThrow('Unauthorized: API_KEY_INVALID -> bad key');
  });

  it('surfaces other API errors with code and message', async () => {
    mockRequest.mockResolvedValue({ error: { code: 'OVER_RATE_LIMIT', message: 'slow down' } });
    const query = fetcher.transformQuery({ congress: 118, bill_type: 'hr' });
    await expect(fetcher.extractData(query, creds)).rejects.toThrow('OVER_RATE_LIMIT -> slow down');
  });

  it('rejects limit=0 without a bill_type at the schema level', () => {
    expect(() => fetcher.transformQuery({ limit: 0 })).toThrow(/limit/);
  });

  describe('transformData', () => {
    const raw = (over: Record<string, unknown> = {}) => ({
      updateDate: '2024-01-01',
      url: 'https://api.congress.gov/v3/bill/118/hr/1',
      congress: 118,
      number: 1,
      originChamber: 'House',
      originChamberCode: 'H',
      type: 'HR',
      title: 'A bill',
      latestAction: { actionDate: '2024-01-05', text: 'Referred' },
      updateDateIncludingText: '2024-01-06',
      ...over,
    });

    it('maps raw fields onto the schema', () => {
      const [out] = fetcher.transformData(fetcher.transformQuery({}), [raw()]);
      expect(out).toEqual({
        update_date: '2024-01-01',
        latest_action_date: '2024-01-05',
        bill_url: 'https://api.congress.gov/v3/bill/118/hr/1',
        congress: 118,
        bill_number: 1,
        origin_chamber: 'House',
        origin_chamber_code: 'H',
        bill_type: 'HR',
        title: 'A bill',
        latest_action: 'Referred',
        update_date_including_text: '2024-01-06',
      });
    });

    it('sorts by latest action date, newest first by default, using updateDate as fallback', () => {
      const rows = [
        raw({ title: 'old', latestAction: { actionDate: '2024-01-01' } }),
        raw({ title: 'new', latestAction: { actionDate: '2024-03-01' } }),
        raw({ title: 'noaction', latestAction: undefined, updateDate: '2024-02-01' }),
      ];
      const desc = fetcher.transformData(fetcher.transformQuery({ sort_by: 'desc' }), rows);
      expect(desc.map((r) => r.title)).toEqual(['new', 'noaction', 'old']);
      const asc = fetcher.transformData(fetcher.transformQuery({ sort_by: 'asc' }), rows);
      expect(asc.map((r) => r.title)).toEqual(['old', 'noaction', 'new']);
    });

    it('throws on a bill missing required fields', () => {
      expect(() => fetcher.transformData(fetcher.transformQuery({}), [raw({ title: undefined })])).toThrow();
    });

    it('returns an empty list for no data', () => {
      expect(fetcher.transformData(fetcher.transformQuery({}), [])).toEqual([]);
    });
  });
});
