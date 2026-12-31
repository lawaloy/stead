import { forecastPlan, gapChangeExplanation } from './forecast';
import { expandOccurrences, type PlanOccurrence } from './recurrence';

const snapshot = {
  goalName: 'School fees',
  goalDueOn: '2027-02-08',
  remainingObligationKobo: 9_000_000,
  estimatedBalanceKobo: 24_000_000,
  goalSavedKobo: 0,
  goalTotalKobo: 9_000_000,
};

const loan: PlanOccurrence = {
  entryId: 'loan',
  kind: 'repayment',
  name: 'Loan',
  amountKobo: 5_000_000,
  date: '2027-02-16',
  occurrenceOn: '2027-02-16',
  overdue: false,
};
const pay: PlanOccurrence = {
  entryId: 'pay',
  kind: 'income',
  name: 'Salary',
  amountKobo: 10_000_000,
  date: '2027-02-15',
  occurrenceOn: '2027-02-15',
  overdue: false,
};
const essentials: PlanOccurrence = {
  entryId: 'food',
  kind: 'essential',
  name: 'Essentials',
  amountKobo: 7_000_000,
  date: '2027-02-01',
  occurrenceOn: '2027-02-01',
  overdue: false,
};

describe('server cash-flow forecast', () => {
  it('matches the delayed-payday preview: pay on the 15th fits, late pay leaves the loan ₦20,000 short', () => {
    const onTime = forecastPlan({
      snapshot,
      today: '2027-02-01',
      horizonEnd: '2027-05-02',
      occurrences: [essentials, loan, pay],
      purchaseKobo: 5_000_000,
    });
    expect(onTime).toMatchObject({
      lowestKobo: 3_000_000,
      purchaseLimitKobo: 8_000_000,
    });
    expect('firstGap' in onTime ? onTime.firstGap : undefined).toBeUndefined();

    const delayed = forecastPlan({
      snapshot,
      today: '2027-02-01',
      horizonEnd: '2027-05-02',
      occurrences: [essentials, loan, { ...pay, date: '2027-02-26' }],
      purchaseKobo: 5_000_000,
    });
    expect(delayed).toMatchObject({
      lowestKobo: -2_000_000,
      purchaseLimitKobo: 3_000_000,
      firstGap: { date: '2027-02-16', names: ['Loan'], amountKobo: 2_000_000 },
    });
  });

  it('deducts same-day costs before income and keeps an earlier gap after a later deposit', () => {
    const result = forecastPlan({
      snapshot,
      today: '2027-02-01',
      horizonEnd: '2027-05-02',
      occurrences: [
        essentials,
        { ...pay, date: '2027-02-16', amountKobo: 1_000_000 },
        loan,
        {
          entryId: 'phone',
          kind: 'essential',
          name: 'Phone',
          amountKobo: 500_000,
          date: '2027-02-16',
          occurrenceOn: '2027-02-16',
          overdue: false,
        },
      ],
      purchaseKobo: 5_000_000,
    });
    expect(result).toMatchObject({
      firstGap: {
        date: '2027-02-16',
        names: ['Loan', 'Phone'],
        amountKobo: 2_500_000,
      },
    });
  });

  it('does not count an unmatched previous paycheck as cash arriving today', () => {
    const salary = expandOccurrences(
      {
        id: 'pay',
        kind: 'income',
        name: 'Salary',
        amountKobo: 10_000_000,
        startsOn: '2027-01-31',
        dueOn: '2027-01-31',
        cadence: 'monthly',
        endsOn: null,
      },
      '2027-02-15',
      '2027-05-02',
    );
    expect(salary.some((row) => row.overdue)).toBe(false);

    const result = forecastPlan({
      snapshot: {
        goalName: 'School fees',
        goalDueOn: '2027-08-01',
        remainingObligationKobo: 0,
        estimatedBalanceKobo: 2_000_000,
        goalSavedKobo: 0,
        goalTotalKobo: 0,
      },
      today: '2027-02-15',
      horizonEnd: '2027-05-02',
      occurrences: [
        ...salary,
        {
          entryId: 'rent',
          kind: 'essential',
          name: 'Rent',
          amountKobo: 8_000_000,
          date: '2027-02-20',
          occurrenceOn: '2027-02-20',
          overdue: false,
        },
      ],
    });
    expect(result).toMatchObject({
      firstGap: { date: '2027-02-20', names: ['Rent'], amountKobo: 6_000_000 },
    });
  });

  it('brings overdue occurrences into today before later income', () => {
    const result = forecastPlan({
      snapshot,
      today: '2027-02-01',
      horizonEnd: '2027-05-02',
      occurrences: [
        { ...loan, date: '2027-01-20', overdue: true, amountKobo: 25_000_000 },
        pay,
      ],
    });
    expect(result).toMatchObject({
      firstGap: { date: '2027-02-01', names: ['Loan'] },
    });
  });

  it('rejects unsafe running totals', () => {
    expect(
      forecastPlan({
        snapshot: {
          ...snapshot,
          estimatedBalanceKobo: Number.MAX_SAFE_INTEGER,
          goalTotalKobo: 0,
          remainingObligationKobo: 0,
        },
        today: '2027-02-01',
        horizonEnd: '2027-05-02',
        occurrences: [
          { ...pay, amountKobo: Number.MAX_SAFE_INTEGER },
          { ...pay, amountKobo: Number.MAX_SAFE_INTEGER },
        ],
      }),
    ).toEqual({ error: 'These amounts are too large to compare.' });
  });

  it('counts assigned goal savings once and reserves only the remaining target', () => {
    const funded = forecastPlan({
      snapshot: { ...snapshot, remainingObligationKobo: 0 },
      today: '2027-02-01',
      horizonEnd: '2027-05-02',
      occurrences: [
        { ...loan, date: '2027-02-03' },
        { ...pay, date: '2027-02-04' },
      ],
      purchaseKobo: 5_000_000,
      otherCostsKobo: 7_000_000,
    });
    expect(funded).toMatchObject({
      firstGap: { date: '2027-02-03', names: ['Loan'] },
    });
  });

  it('explains how matching a payment changes the first gap', () => {
    expect(
      gapChangeExplanation({
        previous: {
          date: '2027-02-16',
          names: ['Loan'],
          amountKobo: 2_000_000,
        },
        current: undefined,
        matchedNames: ['Loan'],
      }),
    ).toMatch(/closed/);
    expect(
      gapChangeExplanation({
        previous: {
          date: '2027-02-16',
          names: ['Loan'],
          amountKobo: 2_000_000,
        },
        current: { date: '2027-02-16', names: ['Loan'], amountKobo: 1_000_000 },
        matchedNames: ['Loan'],
      }),
    ).toMatch(/changed/);
    expect(
      gapChangeExplanation({
        previous: {
          date: '2027-02-16',
          names: ['Loan'],
          amountKobo: 2_000_000,
        },
        current: { date: '2027-02-20', names: ['Loan'], amountKobo: 2_000_000 },
        matchedNames: ['Loan'],
      }),
    ).toMatch(/changed/);
    expect(
      gapChangeExplanation({
        current: { date: '2027-02-16', names: ['Loan'], amountKobo: 1_000_000 },
        matchedNames: ['Loan'],
      }),
    ).toMatch(/remains/);
    expect(
      gapChangeExplanation({
        matchedNames: ['Loan'],
      }),
    ).toMatch(/counted once/);
    expect(
      gapChangeExplanation({
        previous: {
          date: '2027-02-16',
          names: ['Loan'],
          amountKobo: 2_000_000,
        },
        current: {
          date: '2027-02-16',
          names: ['Loan'],
          amountKobo: 2_000_000,
        },
        matchedNames: ['Loan'],
      }),
    ).toMatch(/counted once/);
    expect(gapChangeExplanation({ matchedNames: [] })).toBeNull();
  });
});
