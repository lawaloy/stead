import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import RecoverScreen from '../../app/(app)/recover';
import type { DashboardStabilityResponse } from '../contracts/generated/types.gen';
import {
  applyPlanRecovery,
  getDashboardStability,
  getPlan,
  previewPlanRecovery,
} from '../lib/api';
import { queryClient } from '../lib/query-client';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  return {
    SafeAreaView: ({ children }: { children: React.ReactNode }) =>
      ReactModule.createElement('View', null, children),
  };
});
jest.mock('../lib/auth-state', () => ({
  useAuth: () => ({ token: 'session-token' }),
}));
jest.mock('../lib/api', () => ({
  getDashboardStability: jest.fn(),
  getPlan: jest.fn(),
  previewPlanRecovery: jest.fn(),
  applyPlanRecovery: jest.fn(),
}));

const today = new Date().toISOString().slice(0, 10);
const stability: DashboardStabilityResponse = {
  ok: true,
  balanceIssues: [],
  unassignedKobo: 45_000_000,
  checkedThrough: today,
  goal: {
    id: 'goal_1',
    name: 'Annual rent',
    amountTotalKobo: 120_000_000,
    dueDate: '2027-08-20T12:00:00.000Z',
    monthlyIncomeKobo: null,
  },
  metrics: {
    daysRemaining: 340,
    remainingObligationKobo: 100_000_000,
    readinessPct: 17,
    paceRequiredMonthlyKobo: 9_000_000,
    safeToSpendKobo: 5_000_000,
    cashShortfallKobo: 0,
    stabilityScore: 65,
    status: 'warning',
    goalSavedKobo: 20_000_000,
    estimatedBalanceKobo: 125_000_000,
  },
};

const plan = {
  currency: 'NGN',
  updatedAt: '2027-02-01T12:00:00.000Z',
  entries: [
    {
      id: 'pay',
      userId: 'user_1',
      kind: 'income',
      name: 'Salary',
      amountKobo: 10_000_000,
      startsOn: '2027-02-15',
      dueOn: '2027-02-15',
      cadence: 'monthly',
      endsOn: null,
      goalId: null,
      createdAt: '2027-02-01T12:00:00.000Z',
      updatedAt: '2027-02-01T12:00:00.000Z',
    },
  ],
  occurrences: [],
  matches: [],
  matchSuggestions: [],
  gapChange: null,
  forecastPaused: false,
  balanceIssues: [],
  forecast: {
    calculationVersion: 'cash-flow-preview-v2',
    today,
    horizonEnd: '2027-05-02',
    openingBalanceKobo: 5_000_000,
    remainingObligationKobo: 100_000_000,
    goalDueOn: '2027-08-20',
    occurrences: [],
    days: [],
    lowestKobo: 5_000_000,
    purchaseLimitKobo: 5_000_000,
  },
};

