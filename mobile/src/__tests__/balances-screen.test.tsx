import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import BalancesScreen from '../../app/(app)/balances';
import DashboardScreen from '../../app/(app)/dashboard';
import AddTransactionScreen from '../../app/(app)/add-transaction';
import TransactionsScreen from '../../app/(app)/transactions';
import ImportScreen from '../../app/(app)/import-transactions';
import {
  getBalances,
  saveBalance,
  keepSeparatePayments,
  getDashboardStability,
  getPlan,
  createTransaction,
  getActiveGoal,
  listTransactions,
  updateTransaction,
  previewTransactionImport,
  confirmTransactionImport,
} from '../lib/api';
import { pickTransactionCsv } from '../lib/transaction-import-file';
import type {
  BalanceSheet,
  Transaction,
} from '../contracts/generated/types.gen';
import { queryClient } from '../lib/query-client';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView:
    jest.requireActual<typeof import('react-native')>('react-native').View,
}));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  Link: ({ children }: { children: React.ReactNode }) => children,
  useFocusEffect: () => undefined,
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('../lib/auth-state', () => ({
  useAuth: () => ({ token: 'test-session' }),
}));
jest.mock('../lib/api', () => ({
  getBalances: jest.fn(),
  saveBalance: jest.fn(),
  keepSeparatePayments: jest.fn(),
  getDashboardStability: jest.fn(),
  getPlan: jest.fn(),
  createPlanEntry: jest.fn(),
  updatePlanEntry: jest.fn(),
  deletePlanEntry: jest.fn(),
  createTransaction: jest.fn(),
  getActiveGoal: jest.fn(),
  listTransactions: jest.fn(),
  updateTransaction: jest.fn(),
  previewTransactionImport: jest.fn(),
  confirmTransactionImport: jest.fn(),
}));
jest.mock('../lib/transaction-import-file', () => ({
  pickTransactionCsv: jest.fn(),
}));

const date = '2026-10-10';
const account = {
  id: 'a',
  name: 'Main',
  currency: 'NGN' as const,
  openingOn: date,
  checkedOn: date,
  openingKobo: 4_000_000,
  closingKobo: 6_000_000,
  coverage: 'complete' as const,
  calculatedKobo: 6_000_000,
  differenceKobo: 0,
  updatedAt: date + 'T12:00:00Z',
};
const sheet: BalanceSheet = {
  accounts: [account],
  currency: 'NGN',
  asOf: date,
  totalKobo: 6_000_000,
  externalIncomeKobo: 3_000_000,
  issues: [],
  possibleDuplicates: [],
};
const row: Transaction = {
  id: 'r1',
  userId: 'test',
  cashAccountId: 'a',
  goalId: null,
  note: 'Coffee',
  amountKobo: 40000,
  occurredAt: account.updatedAt,
  createdAt: account.updatedAt,
  direction: 'out',
};
const open = (component: React.ReactNode) =>
  render(
    <QueryClientProvider client={queryClient}>{component}</QueryClientProvider>,
  );
const press = async (name: string) =>
  fireEvent.press(await screen.findByRole('button', { name }));
const type = async (label: string, value: string) =>
  fireEvent.changeText(await screen.findByLabelText(label), value);
beforeEach(() => {
  jest.resetAllMocks();
  queryClient.clear();
  jest.mocked(getBalances).mockResolvedValue(sheet);
  jest.mocked(getPlan).mockResolvedValue({
    currency: 'NGN',
    updatedAt: null,
    entries: [],
    occurrences: [],
    matches: [],
    matchSuggestions: [],
    gapChange: null,
    forecastPaused: false,
    balanceIssues: [],
    forecast: null,
  } as never);
  jest.mocked(getActiveGoal).mockResolvedValue(null);
  jest.mocked(saveBalance).mockResolvedValue({ ok: true });
  jest.mocked(keepSeparatePayments).mockResolvedValue({ ok: true });
});

