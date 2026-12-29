import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import DashboardScreen from '../../app/(app)/dashboard';
import type { DashboardStabilityResponse } from '../contracts/generated/types.gen';
import { getDashboardStability, getPlan } from '../lib/api';
import { queryClient } from '../lib/query-client';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
  useRouter: () => ({ push: mockPush }),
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
const emptyPlan = {
  currency: 'NGN',
  updatedAt: null,
  entries: [],
  occurrences: [],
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
};
jest.mock('../lib/api', () => ({
  getDashboardStability: jest.fn(),
  getPlan: jest.fn(),
  createPlanEntry: jest.fn(),
  updatePlanEntry: jest.fn(),
  deletePlanEntry: jest.fn(),
}));

const mockDashboard = jest.mocked(getDashboardStability);
const missingGoal: DashboardStabilityResponse = {
  ok: true,
  goal: null,
  balanceIssues: [],
  unassignedKobo: 4_000_000,
  checkedThrough: new Date().toISOString().slice(0, 10),
  metrics: {
    daysRemaining: 0,
    remainingObligationKobo: 0,
    readinessPct: 0,
    paceRequiredMonthlyKobo: 0,
    safeToSpendKobo: 4_000_000,
    cashShortfallKobo: 0,
    stabilityScore: 80,
    status: 'stable',
    goalSavedKobo: 0,
    estimatedBalanceKobo: 4_000_000,
  },
};

const renderScreen = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <DashboardScreen />
    </QueryClientProvider>,
  );

describe('no-goal dashboard actions', () => {
  beforeEach(() => {
    mockPush.mockReset();
    queryClient.clear();
    jest.clearAllMocks();
    mockDashboard.mockResolvedValue(missingGoal);
    jest.mocked(getPlan).mockResolvedValue(emptyPlan as never);
  });

  it('opens recovery from the no-goal dashboard', async () => {
    await renderScreen();
    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'Recover when plans change',
      }),
    );
    expect(mockPush).toHaveBeenCalledWith('/(app)/recover');
  });

  it('reloads no-goal spending after pull to refresh', async () => {
    await renderScreen();
    expect(await screen.findByText('₦40,000.00')).toBeOnTheScreen();
    mockDashboard.mockResolvedValueOnce({
      ...missingGoal,
      metrics: {
        ...missingGoal.metrics,
        safeToSpendKobo: 5_500_000,
        estimatedBalanceKobo: 5_500_000,
      },
    });
    const refresh = screen.getByTestId('dashboard-refresh').props
      .refreshControl as React.ReactElement<{ onRefresh: () => void }>;
    await act(async () => refresh.props.onRefresh());
    expect(await screen.findByText('₦55,000.00')).toBeOnTheScreen();
    expect(getPlan).toHaveBeenCalledTimes(2);
  });
});