describe('recover screen', () => {
  beforeEach(() => {
    queryClient.clear();
    jest.clearAllMocks();
    jest.mocked(getDashboardStability).mockResolvedValue(stability);
    jest.mocked(getPlan).mockResolvedValue(plan as never);
  });

  it('previews a missed paycheck and applies a recovery option', async () => {
    jest.mocked(previewPlanRecovery).mockResolvedValue({
      scenario: 'missed_income',
      baseline: plan.forecast,
      projected: {
        ...plan.forecast,
        lowestKobo: -2_000_000,
        firstGap: {
          date: '2027-02-16',
          names: ['Loan'],
          amountKobo: 2_000_000,
        },
      },
      gap: { date: '2027-02-16', names: ['Loan'], amountKobo: 2_000_000 },
      options: [
        {
          id: 'pause:food:2027-02-04',
          kind: 'pause',
          title: 'Pause Essentials',
          detail:
            'Stop this commitment from this date onward in the saved plan.',
          planEntryId: 'food',
          amountKobo: null,
          dueOn: null,
          goalDueOn: null,
          purchaseLimitKobo: null,
          projectedGap: null,
        },
      ],
    } as never);
    jest.mocked(applyPlanRecovery).mockResolvedValue({
      ok: true,
      applied: { title: 'Pause Essentials' },
      plan,
    } as never);

    await render(
      <QueryClientProvider client={queryClient}>
        <RecoverScreen />
      </QueryClientProvider>,
    );
    expect(
      await screen.findByText(/Model a missed or reduced paycheck/),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'A paycheck was missed' }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Income Salary' }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Preview recovery' }),
    );
    expect(await screen.findByText(/short on/)).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Apply Pause Essentials' }),
    );
    expect(
      await screen.findByText(
        'Recovery choice saved. The plan forecast has been refreshed.',
      ),
    ).toBeOnTheScreen();
  });

  it('asks the customer to check balances before recovering', async () => {
    jest.mocked(getDashboardStability).mockResolvedValue({
      ...stability,
      balanceIssues: ['Check the closing balance'],
      checkedThrough: null,
    });
    await render(
      <QueryClientProvider client={queryClient}>
        <RecoverScreen />
      </QueryClientProvider>,
    );
    expect(
      await screen.findByText('Check balances before recovering the plan.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Check the closing balance')).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Check balances' }),
    );
  });

  it('retries a failed recovery load and reports a preview error', async () => {
    jest.mocked(getDashboardStability).mockRejectedValue(new Error('Offline'));
    await render(
      <QueryClientProvider client={queryClient}>
        <RecoverScreen />
      </QueryClientProvider>,
    );
    expect(
      await screen.findByText(
        'Could not load recovery options. Check your connection and retry.',
        {},
        { timeout: 3_000 },
      ),
    ).toBeOnTheScreen();
    jest.mocked(getDashboardStability).mockResolvedValue(stability);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByRole('button', { name: 'Preview recovery' }),
    ).toBeOnTheScreen();

    jest.mocked(previewPlanRecovery).mockRejectedValue(new Error('Nope'));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Preview recovery' }),
    );
    expect(
      await screen.findByText(
        'Could not model that change. Check the income entry and retry.',
      ),
    ).toBeOnTheScreen();
  });

  it('models a reduced paycheck and keeps a purchase-limit option as preview', async () => {
    jest.mocked(previewPlanRecovery).mockResolvedValue({
      scenario: 'reduced_income',
      baseline: plan.forecast,
      projected: { ...plan.forecast, lowestKobo: 1_000_000 },
      gap: null,
      options: [
        {
          id: 'purchase_limit',
          kind: 'purchase_limit',
          title: 'Keep today’s purchase within the limit',
          detail: 'Skip the purchase until cash recovers.',
          planEntryId: null,
          amountKobo: null,
          dueOn: null,
          goalDueOn: null,
          purchaseLimitKobo: 0,
          projectedGap: {
            date: '2027-02-16',
            names: ['Loan'],
            amountKobo: 500_000,
          },
        },
      ],
    } as never);
    jest.mocked(applyPlanRecovery).mockResolvedValue({
      ok: true,
      applied: { title: 'Keep today’s purchase within the limit' },
      plan,
    } as never);

    await render(
      <QueryClientProvider client={queryClient}>
        <RecoverScreen />
      </QueryClientProvider>,
    );
    await screen.findByRole('button', { name: 'Preview recovery' });
    await fireEvent.press(
      screen.getByRole('button', { name: 'A paycheck was reduced' }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Income Salary' }),
    );
    await fireEvent.changeText(
      screen.getByLabelText('Reduced paycheck in naira'),
      '40000',
    );
    await fireEvent.changeText(
      screen.getByLabelText('Optional purchase in naira'),
      '10000',
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Preview recovery' }),
    );
    expect(
      await screen.findByText('This modeled plan still holds'),
    ).toBeOnTheScreen();
    expect(screen.getByText(/After this change:/)).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Apply Keep today’s purchase within the limit',
      }),
    );
    expect(
      await screen.findByText(
        'Recovery choice saved. The plan forecast has been refreshed.',
      ),
    ).toBeOnTheScreen();
  });

  it('explains when no income entry is saved yet', async () => {
    jest.mocked(getPlan).mockResolvedValue({ ...plan, entries: [] } as never);
    await render(
      <QueryClientProvider client={queryClient}>
        <RecoverScreen />
      </QueryClientProvider>,
    );
    await screen.findByRole('button', { name: 'A paycheck was missed' });
    await fireEvent.press(
      screen.getByRole('button', { name: 'A paycheck was missed' }),
    );
    expect(
      screen.getByText(
        'Save expected income on Plan before modeling a missed paycheck.',
      ),
    ).toBeOnTheScreen();
  });
});
