import {
  horizonThroughPaydays,
  nextPayday,
  planState,
  projectForecastBalances,
} from '../lib/project-balances';
import type { PlanForecast } from '../contracts/generated/types.gen';

const forecast: PlanForecast = {
  calculationVersion: 'cash-flow-preview-v2',
  today: '2027-02-01',
  horizonEnd: '2027-05-02',
  openingBalanceKobo: 24_000_000,
  remainingObligationKobo: 9_000_000,
  goalDueOn: '2027-02-08',
  occurrences: [
    {
      entryId: 'pay',
      kind: 'income',
      name: 'Salary',
      amountKobo: 10_000_000,
      date: '2027-02-15',
      occurrenceOn: '2027-02-15',
      overdue: false,
    },
  ],
  days: [
    {
      date: '2027-02-01',
      costsKobo: 7_000_000,
      incomeKobo: 0,
      commitments: ['Essentials'],
    },
    {
      date: '2027-02-15',
      costsKobo: 0,
      incomeKobo: 10_000_000,
      commitments: [],
    },
    {
      date: '2027-02-16',
      costsKobo: 5_000_000,
      incomeKobo: 0,
      commitments: ['Loan'],
    },
  ],
  lowestKobo: 17_000_000,
  purchaseLimitKobo: 17_000_000,
};

describe('projected balances', () => {
  it('replays forecast days with same-day costs before income', () => {
    expect(
      projectForecastBalances(forecast).map((point) => point.balanceKobo),
    ).toEqual([24_000_000, 17_000_000, 17_000_000, 22_000_000]);
    expect(nextPayday(forecast)).toBe('2027-02-15');
    expect(
      horizonThroughPaydays(forecast, projectForecastBalances(forecast)).at(-1)
        ?.date,
    ).toBe('2027-02-15');
    expect(
      horizonThroughPaydays(
        {
          ...forecast,
          occurrences: [
            ...forecast.occurrences,
            {
              ...forecast.occurrences[0],
              entryId: 'pay-2',
              date: '2027-03-15',
            },
          ],
        },
        projectForecastBalances(forecast),
      ).at(-1)?.date,
    ).toBe('2027-02-16');
  });

  it('names steady, tight, and short from the forecast', () => {
    expect(planState(forecast)).toBe('steady');
    expect(planState({ ...forecast, lowestKobo: 0 })).toBe('tight');
    expect(
      planState({
        ...forecast,
        lowestKobo: -2_000_000,
        firstGap: {
          date: '2027-02-16',
          names: ['Loan'],
          amountKobo: 2_000_000,
        },
      }),
    ).toBe('short');
    expect(planState(null)).toBe('paused');
  });
});
