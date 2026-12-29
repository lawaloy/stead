import { createAxiosMock } from './axios-mock';
import {
  ApiError,
  apiClient,
  configureApiAuth,
  createGoal,
  createTransaction,
  confirmTransactionImport,
  deleteTransaction,
  endGoal,
  getActiveGoal,
  getDashboardStability,
  getPlan,
  createPlanEntry,
  updatePlanEntry,
  deletePlanEntry,
  confirmPlanMatch,
  skipPlanMatch,
  deletePlanMatch,
  previewPlanRecovery,
  applyPlanRecovery,
  getBalances,
  saveBalance,
  keepSeparatePayments,
  listGoals,
  listTransactions,
  previewTransactionImport,
  updateTransaction,
  updateGoal,
} from '../lib/api';

jest.mock('../lib/base-url', () => ({
  resolveApiBaseUrl: () => 'http://localhost:3000',
}));

describe('api finance client', () => {
  const mock = createAxiosMock(apiClient);

  const goalResponse = {
    id: 'goal_1',
    userId: 'user_1',
    name: 'Rent',
    amountTotalKobo: 120_000_000,
    dueDate: '2026-12-31T00:00:00.000Z',
    monthlyIncomeKobo: 30_000_000,
    isActive: true,
    status: 'active' as const,
    endedAt: null,
    createdAt: '2026-06-21T12:00:00.000Z',
  };

  const transactionResponse = {
    id: 'tx_1',
    userId: 'user_1',
    goalId: 'goal_1',
    amountKobo: 500_000,
    direction: 'in',
    occurredAt: '2026-06-21T12:00:00.000Z',
    note: 'manual entry',
    createdAt: '2026-06-21T12:01:00.000Z',
  };

  afterEach(() => {
    mock.reset();
    configureApiAuth({
      getToken: async () => null,
      getRefreshToken: async () => null,
      persistSession: async () => undefined,
      onUnauthorized: () => undefined,
    });
  });

  it('checks account balances and only confirms the selected payments', async () => {
    const input = {
      name: 'Wallet',
      currency: 'NGN' as const,
      openingOn: '2026-12-20',
      openingKobo: 0,
      closingKobo: 0,
      checkedOn: '2026-12-20',
      coverage: 'complete' as const,
    };
    const sheet = {
      currency: input.currency,
      asOf: input.checkedOn,
      totalKobo: 0,
      externalIncomeKobo: 0,
      accounts: [
        {
          ...input,
          id: 'account',
          updatedAt: '2026-12-20T12:00:00Z',
          calculatedKobo: 0,
          differenceKobo: 0,
        },
      ],
      issues: [],
      possibleDuplicates: [],
    };
    const payments = { ids: ['a', 'b'] };
    mock.onPost('/balances', input).reply(201, { ok: true });
    mock.onGet('/balances').reply(200, sheet);
    mock.onPatch('/balances', payments).reply(200, { ok: true });
    await expect(saveBalance(input)).resolves.toEqual({ ok: true });
    await expect(getBalances()).resolves.toEqual(sheet);
    await expect(keepSeparatePayments(payments)).resolves.toEqual({ ok: true });
  });

  it('gets the active goal and parses the GoalSchema response', async () => {
    mock.onGet('/goals/active').reply(200, goalResponse);

    await expect(getActiveGoal()).resolves.toEqual(goalResponse);
  });

  it('normalizes a missing active goal for shared query consumers', async () => {
    mock.onGet('/goals/active').reply(404, { message: 'No active goal found' });

    await expect(getActiveGoal()).resolves.toBeNull();
  });

  it('posts createGoal payloads and parses the GoalSchema response', async () => {
    mock.onPost('/goals').reply((config) => {
      expect(JSON.parse(config.data as string)).toEqual({
        name: 'Rent',
        amountTotalKobo: 120_000_000,
        dueDate: '2026-12-31T00:00:00.000Z',
        monthlyIncomeKobo: 30_000_000,
      });
      return [200, goalResponse];
    });

    await expect(
      createGoal({
        name: 'Rent',
        amountTotalKobo: 120_000_000,
        dueDate: '2026-12-31T00:00:00.000Z',
        monthlyIncomeKobo: 30_000_000,
      }),
    ).resolves.toEqual(goalResponse);
  });

  it('lists, updates, and ends goals through lifecycle routes', async () => {
    const historical = {
      ...goalResponse,
      id: 'goal_old',
      isActive: false,
      status: 'replaced' as const,
      endedAt: '2026-07-01T00:00:00.000Z',
    };
    mock.onGet('/goals').reply(200, [goalResponse, historical]);
    await expect(listGoals()).resolves.toEqual([goalResponse, historical]);

    mock.onPatch('/goals/goal_1').reply((config) => {
      expect(JSON.parse(config.data as string)).toEqual({
        name: 'Updated rent',
      });
      return [200, { ...goalResponse, name: 'Updated rent' }];
    });
    await expect(
      updateGoal('goal_1', { name: 'Updated rent' }),
    ).resolves.toMatchObject({
      name: 'Updated rent',
    });

    mock.onPost('/goals/goal_1/end').reply((config) => {
      expect(JSON.parse(config.data as string)).toEqual({
        status: 'completed',
      });
      return [
        200,
        {
          ...goalResponse,
          isActive: false,
          status: 'completed',
          endedAt: '2026-08-01T00:00:00.000Z',
        },
      ];
    });
    await expect(
      endGoal('goal_1', { status: 'completed' }),
    ).resolves.toMatchObject({
      isActive: false,
      status: 'completed',
    });
  });

  it('posts createTransaction payloads and parses the TransactionSchema response', async () => {
    mock.onPost('/transactions').reply((config) => {
      expect(JSON.parse(config.data as string)).toEqual({
        direction: 'in',
        amountKobo: 500_000,
        occurredAt: '2026-06-21T12:00:00.000Z',
        note: 'manual entry',
        goalId: 'goal_1',
      });
      return [200, transactionResponse];
    });

    await expect(
      createTransaction({
        direction: 'in',
        amountKobo: 500_000,
        occurredAt: '2026-06-21T12:00:00.000Z',
        note: 'manual entry',
        goalId: 'goal_1',
      }),
    ).resolves.toEqual(transactionResponse);
  });

  it('lists transactions with optional date bounds and parses every row', async () => {
    mock.onGet('/transactions').replyOnce((config) => {
      expect(config.params).toEqual({
        from: '2026-06-01T00:00:00.000Z',
        to: '2026-06-30T23:59:59.000Z',
      });
      return [200, [transactionResponse]];
    });

    await expect(
      listTransactions({
        from: '2026-06-01T00:00:00.000Z',
        to: '2026-06-30T23:59:59.000Z',
      }),
    ).resolves.toEqual([transactionResponse]);

    mock.onGet('/transactions').replyOnce((config) => {
      expect(config.params).toBeUndefined();
      return [200, []];
    });
    await expect(listTransactions()).resolves.toEqual([]);

    mock
      .onGet('/transactions')
      .reply(200, [{ ...transactionResponse, amountKobo: 'invalid' }]);
    await expect(listTransactions()).rejects.toThrow();
  });

  it('updates a transaction and parses the returned transaction', async () => {
    const updated = {
      ...transactionResponse,
      direction: 'out' as const,
      amountKobo: 750_000,
      goalId: null,
      note: 'Corrected expense',
    };
    mock.onPatch('/transactions/tx_1').reply((config) => {
      expect(JSON.parse(config.data as string)).toEqual({
        direction: 'out',
        amountKobo: 750_000,
        goalId: null,
        note: 'Corrected expense',
      });
      return [200, updated];
    });

    await expect(
      updateTransaction('tx_1', {
        direction: 'out',
        amountKobo: 750_000,
        goalId: null,
        note: 'Corrected expense',
      }),
    ).resolves.toEqual(updated);

    mock.onPatch('/transactions/tx_1').reply(200, {
      ...updated,
      direction: 'sideways',
    });
    await expect(
      updateTransaction('tx_1', { direction: 'out' }),
    ).rejects.toThrow();
  });

  it('deletes a transaction and validates the acknowledgement', async () => {
    mock.onDelete('/transactions/tx_1').replyOnce(200, { ok: true });
    await expect(deleteTransaction('tx_1')).resolves.toEqual({ ok: true });

    mock.onDelete('/transactions/tx_1').replyOnce(200, { ok: false });
    await expect(deleteTransaction('tx_1')).rejects.toThrow();
  });

  it('previews and confirms CSV transaction imports through typed contracts', async () => {
    const csv = [
      'date,description,amount,type',
      '2026-09-01,Salary,1000,income',
    ].join('\n');
    const preview = {
      rows: [
        {
          rowNumber: 2,
          occurredAt: '2026-09-01T12:00:00.000Z',
          direction: 'in' as const,
          amountKobo: 100_000,
          note: 'Salary',
          fingerprint: 'a'.repeat(64),
          duplicate: false,
          error: null,
        },
      ],
      readyCount: 1,
      duplicateCount: 0,
      invalidCount: 0,
    };
    mock.onPost('/transactions/import/preview').reply((config) => {
      expect(JSON.parse(config.data as string)).toEqual({ csv });
      return [201, preview];
    });
    await expect(previewTransactionImport({ csv })).resolves.toEqual(preview);

    mock.onPost('/transactions/import').reply((config) => {
      expect(JSON.parse(config.data as string)).toEqual({
        csv,
        rowNumbers: [2],
        goalId: 'goal_1',
      });
      return [201, { importedCount: 1, duplicateCount: 0 }];
    });
    await expect(
      confirmTransactionImport({ csv, rowNumbers: [2], goalId: 'goal_1' }),
    ).resolves.toEqual({ importedCount: 1, duplicateCount: 0 });
  });

  it('rejects malformed transaction import responses', async () => {
    mock.onPost('/transactions/import/preview').reply(201, {
      rows: [],
      readyCount: 'one',
      duplicateCount: 0,
      invalidCount: 0,
    });
    await expect(
      previewTransactionImport({ csv: 'date,description,amount,type' }),
    ).rejects.toThrow();

    mock.onPost('/transactions/import').reply(201, { importedCount: -1 });
    await expect(
      confirmTransactionImport({ csv: 'x', rowNumbers: [2] }),
    ).rejects.toThrow();
  });

  it('parses dashboard stability responses for active and missing goals', async () => {
    const stabilityOk = {
      ok: true as const,
      balanceIssues: [],
      unassignedKobo: 45_000_000,
      checkedThrough: new Date().toISOString().slice(0, 10),
      goal: {
        id: 'goal_1',
        name: 'Rent',
        amountTotalKobo: 120_000_000,
        dueDate: '2026-12-31T00:00:00.000Z',
        monthlyIncomeKobo: null,
      },
      metrics: {
        daysRemaining: 120,
        remainingObligationKobo: 60_000_000,
        readinessPct: 50,
        paceRequiredMonthlyKobo: 15_000_000,
        safeToSpendKobo: 10_000_000,
        cashShortfallKobo: 0,
        stabilityScore: 72,
        status: 'stable' as const,
        goalSavedKobo: 60_000_000,
        estimatedBalanceKobo: 130_000_000,
      },
    };

    mock.onGet('/dashboard/stability').replyOnce(200, stabilityOk);
    await expect(getDashboardStability()).resolves.toEqual(stabilityOk);

    mock.onGet('/dashboard/stability').replyOnce(200, {
      ok: true,
      goal: null,
      balanceIssues: [],
      unassignedKobo: 0,
      checkedThrough: null,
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
    });
    await expect(getDashboardStability()).resolves.toMatchObject({
      ok: true,
      goal: null,
    });
  });

  it('reads and writes saved plan entries through the generated contract', async () => {
    const entry = {
      id: 'entry_1',
      userId: 'user_1',
      kind: 'income' as const,
      name: 'Salary',
      amountKobo: 10_000_000,
      startsOn: '2027-02-15',
      dueOn: '2027-02-15',
      cadence: 'monthly' as const,
      endsOn: null,
      goalId: null,
      createdAt: '2027-02-01T12:00:00.000Z',
      updatedAt: '2027-02-01T12:00:00.000Z',
    };
    const plan = {
      currency: 'NGN' as const,
      updatedAt: entry.updatedAt,
      entries: [entry],
      occurrences: [
        {
          entryId: entry.id,
          kind: entry.kind,
          name: entry.name,
          amountKobo: entry.amountKobo,
          date: entry.dueOn,
          occurrenceOn: entry.dueOn,
          overdue: false,
        },
      ],
      matches: [],
      matchSuggestions: [],
      gapChange: null,
      forecastPaused: true,
      balanceIssues: ['Check balances'],
      forecast: null,
    };
    mock.onGet('/plan').replyOnce(200, plan);
    await expect(getPlan()).resolves.toEqual(plan);
    mock.onPost('/plan/entries').replyOnce(201, entry);
    await expect(
      createPlanEntry({
        kind: 'income',
        name: 'Salary',
        amountKobo: 10_000_000,
        dueOn: '2027-02-15',
        cadence: 'monthly',
      }),
    ).resolves.toEqual(entry);
    mock.onPatch('/plan/entries/entry_1').replyOnce(200, entry);
    await expect(
      updatePlanEntry('entry_1', { name: 'Salary' }),
    ).resolves.toEqual(entry);
    mock.onDelete('/plan/entries/entry_1').replyOnce(200, {
      ok: true,
      id: 'entry_1',
    });
    await expect(deletePlanEntry('entry_1')).resolves.toEqual({
      ok: true,
      id: 'entry_1',
    });
  });

  it('confirms, skips, and removes a planned-payment match', async () => {
    const payload = {
      transactionId: 'tx_1',
      planEntryId: 'entry_1',
      occurrenceOn: '2027-02-16',
    };
    const match = {
      id: 'match_1',
      ...payload,
      source: 'manual' as const,
    };
    mock.onPost('/plan/matches').replyOnce(201, match);
    await expect(confirmPlanMatch(payload)).resolves.toEqual(match);
    mock.onPost('/plan/matches/skip').replyOnce(201, { ok: true });
    await expect(skipPlanMatch(payload)).resolves.toEqual({ ok: true });
    mock.onDelete('/plan/matches/match_1').replyOnce(200, {
      ok: true,
      id: 'match_1',
    });
    await expect(deletePlanMatch('match_1')).resolves.toEqual({
      ok: true,
      id: 'match_1',
    });
  });

  it('previews and applies a recovery option through the generated contract', async () => {
    const forecast = {
      calculationVersion: 'cash-flow-preview-v2',
      today: '2027-02-01',
      horizonEnd: '2027-05-02',
      openingBalanceKobo: 1,
      remainingObligationKobo: 0,
      goalDueOn: '2027-02-01',
      occurrences: [],
      days: [],
      lowestKobo: 1,
      purchaseLimitKobo: 1,
    };
    const preview = {
      scenario: 'existing_shortfall' as const,
      baseline: forecast,
      projected: forecast,
      gap: null,
      options: [],
    };
    mock.onPost('/plan/recovery').replyOnce(201, preview);
    await expect(
      previewPlanRecovery({ kind: 'existing_shortfall' }),
    ).resolves.toEqual(preview);
    mock.onPost('/plan/recovery/apply').replyOnce(201, {
      ok: true,
      applied: {
        id: 'purchase_limit',
        kind: 'purchase_limit',
        title: 'Keep today’s purchase within the limit',
        detail: 'Skip the purchase until cash recovers.',
        planEntryId: null,
        amountKobo: null,
        dueOn: null,
        goalDueOn: null,
        purchaseLimitKobo: 0,
        projectedGap: null,
      },
      plan: {
        currency: 'NGN',
        updatedAt: null,
        entries: [],
        occurrences: [],
        matches: [],
        matchSuggestions: [],
        gapChange: null,
        forecastPaused: false,
        balanceIssues: [],
        forecast,
      },
    });
    await expect(
      applyPlanRecovery({
        optionId: 'purchase_limit',
        kind: 'existing_shortfall',
      }),
    ).resolves.toMatchObject({ ok: true });
  });

  it('calls unauthorized handler on 401 from authenticated finance reads', async () => {
    const onUnauthorized = jest.fn();
    configureApiAuth({
      getToken: async () => 'expired-jwt',
      getRefreshToken: async () => null,
      persistSession: async () => undefined,
      onUnauthorized,
    });

    mock.onGet('/goals/active').reply(401, { message: 'Unauthorized' });
    await expect(getActiveGoal()).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      message: 'Your session expired. Sign in again.',
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);

    mock.onGet('/dashboard/stability').reply(401, { message: 'Unauthorized' });
    await expect(getDashboardStability()).rejects.toBeInstanceOf(ApiError);
    expect(onUnauthorized).toHaveBeenCalledTimes(2);

    mock.onGet('/transactions').reply(401, { message: 'Unauthorized' });
    await expect(listTransactions()).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(3);

    mock.onPatch('/transactions/tx_1').reply(401, { message: 'Unauthorized' });
    await expect(
      updateTransaction('tx_1', { amountKobo: 1_000 }),
    ).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(4);

    mock.onDelete('/transactions/tx_1').reply(401, { message: 'Unauthorized' });
    await expect(deleteTransaction('tx_1')).rejects.toMatchObject({
      status: 401,
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(5);
  });

  it('does not treat 403 finance responses as session expiry', async () => {
    const onUnauthorized = jest.fn();
    configureApiAuth({
      getToken: async () => 'jwt-token',
      getRefreshToken: async () => null,
      persistSession: async () => undefined,
      onUnauthorized,
    });

    mock.onGet('/goals/active').reply(403, { message: 'Forbidden' });
    await expect(getActiveGoal()).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
      message: 'Forbidden',
    });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('rejects malformed finance responses that fail Zod parsing', async () => {
    mock.onGet('/goals/active').reply(200, {
      id: 'goal_1',
      // missing required GoalSchema fields
      name: 'Rent',
    });

    await expect(getActiveGoal()).rejects.toThrow();

    mock.onPost('/transactions').reply(200, {
      id: 'tx_1',
      userId: 'user_1',
      goalId: null,
      amountKobo: 'not-a-number',
      direction: 'in',
      occurredAt: '2026-06-21T12:00:00.000Z',
      note: null,
      createdAt: '2026-06-21T12:01:00.000Z',
    });

    await expect(
      createTransaction({
        direction: 'in',
        amountKobo: 500_000,
        occurredAt: '2026-06-21T12:00:00.000Z',
      }),
    ).rejects.toThrow();

    mock.onGet('/dashboard/stability').reply(200, {
      ok: true,
      // missing goal + metrics
    });

    await expect(getDashboardStability()).rejects.toThrow();
  });
});
