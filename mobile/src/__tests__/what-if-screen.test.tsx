import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import WhatIfScreen from '../../app/(app)/what-if';
import type { DashboardStabilityResponse } from '../contracts/generated/types.gen';
import { getDashboardStability, getPlan } from '../lib/api';
import { queryClient } from '../lib/query-client';
import { shiftDateInput } from '../lib/transactions';
import { chooseDate } from './choose-date';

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
const today = new Date().toISOString().slice(0, 10);
const rentDueOn = shiftDateInput(today, 1);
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
    goalDueOn: rentDueOn,
    occurrences: [],
    days: [],
    lowestKobo: 0,
    purchaseLimitKobo: 0,
  },
};
jest.mock('../lib/api', () => ({
  getDashboardStability: jest.fn(),
  getPlan: jest.fn(),
}));

const mockDashboard = jest.mocked(getDashboardStability);
const stability: DashboardStabilityResponse = {
  ok: true,
  balanceIssues: [],
  unassignedKobo: 45_000_000,
  checkedThrough: today,
  goal: {
    id: 'goal_1',
    name: 'Annual rent',
    amountTotalKobo: 120_000_000,
    dueDate: rentDueOn + 'T12:00:00.000Z',
    monthlyIncomeKobo: null,
  },
  metrics: {
    daysRemaining: 1,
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

const renderScreen = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <WhatIfScreen />
    </QueryClientProvider>,
  );

describe('what-if screen', () => {
  beforeEach(() => {
    mockPush.mockReset();
    queryClient.clear();
    jest.clearAllMocks();
    mockDashboard.mockResolvedValue(stability);
    jest.mocked(getPlan).mockResolvedValue(emptyPlan as never);
  });

  it('withholds the purchase preview when commitments cannot be loaded', async () => {
    jest.mocked(getPlan).mockRejectedValue(new Error('offline'));
    await renderScreen();
    expect(
      await screen.findByText(
        /Could not load your saved plan/,
        {},
        { timeout: 3500 },
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByLabelText('Purchase price in naira')).toBeNull();
  });
  it('shows the saved plan outcome before a change is tried', async () => {
    jest.mocked(getPlan).mockResolvedValue({
      ...emptyPlan,
      forecast: {
        ...emptyPlan.forecast!,
        lowestKobo: -2_000_000,
        firstGap: {
          date: '2027-02-16',
          names: ['Loan'],
          amountKobo: 2_000_000,
        },
      },
    } as never);
    await renderScreen();
    expect(
      await screen.findByText('Saved plan is short on 16 Feb 2027.'),
    ).toBeOnTheScreen();
  });

  it('checks a purchase and other bills to the kobo without another request', async () => {
    await renderScreen();
    const price = await screen.findByLabelText('Purchase price in naira');
    const bills = screen.getByLabelText(
      'Other upcoming bills in naira, optional',
    );
    expect(screen.queryByLabelText('Bill 1 amount in naira')).toBeNull();
    await fireEvent.changeText(price, '40,000');
    await fireEvent.changeText(bills, '0.00');
    expect(
      screen.getByText(/₦10,000.00 left above the target/),
    ).toBeOnTheScreen();
    await fireEvent.changeText(bills, '10000');
    expect(screen.getByText(/cover the target exactly/)).toBeOnTheScreen();
    await fireEvent.changeText(price, '40000.01');
    expect(screen.getByText(/₦0.01 short of the target/)).toBeOnTheScreen();
    expect(screen.getByText(/up to ₦40,000.00/)).toBeOnTheScreen();
    await fireEvent.changeText(bills, '');
    expect(
      screen.getByText(/₦9,999.99 left above the target/),
    ).toBeOnTheScreen();
    expect(mockDashboard).toHaveBeenCalledTimes(1);
  });

  it('shows the first bill at risk when income is delayed, even without a purchase', async () => {
    await renderScreen();
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Add bill' }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/Bill 1 needs/);
    await fireEvent.changeText(
      screen.getByLabelText('Bill 1 amount in naira'),
      '70,000',
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/later date/);
    await fireEvent.changeText(screen.getByLabelText('Bill 1 name'), 'Tuition');
    // Keep rent due before both paydays so only the timing of pay changes the gap.
    const tuitionDueOn = shiftDateInput(rentDueOn, 2);
    await chooseDate('Bill 1 date', tuitionDueOn);
    expect(screen.getByText(/₦20,000.00 short for Tuition/)).toBeOnTheScreen();
    expect(screen.getByText(/Largest gap/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add income' }));
    await fireEvent.changeText(
      screen.getByLabelText('Income 2 amount in naira'),
      '100000',
    );
    await chooseDate('Income 2 date', shiftDateInput(tuitionDueOn, -1));
    expect(screen.getByText(/Everything listed still fits/)).toBeOnTheScreen();
    expect(screen.getByText(/Your saved plan is unchanged/)).toBeOnTheScreen();
    expect(
      screen.getByText(/Saved plan lowest balance before payday/),
    ).toBeOnTheScreen();
    const price = screen.getByLabelText('Purchase price in naira');
    await fireEvent.changeText(price, '60000');
    expect(
      screen.getByText(/Reducing today’s purchase to ₦50,000.00/),
    ).toBeOnTheScreen();
    await fireEvent.changeText(price, '');
    await chooseDate('Income 2 date', shiftDateInput(tuitionDueOn, 1));
    expect(screen.getByText(/₦20,000.00 short for Tuition/)).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Adjust Tuition' }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Remove Bill 1' }),
    );
    expect(screen.queryByText(/short for Tuition/)).toBeNull();
    expect(mockDashboard).toHaveBeenCalledTimes(1);
  });

  it('adds a purchase to the existing cash gap even with unassigned money', async () => {
    mockDashboard.mockResolvedValueOnce({
      ...stability,
      metrics: {
        ...stability.metrics,
        safeToSpendKobo: 0,
        cashShortfallKobo: 5_000_000,
        estimatedBalanceKobo: 115_000_000,
      },
    });
    await renderScreen();
    await fireEvent.changeText(
      await screen.findByLabelText('Purchase price in naira'),
      '20,000',
    );
    expect(
      screen.getByText(/₦70,000.00 short of the target/),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/A purchase of up to/)).toBeNull();
  });

  it('removes a previous estimate for invalid, unsafe or cleared inputs', async () => {
    await renderScreen();
    const price = await screen.findByLabelText('Purchase price in naira');
    const bills = screen.getByLabelText(
      'Other upcoming bills in naira, optional',
    );
    await fireEvent.changeText(price, '10');
    expect(screen.getByText(/left above the target/)).toBeOnTheScreen();
    await fireEvent.changeText(bills, '-10');
    expect(screen.getByRole('alert')).toHaveTextContent(
      /valid amount for bills/,
    );
    expect(screen.queryByText(/left above the target/)).toBeNull();
    await fireEvent.changeText(bills, '');
    await fireEvent.changeText(price, '1,25');
    expect(screen.getByRole('alert')).toHaveTextContent(
      /positive purchase price/,
    );
    await fireEvent.changeText(price, '90071992547409.91');
    await fireEvent.changeText(bills, '50001');
    expect(screen.getByRole('alert')).toHaveTextContent(/too large/);
    await fireEvent.changeText(price, '');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(/₦1.00 short of the target/)).toBeOnTheScreen();
    await fireEvent.changeText(bills, '');
    expect(screen.queryByText(/short of the target/)).toBeNull();
  });

  it('pauses the preview until balances are checked', async () => {
    mockDashboard.mockResolvedValue({
      ...stability,
      balanceIssues: ['Missing transfer'],
      checkedThrough: null,
    });
    await renderScreen();
    expect(
      await screen.findByText('Check balances before trying a change.'),
    ).toBeOnTheScreen();
    expect(screen.queryByLabelText('Purchase price in naira')).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Check balances' }),
    );
    expect(mockPush).toHaveBeenCalledWith('/(app)/balances');
  });

  it('resets scenario edits and explains the calculation rules on request', async () => {
    await renderScreen();
    await fireEvent.changeText(
      await screen.findByLabelText('Purchase price in naira'),
      '10000',
    );
    expect(screen.getByText(/left above the target/)).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Reset what-if' }),
    );
    expect(screen.queryByText(/left above the target/)).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: 'How this works' }),
    );
    expect(screen.getByText('Goal savings stay protected.')).toBeOnTheScreen();
  });

  it('shows a legacy empty dashboard message', async () => {
    mockDashboard.mockResolvedValue({
      ok: false,
      message: 'No active goal found',
    });
    await renderScreen();
    expect(await screen.findByText('No active goal found')).toBeOnTheScreen();
  });

  it('still previews commitments when no goal is active', async () => {
    mockDashboard.mockResolvedValue({
      ...stability,
      goal: null,
      metrics: {
        ...stability.metrics,
        remainingObligationKobo: 0,
        goalSavedKobo: 0,
        cashShortfallKobo: 0,
      },
    });
    await renderScreen();
    expect(
      await screen.findByLabelText('Purchase price in naira'),
    ).toBeOnTheScreen();
  });

  it('retries a failed dashboard read', async () => {
    mockDashboard.mockRejectedValue(new Error('Offline'));
    await renderScreen();
    expect(
      await screen.findByText(
        'Could not load dashboard. Check your connection and retry.',
        {},
        { timeout: 3_000 },
      ),
    ).toBeOnTheScreen();
    mockDashboard.mockResolvedValue(stability);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByLabelText('Purchase price in naira'),
    ).toBeOnTheScreen();
  });
});
