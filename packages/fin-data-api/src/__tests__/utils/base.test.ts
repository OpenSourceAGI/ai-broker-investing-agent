import {
  DateRangeSchema,
  PaginationSchema,
  createError,
  createOBBject,
  formatDate,
  parseDate,
} from '../../types/base';

describe('createOBBject', () => {
  it('wraps results with provider, warnings and extra', () => {
    expect(createOBBject([1], 'fred', ['w'], { n: 1 })).toEqual({
      results: [1],
      provider: 'fred',
      warnings: ['w'],
      extra: { n: 1 },
    });
  });

  it('leaves optional fields undefined', () => {
    const result = createOBBject('x');
    expect(result.results).toBe('x');
    expect(result.provider).toBeUndefined();
    expect(result.warnings).toBeUndefined();
  });
});

describe('createError', () => {
  it('nests code, message and detail under error', () => {
    expect(createError('E_BAD', 'nope', { field: 'x' })).toEqual({
      error: { code: 'E_BAD', message: 'nope', detail: { field: 'x' } },
    });
  });
});

describe('formatDate / parseDate (types/base)', () => {
  it('formats Date objects and date strings as YYYY-MM-DD in UTC', () => {
    expect(formatDate(new Date('2024-03-05T23:30:00Z'))).toBe('2024-03-05');
    expect(formatDate('2024-03-05T10:00:00Z')).toBe('2024-03-05');
  });

  it('throws RangeError for an invalid date string', () => {
    expect(() => formatDate('garbage')).toThrow(RangeError);
  });

  it('parseDate passes Date instances through and parses strings', () => {
    const date = new Date(0);
    expect(parseDate(date)).toBe(date);
    expect(parseDate('2024-01-01T00:00:00Z').getTime()).toBe(Date.UTC(2024, 0, 1));
    expect(Number.isNaN(parseDate('garbage').getTime())).toBe(true);
  });
});

describe('shared schemas', () => {
  it('DateRangeSchema accepts strings, dates and nothing', () => {
    expect(DateRangeSchema.parse({})).toEqual({});
    expect(DateRangeSchema.parse({ start_date: '2024-01-01', end_date: new Date(0) })).toBeDefined();
    expect(DateRangeSchema.safeParse({ start_date: 5 }).success).toBe(false);
  });

  it('PaginationSchema enforces positive limit and non-negative integer offset', () => {
    expect(PaginationSchema.parse({ limit: 10, offset: 0 })).toEqual({ limit: 10, offset: 0 });
    expect(PaginationSchema.safeParse({ limit: 0 }).success).toBe(false);
    expect(PaginationSchema.safeParse({ limit: 1.5 }).success).toBe(false);
    expect(PaginationSchema.safeParse({ offset: -1 }).success).toBe(false);
  });
});
