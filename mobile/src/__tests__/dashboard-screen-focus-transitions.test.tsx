import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react-native';
import DashboardScreen from '../../app/(app)/dashboard';
import type { DashboardStabilityResponse } from '../contracts/generated/types.gen';
import { getDashboardStability, getPlan } from '../lib/api';
import { useAuth } from '../lib/auth-state';
import { queryClient } from '../lib/query-client';

let onFocus: (() => void) | undefined;

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    onFocus = effect;
  },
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
  useAuth: jest.fn(),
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

const mockAuth = jest.mocked(useAuth);
const mockDashboard = jest.mocked(getDashboardStability);
const stability: DashboardStabilityResponse = {
  ok: true,
  balanceIssues: [],
  unassignedKobo: 45_000_000,
  checkedThrough: new Date().toISOString().slice(0, 10),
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
const missingGoal: DashboardStabilityResponse = {
  ok: true,
  goal: null,
  balanceIssues: [],
  unassignedKobo: 0,
  checkedThrough: new Date().toISOString().slice(0, 10),
  metrics: {
    daysRemaining: 0,
    remainingObligationKobo: 0,
    readinessPct: 0,
    paceRequiredMonthlyKobo: 0,
    safeToSpendKobo: 0,
    cashShortfallKobo: 0,
    stabilityScore: 80,
    status: 'stable',
    goalSavedKobo: 0,
    estimatedBalanceKobo: 0,
  },
};

const renderScreen = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <DashboardScreen />
    </QueryClientProvider>,
  );

describe('stability dashboard focus transitions', () => {
  beforeEach(() => {
    onFocus = undefined;
    queryClient.clear();
    jest.clearAllMocks();
    mockAuth.mockReturnValue({ token: 'session-token' } as never);
    mockDashboard.mockResolvedValue(stability);
    jest.mocked(getPlan).mockResolvedValue(emptyPlan as never);
  });

  it('paints new goal metrics after a focus refetch from a missing-goal cache', async () => {
    mockDashboard.mockResolvedValueOnce(missingGoal);
    await renderScreen();
    expect(await screen.findByText('You can spend today')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Set a goal' }),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/set aside/)).not.toBeOnTheScreen();

    mockDashboard.mockResolvedValueOnce(stability);
    await act(async () => onFocus?.());

    expect(await screen.findByText('Annual rent')).toBeOnTheScreen();
    expect(screen.getByText(/₦200,000.00 set aside/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Set a goal' })).toBeNull();
  });

  it('replaces cached metrics with the missing-goal state after a successful focus refetch', async () => {
    await renderScreen();
    expect(await screen.findByText(/₦200,000.00 set aside/)).toBeOnTheScreen();
    expect(screen.getByText('Annual rent')).toBeOnTheScreen();

    mockDashboard.mockResolvedValueOnce(missingGoal);
    await act(async () => onFocus?.());

    expect(
      await screen.findByRole('button', { name: 'Set a goal' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('You can spend today')).toBeOnTheScreen();
    expect(screen.queryByText(/set aside/)).not.toBeOnTheScreen();
    expect(screen.queryByText(/17%/)).not.toBeOnTheScreen();
    expect(screen.queryByText('Annual rent')).not.toBeOnTheScreen();
  });

  it('recovers from an initial load failure when the screen regains focus', async () => {
    mockDashboard.mockRejectedValue(new Error('Offline'));
    await renderScreen();
    expect(
      await screen.findByRole(
        'alert',
        {
          name: 'Could not load dashboard. Check your connection and retry.',
        },
        { timeout: 3_000 },
      ),
    ).toBeOnTheScreen();

    mockDashboard.mockResolvedValue(stability);
    jest.mocked(getPlan).mockResolvedValue(emptyPlan as never);
    await act(async () => onFocus?.());

    expect(await screen.findByText('Annual rent')).toBeOnTheScreen();
    expect(screen.getByText(/₦200,000.00 set aside/)).toBeOnTheScreen();
    expect(
      screen.queryByText(
        'Could not load dashboard. Check your connection and retry.',
      ),
    ).not.toBeOnTheScreen();
  });

  it('does not fetch stability while the session has no token, including on focus', async () => {
    mockAuth.mockReturnValue({ token: null } as never);
    await renderScreen();
    await act(async () => onFocus?.());

    expect(mockDashboard).not.toHaveBeenCalled();
  });
});
