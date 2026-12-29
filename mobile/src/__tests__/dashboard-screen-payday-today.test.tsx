import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import DashboardScreen from '../../app/(app)/dashboard';
import type { DashboardStabilityResponse } from '../contracts/generated/types.gen';
import { getDashboardStability, getPlan } from '../lib/api';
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
  createPlanEntry: jest.fn(),
  updatePlanEntry: jest.fn(),
  deletePlanEntry: jest.fn(),
}));

const stability: DashboardStabilityResponse = {
  ok: true,
  balanceIssues: [],
  unassignedKobo: 45_000_000,
  checkedThrough: '2027-02-01',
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

describe('dashboard payday today', () => {
  beforeEach(() => {
    queryClient.clear();
    jest.clearAllMocks();
    jest.mocked(getDashboardStability).mockResolvedValue(stability);
    jest.mocked(getPlan).mockResolvedValue({
      currency: 'NGN',
      updatedAt: null,
      entries: [{ id: 'pay' }],
      occurrences: [
        {
          entryId: 'pay',
          kind: 'income',
          name: 'Salary',
          amountKobo: 10_000_000,
          date: '2027-02-01',
          occurrenceOn: '2027-02-01',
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
        openingBalanceKobo: 0,
        remainingObligationKobo: 0,
        goalDueOn: '2027-08-20',
        occurrences: [],
        days: [],
        lowestKobo: 0,
        purchaseLimitKobo: 0,
      },
    } as never);
  });

  it('labels a payday that falls on the forecast day as today', async () => {
    await render(
      <QueryClientProvider client={queryClient}>
        <DashboardScreen />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Coming up')).toBeOnTheScreen();
    expect(screen.getByText('Today · payday')).toBeOnTheScreen();
    expect(screen.getByText('Salary')).toBeOnTheScreen();
  });
});
