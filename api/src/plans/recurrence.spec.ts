import {
  expandOccurrences,
  forecastHorizonEnd,
  type RecurringPlanEntry,
} from './recurrence';

const entry = (
  overrides: Partial<RecurringPlanEntry> = {},
): RecurringPlanEntry => ({
  id: 'entry_1',
  kind: 'income',
  name: 'Salary',
  amountKobo: 10_000_000,
  startsOn: '2027-01-31',
  dueOn: '2027-01-31',
  cadence: 'monthly',
  endsOn: null,
  ...overrides,
});

describe('plan recurrence expansion', () => {
  it('keeps a one-off on its due date and brings an overdue one-off into today', () => {
    expect(
      expandOccurrences(
        entry({
          cadence: 'one_off',
          dueOn: '2027-02-16',
          startsOn: '2027-02-16',
        }),
        '2027-02-01',
        '2027-05-02',
      ),
    ).toEqual([
      expect.objectContaining({ date: '2027-02-16', overdue: false }),
    ]);
    expect(
      expandOccurrences(
        entry({
          cadence: 'one_off',
          kind: 'essential',
          dueOn: '2027-01-20',
          startsOn: '2027-01-20',
        }),
        '2027-02-01',
        '2027-05-02',
      ),
    ).toEqual([expect.objectContaining({ date: '2027-02-01', overdue: true })]);
  });

  it('does not project missed one-off pay as cash arriving today', () => {
    expect(
      expandOccurrences(
        entry({ cadence: 'one_off' }),
        '2027-02-01',
        '2027-05-01',
      ),
    ).toEqual([]);
  });

  it.each(['biweekly', 'monthly'] as const)(
    'keeps each unpaid %s cost on its original due date after the series ends',
    (cadence) => {
      const due = expandOccurrences(
        entry({ kind: 'repayment', cadence, endsOn: '2027-02-28' }),
        '2027-03-01',
        '2027-06-01',
      );
      expect(due.map((row) => row.occurrenceOn)).toEqual(
        cadence === 'monthly'
          ? ['2027-01-31', '2027-02-28']
          : ['2027-01-31', '2027-02-14', '2027-02-28'],
      );
      expect(due.every((row) => row.overdue && row.date === '2027-03-01')).toBe(
        true,
      );
      expect(
        expandOccurrences(
          entry({ kind: 'income', cadence, endsOn: '2027-02-28' }),
          '2027-03-01',
          '2027-06-01',
        ),
      ).toEqual([]);
    },
  );

  it('advances biweekly dates by 14 UTC days from the start date', () => {
    expect(
      expandOccurrences(
        entry({
          cadence: 'biweekly',
          startsOn: '2027-02-01',
          dueOn: '2027-02-01',
        }),
        '2027-02-01',
        '2027-03-05',
      ).map((row) => row.date),
    ).toEqual(['2027-02-01', '2027-02-15', '2027-03-01']);
  });

  it('clamps monthly dates at the end of shorter months, including leap Februaries', () => {
    expect(
      expandOccurrences(entry(), '2027-01-31', '2027-04-30').map(
        (row) => row.date,
      ),
    ).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
    expect(
      expandOccurrences(
        entry({ startsOn: '2028-01-31', dueOn: '2028-01-31' }),
        '2028-01-31',
        '2028-03-31',
      ).map((row) => row.date),
    ).toEqual(['2028-01-31', '2028-02-29', '2028-03-31']);
  });

  it('starts biweekly and monthly schedules from the next date on or after today', () => {
    expect(
      expandOccurrences(
        entry({
          cadence: 'biweekly',
          startsOn: '2027-01-04',
          dueOn: '2027-01-04',
        }),
        '2027-02-01',
        '2027-02-20',
      ).map((row) => row.date),
    ).toEqual(['2027-02-01', '2027-02-15']);
    expect(
      expandOccurrences(
        entry({ startsOn: '2026-12-31', dueOn: '2026-12-31' }),
        '2027-02-01',
        '2027-03-31',
      ).map((row) => row.date),
    ).toEqual(['2027-02-28', '2027-03-31']);
  });

  it('drops a one-off that ends before it is due or falls after the horizon', () => {
    expect(
      expandOccurrences(
        entry({
          cadence: 'one_off',
          dueOn: '2027-02-16',
          startsOn: '2027-02-16',
          endsOn: '2027-02-10',
        }),
        '2027-02-01',
        '2027-05-02',
      ),
    ).toEqual([]);
    expect(
      expandOccurrences(
        entry({
          cadence: 'one_off',
          dueOn: '2027-06-01',
          startsOn: '2027-06-01',
        }),
        '2027-02-01',
        '2027-05-02',
      ),
    ).toEqual([]);
  });

  it('honours an optional end date and skips occurrences after it', () => {
    expect(
      expandOccurrences(
        entry({
          cadence: 'biweekly',
          startsOn: '2027-02-01',
          dueOn: '2027-02-01',
          endsOn: '2027-02-15',
        }),
        '2027-02-01',
        '2027-03-05',
      ).map((row) => row.date),
    ).toEqual(['2027-02-01', '2027-02-15']);
  });

  it('covers at least 90 days and the active goal due date', () => {
    expect(forecastHorizonEnd('2027-02-01', '2027-02-08')).toBe('2027-05-02');
    expect(forecastHorizonEnd('2027-02-01', '2027-08-20')).toBe('2027-08-20');
  });
});
