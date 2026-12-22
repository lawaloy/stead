import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import DashboardScreen from '../../app/(app)/dashboard';
import type { DashboardStabilityResponse } from '../contracts/generated/types.gen';
import {
  createPlanEntry,
  deletePlanEntry,
  getDashboardStability,
  getPlan,
  updatePlanEntry,
} from '../lib/api';
import { queryClient } from '../lib/query-client';

let onFocus: (() => void) | undefined;

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    onFocus = effect;
  },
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
  forecastPaused: false,
  balanceIssues: [],
  forecast: {
    calculationVersion: 'cash-flow-preview-v1',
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

const renderScreen = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <DashboardScreen />
    </QueryClientProvider>,
  );

const expandWhatIf = async () => {
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Try a what-if' }),
  );
};

describe('stability dashboard screen', () => {
  beforeEach(() => {
    onFocus = undefined;
    queryClient.clear();
    jest.clearAllMocks();
    mockDashboard.mockResolvedValue(stability);
    jest.mocked(getPlan).mockResolvedValue(emptyPlan as never);
  });

  it('shows loading, populated metrics, and recalculates after refresh', async () => {
    let release!: (value: DashboardStabilityResponse) => void;
    mockDashboard.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    await renderScreen();
    expect(
      screen.getByRole('progressbar', {
        name: 'Loading stability metrics...',
      }),
    ).toBeOnTheScreen();

    await act(async () => release(stability));
    expect(await screen.findByText('Annual rent')).toBeOnTheScreen();
    expect(screen.getByText('WARNING')).toBeOnTheScreen();
    expect(screen.getByText('17%')).toBeOnTheScreen();
    expect(screen.getByText('65')).toBeOnTheScreen();

    mockDashboard.mockResolvedValueOnce({
      ...stability,
      metrics: { ...stability.metrics, readinessPct: 25, stabilityScore: 71 },
    });
    const refresh = screen.getByTestId('dashboard-refresh').props
      .refreshControl as React.ReactElement<{ onRefresh: () => void }>;
    await act(async () => refresh.props.onRefresh());
    expect(await screen.findByText('25%')).toBeOnTheScreen();
    expect(screen.getByText('71')).toBeOnTheScreen();
    expect(getPlan).toHaveBeenCalledTimes(2);
  });

  it('refetches stability when the screen regains focus', async () => {
    let release!: (value: DashboardStabilityResponse) => void;
    mockDashboard.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    await renderScreen();

    await act(async () => onFocus?.());
    expect(mockDashboard).toHaveBeenCalledTimes(1);

    await act(async () => release(stability));
    expect(await screen.findByText('17%')).toBeOnTheScreen();

    mockDashboard.mockResolvedValueOnce({
      ...stability,
      metrics: { ...stability.metrics, readinessPct: 20, stabilityScore: 16 },
    });
    await act(async () => onFocus?.());
    expect(await screen.findByText('20%')).toBeOnTheScreen();
    expect(screen.getByText('16')).toBeOnTheScreen();
    expect(mockDashboard).toHaveBeenCalledTimes(2);
  });

  it('checks a purchase and other bills to the kobo without another request', async () => {
    await renderScreen();
    await expandWhatIf();
    const price = await screen.findByLabelText('Purchase price in naira');
    const bills = screen.getByLabelText(
      'Other upcoming bills in naira, optional',
    );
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
    expect(screen.getByText('₦50,000.00')).toBeOnTheScreen();
    expect(mockDashboard).toHaveBeenCalledTimes(1);
  });

  it('shows the first bill at risk when income is delayed, even without a purchase', async () => {
    await renderScreen();
    await expandWhatIf();
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Add bill' }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/Bill 1 needs/);
    await fireEvent.changeText(
      screen.getByLabelText('Bill 1 amount in naira'),
      '70,000',
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/YYYY-MM-DD/);
    await fireEvent.changeText(screen.getByLabelText('Bill 1 name'), 'Tuition');
    await fireEvent.changeText(
      screen.getByLabelText('Bill 1 date'),
      '2099-01-15',
    );
    expect(screen.getByText(/₦20,000.00 short for Tuition/)).toBeOnTheScreen();
    expect(screen.getByText(/Largest gap/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add income' }));
    await fireEvent.changeText(
      screen.getByLabelText('Income 2 amount in naira'),
      '100000',
    );
    await fireEvent.changeText(
      screen.getByLabelText('Income 2 date'),
      '2099-01-14',
    );
    expect(screen.getByText(/All listed commitments fit/)).toBeOnTheScreen();
    expect(
      screen.getByText(/before other bills and excludes future pay/),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(/without changing your saved plan/),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Tracked balance: ₦1,250,000.00'),
    ).toBeOnTheScreen();
    expect(screen.getByText('₦50,000.00')).toBeOnTheScreen();
    const price = screen.getByLabelText('Purchase price in naira');
    await fireEvent.changeText(price, '60000');
    expect(
      screen.getByText(/Reducing today’s purchase to ₦50,000.00/),
    ).toBeOnTheScreen();
    await fireEvent.changeText(price, '');
    await fireEvent.changeText(
      screen.getByLabelText('Income 2 date'),
      '2099-01-16',
    );
    expect(
      screen.getByText(/First gap .*₦20,000.00 short for Tuition/),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Adjust Tuition' }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Remove Bill 1' }),
    );
    expect(screen.queryByText(/First gap/)).toBeNull();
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
    expect(
      await screen.findByText(/₦50,000.00 more to cover/),
    ).toBeOnTheScreen();
    await expandWhatIf();
    await fireEvent.changeText(
      screen.getByLabelText('Purchase price in naira'),
      '20,000',
    );
    expect(
      screen.getByText(/₦70,000.00 short of the target/),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/A purchase of up to/)).toBeNull();
  });

  it('removes a previous estimate for invalid, unsafe or cleared inputs', async () => {
    await renderScreen();
    await expandWhatIf();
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

  it('shows the immediate gap and a negative tracked balance when the goal is due', async () => {
    mockDashboard.mockResolvedValueOnce({
      ...stability,
      metrics: {
        ...stability.metrics,
        daysRemaining: 0,
        safeToSpendKobo: 0,
        estimatedBalanceKobo: -500_000,
        cashShortfallKobo: 120_500_000,
        readinessPct: 0,
        remainingObligationKobo: 120_000_000,
        paceRequiredMonthlyKobo: 120_000_000,
        stabilityScore: 0,
        status: 'critical',
      },
    });
    await renderScreen();
    expect(
      await screen.findByText('Tracked balance: -₦5,000.00'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Amount still to set aside')).toBeOnTheScreen();
    expect(screen.getByText(/₦1,205,000.00 more to cover/)).toBeOnTheScreen();
    expect(screen.queryByText('Required Monthly Pace')).toBeNull();
  });

  it('keeps cached metrics when a focus refresh fails', async () => {
    await renderScreen();
    expect(await screen.findByText('17%')).toBeOnTheScreen();
    await expandWhatIf();
    await fireEvent.changeText(
      screen.getByLabelText('Purchase price in naira'),
      '100',
    );

    mockDashboard.mockRejectedValue(new Error('Offline'));
    await act(async () => {
      onFocus?.();
    });
    await waitFor(() => expect(mockDashboard).toHaveBeenCalledTimes(3), {
      timeout: 4_000,
    });
    await act(async () => {
      await Promise.allSettled(
        mockDashboard.mock.results.map((result) => result.value),
      );
    });

    expect(screen.getByText('Annual rent')).toBeOnTheScreen();
    expect(screen.getByText('17%')).toBeOnTheScreen();
    expect(
      await screen.findByRole(
        'alert',
        {
          name: 'Could not refresh dashboard. Showing your last saved metrics.',
        },
        { timeout: 3_000 },
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText('₦50,000.00')).toBeNull();
    expect(screen.queryByLabelText('Purchase price in naira')).toBeNull();
    expect(screen.queryByText(/left above the target/)).toBeNull();
    mockDashboard.mockResolvedValueOnce(stability);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    await expandWhatIf();
    expect(
      await screen.findByLabelText('Purchase price in naira'),
    ).toHaveDisplayValue('');
  });

  it('shows a missing-goal state instead of fabricated metrics', async () => {
    mockDashboard.mockResolvedValue({
      ok: false,
      message: 'No active goal found',
    });
    await renderScreen();

    expect(await screen.findByText('No active goal found')).toBeOnTheScreen();
    expect(screen.queryByText('Readiness')).not.toBeOnTheScreen();
    expect(screen.queryByLabelText('Purchase price in naira')).toBeNull();
  });

  it('keeps the missing-goal status when a focus refresh fails', async () => {
    mockDashboard.mockResolvedValue({
      ok: false,
      message: 'No active goal found',
    });
    await renderScreen();
    expect(await screen.findByText('No active goal found')).toBeOnTheScreen();

    mockDashboard.mockRejectedValue(new Error('Offline'));
    await act(async () => {
      onFocus?.();
    });
    await waitFor(() => expect(mockDashboard).toHaveBeenCalledTimes(3), {
      timeout: 4_000,
    });
    await act(async () => {
      await Promise.allSettled(
        mockDashboard.mock.results.map((result) => result.value),
      );
    });

    expect(screen.getByText('No active goal found')).toBeOnTheScreen();
    expect(screen.queryByText('Readiness')).not.toBeOnTheScreen();
    expect(
      await screen.findByRole(
        'alert',
        {
          name: 'Could not refresh dashboard. Showing your last saved status.',
        },
        { timeout: 3_000 },
      ),
    ).toBeOnTheScreen();
  });

  it('shows a failed-read state with an accessible retry action', async () => {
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
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() =>
      expect(screen.getByText('Annual rent')).toBeOnTheScreen(),
    );
  });

  it('retries a failed saved-plan read and saves plan edits through the API', async () => {
    jest.mocked(getPlan).mockRejectedValue(new Error('Offline'));
    await renderScreen();
    expect(
      await screen.findByText(
        'Could not load your saved plan. Check your connection and retry.',
        {},
        { timeout: 3_000 },
      ),
    ).toBeOnTheScreen();
    jest.mocked(getPlan).mockResolvedValue({
      ...emptyPlan,
      entries: [
        {
          id: 'loan',
          userId: 'user_1',
          kind: 'repayment',
          name: 'Loan',
          amountKobo: 5_000_000,
          startsOn: '2099-01-16',
          dueOn: '2099-01-16',
          cadence: 'one_off',
          endsOn: null,
          goalId: null,
          createdAt: '2027-02-01T12:00:00.000Z',
          updatedAt: '2027-02-01T12:00:00.000Z',
        },
      ],
    } as never);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/Repayment · One-off/)).toBeOnTheScreen();

    jest.mocked(createPlanEntry).mockResolvedValue({} as never);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Add plan entry' }),
    );
    await fireEvent.changeText(screen.getByLabelText('Plan entry name'), 'Pay');
    await fireEvent.changeText(
      screen.getByLabelText('Plan entry amount in naira'),
      '100000',
    );
    await fireEvent.changeText(
      screen.getByLabelText('Plan entry date'),
      '2099-01-15',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Kind Income' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save entry' }));
    await waitFor(() => expect(createPlanEntry).toHaveBeenCalled());

    jest.mocked(updatePlanEntry).mockRejectedValueOnce(new Error('nope'));
    await fireEvent.press(
      screen.getByRole('button', { name: 'Loan, -₦50,000.00' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText(
        'Could not save the plan. Check the entry and retry.',
      ),
    ).toBeOnTheScreen();

    jest.mocked(deletePlanEntry).mockResolvedValue({ ok: true, id: 'loan' });
    await fireEvent.press(
      screen.getByRole('button', { name: 'Loan, -₦50,000.00' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Delete Loan' }));
    await waitFor(() =>
      expect(deletePlanEntry).toHaveBeenCalledWith('loan', expect.anything()),
    );
  });
});
