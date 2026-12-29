import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { BalanceHorizon } from '../components/balance-horizon';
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
  ],
  lowestKobo: 17_000_000,
  purchaseLimitKobo: 17_000_000,
};

describe('balance horizon', () => {
  it('draws the projected balance from forecast days only', async () => {
    await render(<BalanceHorizon forecast={forecast} />);
    expect(screen.getByText('Through the next payday')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Each bar is the balance that day. Pay raises it, bills lower it.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(/Lowest balance before payday ₦170,000.00/),
    ).toBeOnTheScreen();
  });

  it('stays hidden when the forecast has no days', async () => {
    await render(<BalanceHorizon forecast={{ ...forecast, days: [] }} />);
    expect(screen.queryByText('Through the next payday')).toBeNull();
  });

  it('marks income and bills that are not the payday or the low point', async () => {
    await render(
      <BalanceHorizon
        forecast={{
          ...forecast,
          days: [
            {
              date: '2027-02-03',
              costsKobo: 0,
              incomeKobo: 2_000_000,
              commitments: [],
            },
            {
              date: '2027-02-08',
              costsKobo: 1_000_000,
              incomeKobo: 0,
              commitments: ['Transport'],
            },
            forecast.days[1],
          ],
        }}
      />,
    );
    expect(screen.getByText('in')).toBeOnTheScreen();
    expect(screen.getByText('out')).toBeOnTheScreen();
    expect(screen.getByText('pay')).toBeOnTheScreen();
  });

  it('marks a short balance on the horizon', async () => {
    await render(
      <BalanceHorizon
        forecast={{
          ...forecast,
          lowestKobo: -2_000_000,
          days: [
            forecast.days[0],
            {
              date: '2027-02-16',
              costsKobo: 30_000_000,
              incomeKobo: 0,
              commitments: ['Loan'],
            },
          ],
        }}
      />,
    );
    expect(screen.getByText('low')).toBeOnTheScreen();
  });
});
