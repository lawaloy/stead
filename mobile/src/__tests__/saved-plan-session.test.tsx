import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import PlanScreen from '../../app/(app)/plan';
import WhatIfScreen from '../../app/(app)/what-if';
import type {
  DashboardStabilityResponse,
  PlanResponse,
} from '../contracts/generated/types.gen';
import {
  createPlanEntry,
  getDashboardStability,
  getPlan,
  updatePlanEntry,
} from '../lib/api';
import { previewCashFlow } from '../lib/cash-flow-preview';
import { queryClient } from '../lib/query-client';
import { chooseDate } from './choose-date';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useRouter: () => ({ push: jest.fn() }),
  Link: ({ children }: { children: React.ReactNode }) => children,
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
  createPlanEntry: jest.fn(),
  updatePlanEntry: jest.fn(),
  deletePlanEntry: jest.fn(),
}));

const today = new Date().toISOString().slice(0, 10);
const snapshot: DashboardStabilityResponse = {
  ok: true,
  balanceIssues: [],
  unassignedKobo: 24_000_000,
  checkedThrough: today,
  goal: {
    id: 'school',
    name: 'School fees',
    amountTotalKobo: 9_000_000,
    dueDate: '2027-02-08T12:00:00.000Z',
    monthlyIncomeKobo: 10_000_000,
  },
  metrics: {
    daysRemaining: 7,
    readinessPct: 0,
    goalSavedKobo: 0,
    remainingObligationKobo: 9_000_000,
    estimatedBalanceKobo: 24_000_000,
    safeToSpendKobo: 15_000_000,
    cashShortfallKobo: 0,
    paceRequiredMonthlyKobo: 38_571_429,
    stabilityScore: 45,
    status: 'warning',
  },
};

const savedPlan: PlanResponse = {
  currency: 'NGN',
  updatedAt: '2027-02-01T12:00:00.000Z',
  entries: [
    {
      id: 'essentials',
      userId: 'user_1',
      kind: 'essential',
      name: 'Essentials',
      amountKobo: 7_000_000,
      startsOn: '2027-02-01',
      dueOn: '2027-02-01',
      cadence: 'one_off',
      endsOn: null,
      goalId: null,
      createdAt: '2027-02-01T12:00:00.000Z',
      updatedAt: '2027-02-01T12:00:00.000Z',
    },
    {
      id: 'loan',
      userId: 'user_1',
      kind: 'repayment',
      name: 'Loan',
      amountKobo: 5_000_000,
      startsOn: '2027-02-16',
      dueOn: '2027-02-16',
      cadence: 'one_off',
      endsOn: null,
      goalId: null,
      createdAt: '2027-02-01T12:00:00.000Z',
      updatedAt: '2027-02-01T12:00:00.000Z',
    },
    {
      id: 'pay',
      userId: 'user_1',
      kind: 'income',
      name: 'Salary',
      amountKobo: 10_000_000,
      startsOn: '2027-02-15',
      dueOn: '2027-02-15',
      cadence: 'one_off',
      endsOn: null,
      goalId: null,
      createdAt: '2027-02-01T12:00:00.000Z',
      updatedAt: '2027-02-01T12:00:00.000Z',
    },
  ],
  occurrences: [
    {
      entryId: 'essentials',
      kind: 'essential',
      name: 'Essentials',
      amountKobo: 7_000_000,
      date: '2027-02-01',
      occurrenceOn: '2027-02-01',
      overdue: false,
    },
    {
      entryId: 'loan',
      kind: 'repayment',
      name: 'Loan',
      amountKobo: 5_000_000,
      date: '2027-02-16',
      occurrenceOn: '2027-02-16',
      overdue: false,
    },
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
  matches: [],
  matchSuggestions: [],
  gapChange: null,
  forecastPaused: false,
  balanceIssues: [],
  forecast: {
    calculationVersion: 'cash-flow-preview-v2',
    today: '2027-02-01',
    horizonEnd: '2027-05-02',
    openingBalanceKobo: 24_000_000,
    remainingObligationKobo: 9_000_000,
    goalDueOn: '2027-02-08',
    occurrences: [],
    days: [],
    lowestKobo: 3_000_000,
    purchaseLimitKobo: 3_000_000,
  },
};

describe('saved plan across sessions', () => {
  beforeEach(() => {
    cleanup();
    queryClient.clear();
    jest.clearAllMocks();
    jest.mocked(getDashboardStability).mockResolvedValue(snapshot);
    jest.mocked(getPlan).mockResolvedValue(savedPlan);
  });

  it('reopens the delayed-payday plan without opening the editor', async () => {
    const delayed = previewCashFlow({
      snapshot,
      today: '2027-02-01',
      purchase: '50000',
      bills: '',
      entries: [
        {
          kind: 'bill',
          name: 'Essentials',
          date: '2027-02-01',
          naira: '70000',
        },
        { kind: 'bill', name: 'Loan', date: '2027-02-16', naira: '50000' },
        { kind: 'income', name: 'Salary', date: '2027-02-26', naira: '100000' },
      ],
    });
    expect(delayed).toMatchObject({
      firstGap: { date: '2027-02-16', names: ['Loan'], amount: 2_000_000 },
    });

    await render(
      <QueryClientProvider client={queryClient}>
        <PlanScreen />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Coming up')).toBeOnTheScreen();
    expect(screen.getByText('Essentials')).toBeOnTheScreen();
    expect(screen.getByText('Loan')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Plan entry name')).toBeNull();
  });

  it('keeps delayed-payday scenario edits off the saved entries', async () => {
    await render(
      <QueryClientProvider client={queryClient}>
        <WhatIfScreen />
      </QueryClientProvider>,
    );
    await screen.findByRole('button', { name: 'Adjust Salary' });
    await fireEvent.changeText(
      screen.getByLabelText('Purchase price in naira'),
      '50000',
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Adjust Salary' }),
    );
    await screen.findByLabelText('Income 3 date');
    await chooseDate('Income 3 date', '2027-02-26');
    expect(
      await screen.findByText(/16 Feb 2027: ₦20,000.00 short/),
    ).toBeOnTheScreen();
    expect(updatePlanEntry).not.toHaveBeenCalled();
    expect(createPlanEntry).not.toHaveBeenCalled();
    expect(getPlan).toHaveBeenCalled();
  });

  it('lets the customer keep editing the saved plan while the forecast is paused', async () => {
    jest.mocked(getDashboardStability).mockResolvedValue({
      ...snapshot,
      balanceIssues: ['Missing transfer'],
      checkedThrough: null,
    });
    jest.mocked(getPlan).mockResolvedValue({
      ...savedPlan,
      matches: [],
      matchSuggestions: [],
      gapChange: null,
      forecastPaused: true,
      forecast: null,
      balanceIssues: ['Missing transfer'],
    });
    await render(
      <QueryClientProvider client={queryClient}>
        <PlanScreen />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Coming up')).toBeOnTheScreen();
    expect(screen.getByText('Plan check paused')).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Add plan entry' }),
    );
    await waitFor(() =>
      expect(screen.getByLabelText('Plan entry name')).toBeOnTheScreen(),
    );
  });
});
