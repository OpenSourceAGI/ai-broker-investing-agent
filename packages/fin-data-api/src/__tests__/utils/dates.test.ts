import {
  addDays,
  addYears,
  dateRange,
  daysBetween,
  formatDate,
  formatDateTime,
  getDateArray,
  parseDate,
  subtractDays,
  today,
} from '../../utils/dates';

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);

describe('formatDate / formatDateTime', () => {
  it('zero-pads month and day', () => {
    expect(formatDate(d(2024, 3, 5))).toBe('2024-03-05');
    expect(formatDate(d(2024, 12, 31))).toBe('2024-12-31');
  });

  it('appends start-of-day or end-of-day times', () => {
    expect(formatDateTime(d(2024, 1, 2))).toBe('2024-01-02T00:00:00Z');
    expect(formatDateTime(d(2024, 1, 2), true)).toBe('2024-01-02T23:59:59Z');
  });
});

describe('dateRange / getDateArray', () => {
  it('is inclusive of both ends', () => {
    expect(getDateArray(d(2024, 1, 30), d(2024, 2, 2)).map(formatDate)).toEqual([
      '2024-01-30',
      '2024-01-31',
      '2024-02-01',
      '2024-02-02',
    ]);
  });

  it('yields a single date when start equals end', () => {
    expect(getDateArray(d(2024, 5, 1), d(2024, 5, 1))).toHaveLength(1);
  });

  it('yields nothing when start is after end', () => {
    expect([...dateRange(d(2024, 5, 2), d(2024, 5, 1))]).toEqual([]);
  });

  it('crosses a leap day', () => {
    expect(getDateArray(d(2024, 2, 28), d(2024, 3, 1)).map(formatDate)).toEqual([
      '2024-02-28',
      '2024-02-29',
      '2024-03-01',
    ]);
  });

  it('does not mutate its inputs', () => {
    const start = d(2024, 1, 1);
    const end = d(2024, 1, 3);
    getDateArray(start, end);
    expect(formatDate(start)).toBe('2024-01-01');
    expect(formatDate(end)).toBe('2024-01-03');
  });
});

describe('parseDate', () => {
  it('parses ISO strings', () => {
    expect(parseDate('2024-06-15T00:00:00Z').toISOString()).toBe('2024-06-15T00:00:00.000Z');
  });

  it('throws a descriptive error for garbage', () => {
    expect(() => parseDate('not a date')).toThrow('Invalid date string: not a date');
  });
});

describe('today', () => {
  afterEach(() => jest.useRealTimers());

  it('returns local midnight', () => {
    jest.useFakeTimers().setSystemTime(d(2024, 7, 4).getTime() + 13 * 3600 * 1000);
    const result = today();
    expect(formatDate(result)).toBe('2024-07-04');
    expect([result.getHours(), result.getMinutes(), result.getSeconds(), result.getMilliseconds()]).toEqual([0, 0, 0, 0]);
  });
});

describe('date arithmetic', () => {
  it('adds and subtracts days across month and year boundaries', () => {
    expect(formatDate(addDays(d(2024, 12, 30), 3))).toBe('2025-01-02');
    expect(formatDate(subtractDays(d(2024, 3, 1), 1))).toBe('2024-02-29');
  });

  it('does not mutate the input date', () => {
    const original = d(2024, 1, 1);
    addDays(original, 10);
    addYears(original, 1);
    expect(formatDate(original)).toBe('2024-01-01');
  });

  it('adds years, including negative values', () => {
    expect(formatDate(addYears(d(2024, 6, 15), 1))).toBe('2025-06-15');
    expect(formatDate(addYears(d(2024, 6, 15), -1))).toBe('2023-06-15');
  });

  it('rolls Feb 29 forward when adding a year to a leap day', () => {
    expect(formatDate(addYears(d(2024, 2, 29), 1))).toBe('2025-03-01');
  });

  it('counts whole days between dates, negative when reversed', () => {
    expect(daysBetween(d(2024, 1, 1), d(2024, 1, 31))).toBe(30);
    expect(daysBetween(d(2024, 1, 31), d(2024, 1, 1))).toBe(-30);
    expect(daysBetween(d(2024, 1, 1), d(2024, 1, 1))).toBe(0);
  });
});
