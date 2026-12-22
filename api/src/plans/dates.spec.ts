import { addUtcDays, addUtcMonthsClamped, parseUtcDate } from './dates';

describe('UTC plan dates', () => {
  it('accepts real calendar days and rejects impossible dates', () => {
    expect(parseUtcDate('2027-02-28')?.toISOString()).toBe(
      '2027-02-28T00:00:00.000Z',
    );
    expect(parseUtcDate('2027-02-29')).toBeNull();
    expect(parseUtcDate('2027-13-01')).toBeNull();
    expect(parseUtcDate('02-01-2027')).toBeNull();
  });

  it('adds UTC days and clamps month-end overflow', () => {
    expect(addUtcDays('2027-02-15', 14)).toBe('2027-03-01');
    expect(addUtcMonthsClamped('2027-01-31', 1)).toBe('2027-02-28');
    expect(addUtcMonthsClamped('2028-01-31', 1)).toBe('2028-02-29');
  });
});