it('shows the account source, validates corrections and recomputes a fresh amount after save', async () => {
  await open(<BalancesScreen />);
  expect(
    await screen.findByText(/Combined balance ₦60,000.00/),
  ).toBeOnTheScreen();
  await press('Check Main');
  await type('Account name', '');
  await press('Save and check');
  expect(screen.getByRole('alert')).toHaveTextContent(/both balances/);
  await type('Account name', 'Main');
  await fireEvent.press(screen.getByLabelText('Opening date'));
  await fireEvent.press(screen.getByLabelText('Opening date next month'));
  await fireEvent.press(screen.getByLabelText(`Opening date 2026-11-10`));
  await press('Save and check');
  expect(screen.getByRole('alert')).toHaveTextContent(/Choose dates/);
  await fireEvent.press(screen.getByLabelText('Opening date'));
  await fireEvent.press(screen.getByLabelText('Opening date previous month'));
  await fireEvent.press(screen.getByLabelText(`Opening date ${date}`));
  await type('Balance before the first entry on that date (₦)', '-2,500.40');
  await type('Balance in your account at that cutoff (₦)', '17500');
  await fireEvent.press(screen.getByRole('checkbox'));
  jest.mocked(getBalances).mockResolvedValue({
    ...sheet,
    issues: ['Review missing transactions'],
    accounts: [{ ...account, differenceKobo: -40 }],
  });
  await press('Save and check');
  expect(saveBalance).toHaveBeenCalledWith(
    expect.objectContaining({
      id: 'a',
      openingKobo: -250040,
      closingKobo: 1750000,
      coverage: 'incomplete',
    }),
  );
  expect(
    await screen.findByText('Review missing transactions'),
  ).toBeOnTheScreen();
  expect(screen.getByText(/Difference on .*₦0.40/)).toBeOnTheScreen();
  expect(screen.queryByText(/Combined balance/)).toBeNull();
});

