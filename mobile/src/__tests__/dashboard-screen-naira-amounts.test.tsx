import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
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

describe('stability dashboard naira amounts', () => {
  beforeEach(() => {
    queryClient.clear();
    jest.clearAllMocks();
    mockDashboard.mockResolvedValue(stability);
    jest.mocked(getPlan).mockResolvedValue(emptyPlan as never);
  });

  it('converts kobo metrics to naira instead of showing raw ledger units', async () => {
    await render(
      <QueryClientProvider client={queryClient}>
        <DashboardScreen />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Annual rent')).toBeOnTheScreen();
    expect(screen.getByText('₦50,000.00')).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'See the numbers' }),
    );
    expect(screen.getByText('Goal amount ₦1,200,000.00')).toBeOnTheScreen();
    expect(
      screen.getByText('Money in your accounts ₦1,250,000.00'),
    ).toBeOnTheScreen();
    expect(screen.getByText('₦90,000.00')).toBeOnTheScreen();
    expect(screen.queryByText('120000000')).toBeNull();
    expect(screen.queryByText('5000000')).toBeNull();
    expect(screen.queryByText('9000000')).toBeNull();
  });
});
