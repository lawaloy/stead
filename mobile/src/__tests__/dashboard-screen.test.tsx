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
import { getDashboardStability, getPlan } from '../lib/api';
import { queryClient } from '../lib/query-client';

let onFocus: (() => void) | undefined;
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    onFocus = effect;
  },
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

describe('stability dashboard screen', () => {
  beforeEach(() => {
    onFocus = undefined;
    mockPush.mockReset();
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
    expect(screen.getByText('Needs a closer look')).toBeOnTheScreen();
    expect(screen.getByText(/₦200,000.00 set aside/)).toBeOnTheScreen();
    expect(screen.getByText('You can spend today')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Plan entry name')).toBeNull();
    expect(screen.queryByLabelText('Purchase price in naira')).toBeNull();

    mockDashboard.mockResolvedValueOnce({
      ...stability,
      metrics: {
        ...stability.metrics,
        readinessPct: 25,
        stabilityScore: 71,
        goalSavedKobo: 30_000_000,
      },
    });
    const refresh = screen.getByTestId('dashboard-refresh').props
      .refreshControl as React.ReactElement<{ onRefresh: () => void }>;
    await act(async () => refresh.props.onRefresh());
    expect(await screen.findByText(/₦300,000.00 set aside/)).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'See the numbers' }),
    );
    expect(screen.getByText('How steady this looks: 71')).toBeOnTheScreen();
    expect(getPlan).toHaveBeenCalledTimes(2);
  });

  it('shows a short payday state from the saved forecast', async () => {
    jest.mocked(getPlan).mockResolvedValue({
      ...emptyPlan,
      entries: [{ id: 'loan' }],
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
      forecast: {
        ...emptyPlan.forecast,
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
      await screen.findByText(
        /Helping today would leave ₦20,000.00 uncovered on 16 Feb 2027/,
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("You're short")).toBeOnTheScreen();
  });

  it('lists dated plan items through the next payday', async () => {
    jest.mocked(getPlan).mockResolvedValue({
      ...emptyPlan,
      entries: [{ id: 'loan' }],
      occurrences: [
        {
          entryId: 'food',
          kind: 'essential',
          name: 'Essentials',
          amountKobo: 7_000_000,
          date: '2027-02-01',
          occurrenceOn: '2027-02-01',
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
          entryId: 'goal',
          kind: 'goal',
          name: 'School fees',
          amountKobo: 1_000_000,
          date: '2027-02-10',
          occurrenceOn: '2027-02-10',
          overdue: false,
        },
      ],
      forecast: {
        ...emptyPlan.forecast,
        today: '2027-02-01',
        lowestKobo: 3_000_000,
        occurrences: [],
      },
    } as never);
    await renderScreen();
    expect(await screen.findByText('Coming up')).toBeOnTheScreen();
    expect(screen.getByText('Today')).toBeOnTheScreen();
    expect(screen.getByText('15 Feb · payday')).toBeOnTheScreen();
    expect(screen.getByText('Loan')).toBeOnTheScreen();
    expect(screen.getByText("You're steady")).toBeOnTheScreen();
    expect(screen.getByText(/Payday 15 Feb/)).toBeOnTheScreen();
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
    expect(await screen.findByText(/₦200,000.00 set aside/)).toBeOnTheScreen();

    mockDashboard.mockResolvedValueOnce({
      ...stability,
      metrics: {
        ...stability.metrics,
        readinessPct: 20,
        stabilityScore: 16,
        goalSavedKobo: 24_000_000,
      },
    });
    await act(async () => onFocus?.());
    expect(await screen.findByText(/₦240,000.00 set aside/)).toBeOnTheScreen();
    expect(mockDashboard).toHaveBeenCalledTimes(2);
  });

  it('opens the plan and what-if from the first screen', async () => {
    await renderScreen();
    await fireEvent.press(
      await screen.findByRole('button', {
        name: 'See what happens if payday is late',
      }),
    );
    expect(mockPush).toHaveBeenCalledWith('/(app)/what-if');
    await fireEvent.press(
      screen.getByRole('button', { name: 'Recover when plans change' }),
    );
    expect(mockPush).toHaveBeenCalledWith('/(app)/recover');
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
    expect(await screen.findByText('At risk')).toBeOnTheScreen();
    expect(screen.getByText(/₦1,205,000.00 more to cover/)).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'See the numbers' }),
    );
    expect(
      screen.getByText('Money in your accounts -₦5,000.00'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Amount still to set aside')).toBeOnTheScreen();
    expect(screen.queryByText('Required Monthly Pace')).toBeNull();
  });

  it('keeps cached metrics when a focus refresh fails', async () => {
    await renderScreen();
    expect(await screen.findByText(/₦200,000.00 set aside/)).toBeOnTheScreen();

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
    expect(screen.getByText(/₦200,000.00 set aside/)).toBeOnTheScreen();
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
    expect(
      screen.queryByRole('button', {
        name: 'See what happens if payday is late',
      }),
    ).toBeNull();
    mockDashboard.mockResolvedValueOnce(stability);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('₦50,000.00')).toBeOnTheScreen();
  });

  const missingGoal = {
    ok: true as const,
    goal: null,
    balanceIssues: [] as string[],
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
      status: 'stable' as const,
      goalSavedKobo: 0,
      estimatedBalanceKobo: 4_000_000,
    },
  };

  it('shows commitment-aware spending guidance when no goal is active', async () => {
    mockDashboard.mockResolvedValue(missingGoal);
    await renderScreen();

    expect(await screen.findByText('You can spend today')).toBeOnTheScreen();
    expect(screen.getByText('₦40,000.00')).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Set a goal' }),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/set aside/)).not.toBeOnTheScreen();
    expect(screen.queryByLabelText('Purchase price in naira')).toBeNull();
  });

  it('keeps the missing-goal status when a focus refresh fails', async () => {
    mockDashboard.mockResolvedValue(missingGoal);
    await renderScreen();
    expect(await screen.findByText('You can spend today')).toBeOnTheScreen();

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

    expect(screen.getByText('You can spend today')).toBeOnTheScreen();
    expect(screen.queryByText(/set aside/)).not.toBeOnTheScreen();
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

  it('keeps a legacy empty dashboard message when the API returns ok false', async () => {
    mockDashboard.mockResolvedValue({
      ok: false,
      message: 'No active goal found',
    });
    await renderScreen();
    expect(await screen.findByText('No active goal found')).toBeOnTheScreen();
  });

  it('pauses no-goal spending until balances are checked', async () => {
    mockDashboard.mockResolvedValue({
      ...missingGoal,
      balanceIssues: ['Add an account'],
      checkedThrough: null,
    });
    await renderScreen();
    expect(
      await screen.findByText('Spending estimate paused'),
    ).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Check balances' }),
    );
    expect(mockPush).toHaveBeenCalledWith('/(app)/balances');
    await fireEvent.press(screen.getByRole('button', { name: 'Set a goal' }));
    expect(mockPush).toHaveBeenCalledWith('/(app)/goal');
  });

  it('sends the customer to balances when spending is paused', async () => {
    mockDashboard.mockResolvedValue({
      ...stability,
      balanceIssues: ['Missing transfer'],
      checkedThrough: null,
    });
    await renderScreen();
    expect(await screen.findByText('Missing transfer')).toBeOnTheScreen();
    expect(screen.getByText('You can spend today')).toBeOnTheScreen();
    expect(screen.getByText('Spending estimate paused')).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Check balances' }),
    );
    expect(mockPush).toHaveBeenCalledWith('/(app)/balances');
  });

  it('retries a failed saved-plan read from the first screen', async () => {
    jest.mocked(getPlan).mockRejectedValue(new Error('Offline'));
    await renderScreen();
    expect(
      await screen.findByText(
        'Could not load your saved plan. Check your connection and retry.',
        {},
        { timeout: 3_000 },
      ),
    ).toBeOnTheScreen();
    jest.mocked(getPlan).mockResolvedValue(emptyPlan as never);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByText('Add income to see the next payday.'),
    ).toBeOnTheScreen();
  });
});