it('retries an unavailable read, allows cancellation and preserves the draft after a failed save', async () => {
  jest
    .mocked(getBalances)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ ...sheet, accounts: [], issues: ['Add an account'] });
  await open(<BalancesScreen />);
  await press('Retry');
  await press('Add account');
  await press('Cancel');
  await press('Add account');
  await type('Account name', 'Bank');
  await type('Balance before the first entry on that date (₦)', '0');
  await type('Balance in your account at that cutoff (₦)', '0');
  await fireEvent.press(screen.getByRole('checkbox'));
  jest.mocked(saveBalance).mockRejectedValueOnce(new Error('Already in use'));
  await press('Save and check');
  expect(await screen.findByText('Already in use')).toBeOnTheScreen();
  expect(screen.getByLabelText('Account name')).toHaveDisplayValue('Bank');
  await press('Save and check');
  expect(await screen.findByText(/Saved. Review/)).toBeOnTheScreen();
  await press('Refresh balances');
  expect(getBalances).toHaveBeenCalledTimes(4);
});
it('confirms only the visible duplicate group', async () => {
  jest.mocked(getBalances).mockResolvedValueOnce({
    ...sheet,
    issues: ['Check payments'],
    possibleDuplicates: [[row, { ...row, id: 'r2' }]],
  });
  await open(<BalancesScreen />);
  await press('Keep as separate payments');
  expect(keepSeparatePayments).toHaveBeenCalledWith({ ids: ['r1', 'r2'] });
  expect(
    await screen.findByText('Balances checked · ' + date),
  ).toBeOnTheScreen();
});
it('hides both spending and preview until the balance is reconciled', async () => {
  const response = {
    ok: true as const,
    balanceIssues: ['Missing transfer'],
    checkedThrough: null,
    unassignedKobo: 1_500_000,
    goal: {
      id: 'goal',
      name: 'Rent',
      dueDate: '2099-01-01T12:00:00Z',
      monthlyIncomeKobo: null,
      amountTotalKobo: 5_000_000,
    },
    metrics: {
      goalSavedKobo: 4_500_000,
      estimatedBalanceKobo: 6_000_000,
      remainingObligationKobo: 500_000,
      daysRemaining: 30,
      safeToSpendKobo: 1_000_000,
      readinessPct: 90,
      paceRequiredMonthlyKobo: 500_000,
      cashShortfallKobo: 0,
      stabilityScore: 80,
      status: 'stable' as const,
    },
  };
  jest
    .mocked(getDashboardStability)
    .mockResolvedValueOnce(response)
    .mockResolvedValueOnce({
      ...response,
      balanceIssues: [],
      checkedThrough: '2001-01-01',
    })
    .mockResolvedValue({
      ...response,
      balanceIssues: [],
      checkedThrough: new Date().toISOString().slice(0, 10),
    });
  await open(<DashboardScreen />);
  expect(await screen.findByText('Missing transfer')).toBeOnTheScreen();
  expect(screen.queryByText('₦10,000.00')).toBeNull();
  expect(
    screen.queryByRole('button', {
      name: 'See what happens if payday is late',
    }),
  ).toBeNull();
  const refresh = screen.getByTestId('dashboard-refresh').props
    .refreshControl as React.ReactElement<{ onRefresh: () => void }>;
  await act(async () => refresh.props.onRefresh());
  expect(
    await screen.findByText(/Check the closing balances for today/),
  ).toBeOnTheScreen();
  expect(
    screen.queryByRole('button', {
      name: 'See what happens if payday is late',
    }),
  ).toBeNull();
  await act(async () => refresh.props.onRefresh());
  expect(await screen.findByText('₦10,000.00')).toBeOnTheScreen();
  await fireEvent.press(
    screen.getByRole('button', { name: 'See the numbers' }),
  );
  expect(
    screen.getByText(/Left after setting the goal aside ₦15,000.00/),
  ).toBeOnTheScreen();
});
it('attaches an account and transfer reference without counting the transfer as a goal deposit', async () => {
  jest.mocked(createTransaction).mockResolvedValue(row);
  await open(<AddTransactionScreen />);
  await fireEvent.press(await screen.findByRole('radio', { name: 'Main' }));
  await type('Internal transfer reference', 'move');
  await press('Add Transaction');
  await waitFor(() =>
    expect(createTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        cashAccountId: 'a',
        transferRef: 'move',
        goalId: undefined,
      }),
    ),
  );
});
it('labels transfers, excludes them from income and supports removing an incorrect reference', async () => {
  const tx = { ...row, transferRef: 'move', direction: 'in' as const };
  jest.mocked(listTransactions).mockResolvedValue([tx]);
  jest.mocked(updateTransaction).mockResolvedValue(row);
  await open(<TransactionsScreen />);
  expect(await screen.findByText('TRANSFER')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('tab', { name: 'Income' }));
  expect(screen.queryByText('TRANSFER')).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'All' }));
  await press('Edit Coffee transaction');
  await type('Internal transfer reference', '');
  await press('Save changes');
  await waitFor(() =>
    expect(updateTransaction).toHaveBeenCalledWith(
      'r1',
      expect.objectContaining({ cashAccountId: 'a', transferRef: null }),
    ),
  );
});
it('defaults a possible manual match to unchecked when importing a statement', async () => {
  jest
    .mocked(pickTransactionCsv)
    .mockResolvedValue({ name: 'file.csv', csv: 'csv' });
  jest.mocked(previewTransactionImport).mockResolvedValue({
    readyCount: 0,
    invalidCount: 0,
    duplicateCount: 0,
    rows: [
      {
        rowNumber: 2,
        note: 'Coffee',
        direction: 'out',
        amountKobo: 40000,
        occurredAt: account.updatedAt,
        duplicate: false,
        error: null,
        fingerprint: 'x'.repeat(64),
        possibleDuplicate: true,
      },
    ],
  });
  jest
    .mocked(confirmTransactionImport)
    .mockResolvedValue({ importedCount: 1, duplicateCount: 0 });
  await open(<ImportScreen />);
  await fireEvent.press(await screen.findByRole('radio', { name: 'Main' }));
  await press('Choose transaction CSV file');
  expect(await screen.findByText(/Possible match/)).toBeOnTheScreen();
  const checkbox = screen.getByRole('checkbox', { name: 'CSV row 2 Coffee' });
  expect(checkbox).not.toBeChecked();
  await fireEvent.press(checkbox);
  await press('Import 1 selected');
  await waitFor(() =>
    expect(confirmTransactionImport).toHaveBeenCalledWith(
      expect.objectContaining({ cashAccountId: 'a', rowNumbers: [2] }),
      expect.anything(),
    ),
  );
});

it('rechecks just the closing amount and coverage while retaining the opening balance', async () => {
  jest.mocked(getBalances).mockResolvedValueOnce({
    ...sheet,
    asOf: '2026-10-11',
    issues: ['Check Main today.'],
  });
  await open(<BalancesScreen />);
  await press('Check Main today');
  expect(screen.queryByLabelText('Account name')).toBeNull();
  expect(screen.getByTestId('balance-closing')).toHaveDisplayValue('');
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  await fireEvent.changeText(screen.getByTestId('balance-closing'), '59000');
  await fireEvent.press(screen.getByRole('checkbox'));
  await press('Save and check');
  await waitFor(() =>
    expect(saveBalance).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'a',
        openingOn: date,
        openingKobo: 4_000_000,
        closingKobo: 5_900_000,
        checkedOn: '2026-10-11',
        coverage: 'complete',
      }),
    ),
  );
  expect(await screen.findByText(/Saved. Review/)).toBeOnTheScreen();
});
