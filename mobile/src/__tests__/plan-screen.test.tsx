import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import PlanScreen from '../../app/(app)/plan';
import type { DashboardStabilityResponse } from '../contracts/generated/types.gen';
import {
  confirmPlanMatch,
  createPlanEntry,
  deletePlanEntry,
  deletePlanMatch,
  getDashboardStability,
  getPlan,
  skipPlanMatch,
  updatePlanEntry,
} from '../lib/api';
import { queryClient } from '../lib/query-client';
import { shiftDateInput } from '../lib/transactions';
import { chooseDate } from './choose-date';

jest.mock('expo-router', () => ({
  useFocusEffect: () => undefined,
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
  confirmPlanMatch: jest.fn(),
  skipPlanMatch: jest.fn(),
  deletePlanMatch: jest.fn(),
}));

const today = new Date().toISOString().slice(0, 10);
const loanDueOn = shiftDateInput(today, 2);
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

const loanPlan = {
  currency: 'NGN',
  updatedAt: '2027-02-01T12:00:00.000Z',
  entries: [
    {
      id: 'loan',
      userId: 'user_1',
      kind: 'repayment',
      name: 'Loan',
      amountKobo: 5_000_000,
      startsOn: loanDueOn,
      dueOn: loanDueOn,
      cadence: 'one_off',
      endsOn: null,
      goalId: null,
      createdAt: '2027-02-01T12:00:00.000Z',
      updatedAt: '2027-02-01T12:00:00.000Z',
    },
  ],
  occurrences: [
    {
      entryId: 'loan',
      kind: 'repayment',
      name: 'Loan',
      amountKobo: 5_000_000,
      date: loanDueOn,
      occurrenceOn: loanDueOn,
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
    openingBalanceKobo: 125_000_000,
    remainingObligationKobo: 100_000_000,
    goalDueOn: '2027-08-20',
    occurrences: [],
    days: [],
    lowestKobo: 3_000_000,
    purchaseLimitKobo: 3_000_000,
  },
};

describe('plan screen', () => {
  beforeEach(() => {
    queryClient.clear();
    jest.clearAllMocks();
    jest.mocked(getDashboardStability).mockResolvedValue(stability);
    jest.mocked(getPlan).mockResolvedValue(loanPlan as never);
  });

  it('shows the original due date and handles an outdated payment match', async () => {
    jest.mocked(getPlan).mockResolvedValue({
      ...loanPlan,
      occurrences: [
        {
          ...loanPlan.occurrences[0],
          occurrenceOn: '2026-01-16',
          overdue: true,
        },
      ],
      matchSuggestions: [
        {
          name: 'Loan',
          transactionId: 'tx',
          planEntryId: 'loan',
          amountKobo: 5000000,
          date: '2026-02-01',
          occurrenceOn: '2026-01-16',
        },
      ],
    } as never);
    jest.mocked(confirmPlanMatch).mockRejectedValueOnce(new Error('edited'));
    await render(
      <QueryClientProvider client={queryClient}>
        <PlanScreen />
      </QueryClientProvider>,
    );
    expect(
      await screen.findByText(/due 16 Jan 2026 is still reserved/),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Match Loan'));
    expect(
      await screen.findByText(/Could not update this payment match/),
    ).toBeOnTheScreen();
  });

  it('keeps the add form closed until asked, then saves plan edits', async () => {
    await render(
      <QueryClientProvider client={queryClient}>
        <PlanScreen />
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Loan')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Plan entry name')).toBeNull();

    jest.mocked(createPlanEntry).mockResolvedValue({} as never);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Add plan entry' }),
    );
    await fireEvent.changeText(screen.getByLabelText('Plan entry name'), 'Pay');
    await fireEvent.changeText(
      screen.getByLabelText('Plan entry amount in naira'),
      '100000',
    );
    const payday = shiftDateInput(today, 1);
    await chooseDate('Plan entry date', payday);
    await fireEvent.press(screen.getByRole('button', { name: 'Kind Income' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save entry' }));
    await waitFor(() =>
      expect(createPlanEntry).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'income', dueOn: payday }),
        expect.anything(),
      ),
    );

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
    await fireEvent.press(screen.getByRole('button', { name: 'Delete Loan' }));
    await waitFor(() =>
      expect(deletePlanEntry).toHaveBeenCalledWith('loan', expect.anything()),
    );
  });

  it('lets the customer match, keep separate, or unmatch a recorded payment', async () => {
    jest.mocked(getPlan).mockResolvedValue({
      ...loanPlan,
      matchSuggestions: [
        {
          transactionId: 'tx_1',
          planEntryId: 'loan',
          occurrenceOn: loanDueOn,
          name: 'Loan',
          amountKobo: 5_000_000,
          date: loanDueOn,
        },
      ],
      matches: [
        {
          id: 'match_1',
          transactionId: 'tx_2',
          planEntryId: 'loan',
          occurrenceOn: loanDueOn,
          source: 'auto',
        },
      ],
      gapChange: {
        explanation:
          'Matched Loan to recorded payments so those amounts are counted once.',
        previousFirstGap: null,
        currentFirstGap: null,
      },
    } as never);
    jest.mocked(confirmPlanMatch).mockResolvedValue({
      id: 'match_2',
      transactionId: 'tx_1',
      planEntryId: 'loan',
      occurrenceOn: loanDueOn,
      source: 'manual',
    });
    jest.mocked(skipPlanMatch).mockResolvedValue({ ok: true });
    jest.mocked(deletePlanMatch).mockResolvedValue({ ok: true, id: 'match_1' });

    await render(
      <QueryClientProvider client={queryClient}>
        <PlanScreen />
      </QueryClientProvider>,
    );
    expect(
      await screen.findByText(
        'Matched Loan to recorded payments so those amounts are counted once.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Match Loan' }));
    await waitFor(() =>
      expect(confirmPlanMatch).toHaveBeenCalledWith(
        {
          transactionId: 'tx_1',
          planEntryId: 'loan',
          occurrenceOn: loanDueOn,
        },
        expect.anything(),
      ),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Keep Loan separate' }),
    );
    await waitFor(() =>
      expect(skipPlanMatch).toHaveBeenCalledWith(
        {
          transactionId: 'tx_1',
          planEntryId: 'loan',
          occurrenceOn: loanDueOn,
        },
        expect.anything(),
      ),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Unmatch Loan' }));
    await waitFor(() =>
      expect(deletePlanMatch).toHaveBeenCalledWith(
        'match_1',
        expect.anything(),
      ),
    );
  });

  it('retries a failed plan read', async () => {
    jest.mocked(getPlan).mockRejectedValue(new Error('Offline'));
    await render(
      <QueryClientProvider client={queryClient}>
        <PlanScreen />
      </QueryClientProvider>,
    );
    expect(
      await screen.findByText(
        'Could not load your saved plan. Check your connection and retry.',
        {},
        { timeout: 3_000 },
      ),
    ).toBeOnTheScreen();
    jest.mocked(getPlan).mockResolvedValue(loanPlan as never);
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText(/Repayment · One-off/)).toBeOnTheScreen();
  });
});
