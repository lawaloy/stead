import { randomUUID } from 'node:crypto';
import {
  apiClient,
  configureApiAuth,
  createGoal,
  createTransaction,
  getBalances,
  saveBalance,
  deleteAccount,
  deleteTransaction,
  fetchAuthCountries,
  getActiveGoal,
  getDashboardStability,
  listTransactions,
  requestOtp,
  updateTransaction,
  verifyOtp,
  getPlan,
  createPlanEntry,
  confirmPlanMatch,
} from '../src/lib/api';
import { previewCashFlow } from '../src/lib/cash-flow-preview';
import { isoToDateInput } from '../src/lib/transactions';

jest.mock('../src/lib/base-url', () => ({
  resolveApiBaseUrl: () => process.env.STEAD_TEST_API_URL,
}));
jest.mock('../src/lib/installation-id-store', () => ({
  installationIdStore: {
    getOrCreateId: async () => process.env.STEAD_TEST_INSTALLATION_ID,
  },
}));

jest.setTimeout(60_000);

const endpoint = process.env.STEAD_TEST_API_URL;
if (
  !endpoint ||
  !['localhost', '127.0.0.1'].includes(new URL(endpoint).hostname)
) {
  throw new Error(
    'Live mobile/API journey requires STEAD_TEST_API_URL on localhost',
  );
}

describe('critical mobile client to live API journey', () => {
  let sessionToken: string | null = null;
  let sessionRefreshToken: string | null = null;
  const unauthorized = jest.fn();

  const bindSession = () => {
    configureApiAuth({
      getToken: async () => sessionToken,
      getRefreshToken: async () => sessionRefreshToken,
      persistSession: async (session) => {
        sessionToken = session.token;
        sessionRefreshToken = session.refreshToken;
      },
      onUnauthorized: unauthorized,
    });
  };

  beforeAll(() => {
    // A failed run may not reach verification and thus cannot delete its user.
    // Keep its device telemetry from rate-limiting a later local rerun.
    process.env.STEAD_TEST_INSTALLATION_ID = randomUUID();
    apiClient.defaults.baseURL = endpoint;
    bindSession();
  });

  afterEach(async () => {
    if (!sessionToken) return;
    bindSession();
    try {
      await expect(deleteAccount()).resolves.toMatchObject({ ok: true });
    } finally {
      sessionToken = null;
      sessionRefreshToken = null;
    }
  });

  afterAll(() => {
    delete process.env.STEAD_TEST_INSTALLATION_ID;
    configureApiAuth({
      getToken: async () => null,
      getRefreshToken: async () => null,
      persistSession: async () => undefined,
      onUnauthorized: () => undefined,
    });
  });

  it('authenticates, manages a goal and transactions, refreshes the dashboard, restores and logs out', async () => {
    const countries = await fetchAuthCountries();
    expect(countries.countries.some((country) => country.iso === 'NG')).toBe(
      true,
    );

    const phone = `0803${Math.floor(Math.random() * 10_000_000)
      .toString()
      .padStart(7, '0')}`;
    const requested = await requestOtp(phone, 'NG');
    expect(requested.ok).toBe(true);
    if (!requested.otp)
      throw new Error('Live test API must expose the dev OTP');
    const verified = await verifyOtp(phone, 'NG', requested.otp);
    sessionToken = verified.token;
    sessionRefreshToken = verified.refreshToken;
    expect(sessionToken).toEqual(expect.any(String));
    expect(sessionRefreshToken).toEqual(expect.any(String));
    bindSession();

    const beforeGoal = await getDashboardStability();
    expect(beforeGoal).toMatchObject({
      ok: true,
      goal: null,
      metrics: { goalSavedKobo: 0, remainingObligationKobo: 0 },
    });

    const dueDate = new Date();
    dueDate.setUTCFullYear(dueDate.getUTCFullYear() + 1);
    const goal = await createGoal({
      name: 'Journey rent',
      amountTotalKobo: 120_000_000,
      dueDate: dueDate.toISOString(),
      monthlyIncomeKobo: 30_000_000,
    });
    expect((await getActiveGoal())?.id).toBe(goal.id);

    const before = await getDashboardStability();
    expect(before.ok).toBe(true);
    if (!before.ok) throw new Error('Expected active-goal dashboard');
    expect(before.metrics.goalSavedKobo).toBe(0);
    expect(before.metrics.cashShortfallKobo).toBe(goal.amountTotalKobo);

    expect(before.checkedThrough).toBeNull();
    const occurredAt = new Date().toISOString();
    const today = isoToDateInput(occurredAt);
    const account = {
      name: 'Journey account',
      currency: 'NGN' as const,
      openingOn: today,
      openingKobo: 0,
      checkedOn: today,
      closingKobo: 400_000,
      coverage: 'complete' as const,
    };
    await saveBalance(account);
    const cashAccountId = (await getBalances()).accounts[0].id;
    const income = await createTransaction({
      direction: 'in',
      amountKobo: 500_000,
      occurredAt,
      cashAccountId,
      note: 'Journey income',
      goalId: goal.id,
    });
    const expense = await createTransaction({
      direction: 'out',
      amountKobo: 100_000,
      occurredAt,
      cashAccountId,
      note: 'Journey expense',
      goalId: goal.id,
    });
    expect((await listTransactions()).map((row) => row.id)).toEqual(
      expect.arrayContaining([income.id, expense.id]),
    );

    const afterEntry = await getDashboardStability();
    expect(afterEntry.ok).toBe(true);
    if (!afterEntry.ok) throw new Error('Expected populated dashboard');
    expect(afterEntry.balanceIssues).toEqual([]);
    expect(afterEntry.checkedThrough).toBe(today);
    expect(afterEntry.metrics.goalSavedKobo).toBe(400_000);
    expect(afterEntry.metrics.estimatedBalanceKobo).toBe(400_000);
    expect(afterEntry.metrics.safeToSpendKobo).toBe(0);
    expect(afterEntry.metrics.cashShortfallKobo).toBe(119_600_000);

    await updateTransaction(expense.id, {
      amountKobo: 200_000,
      note: 'Journey expense corrected',
    });
    expect(
      (await listTransactions()).find((row) => row.id === expense.id),
    ).toMatchObject({
      amountKobo: 200_000,
      note: 'Journey expense corrected',
    });
    const afterEdit = await getDashboardStability();
    expect(afterEdit.ok).toBe(true);
    if (!afterEdit.ok) throw new Error('Expected recalculated dashboard');
    expect(afterEdit.balanceIssues.length).toBeGreaterThan(0);
    expect(afterEdit.checkedThrough).toBeNull();
    expect(afterEdit.metrics.goalSavedKobo).toBe(300_000);
    expect(afterEdit.metrics.cashShortfallKobo).toBe(119_700_000);

    await deleteTransaction(expense.id);
    expect((await listTransactions()).map((row) => row.id)).not.toContain(
      expense.id,
    );
    await saveBalance({ ...account, id: cashAccountId, closingKobo: 500_000 });
    const afterDelete = await getDashboardStability();
    expect(afterDelete).toMatchObject({
      checkedThrough: today,
      balanceIssues: [],
    });
    expect(afterDelete.ok).toBe(true);
    if (!afterDelete.ok) throw new Error('Expected dashboard after deletion');
    expect(afterDelete.metrics.goalSavedKobo).toBe(500_000);
    expect(afterDelete.metrics.cashShortfallKobo).toBe(119_500_000);

    // Use the real API snapshot. Unconfirmed pay can cover the gap in a
    // projection only if it arrives before the commitment falls due.
    const due = isoToDateInput(goal.dueDate);
    const tryPayday = (date: string) =>
      previewCashFlow({
        snapshot: afterDelete,
        today,
        purchase: '',
        bills: '',
        entries: [{ kind: 'income', name: 'Pay', naira: '1195000', date }],
      });
    expect(tryPayday(today)).toMatchObject({ lowest: 0 });
    expect(tryPayday(due)?.firstGap).toEqual({
      date: due,
      names: [goal.name],
      amount: 119_500_000,
    });

    // A new client instance restores the saved bearer credential; the server
    // remains authoritative for its validity and the data it can read.
    const savedToken = sessionToken;
    const savedRefresh = sessionRefreshToken;
    sessionToken = null;
    sessionRefreshToken = null;
    configureApiAuth({
      getToken: async () => savedToken,
      getRefreshToken: async () => savedRefresh,
      persistSession: async (session) => {
        sessionToken = session.token;
        sessionRefreshToken = session.refreshToken;
      },
      onUnauthorized: unauthorized,
    });
    expect((await getActiveGoal())?.id).toBe(goal.id);
    expect(await getDashboardStability()).toMatchObject({
      ok: true,
      metrics: { cashShortfallKobo: 119_500_000, safeToSpendKobo: 0 },
    });

    const planEntry = await createPlanEntry({
      kind: 'essential',
      name: 'Journey groceries',
      amountKobo: 50_000,
      dueOn: today,
      startsOn: today,
      cadence: 'one_off',
    });
    const plannedSpend = await createTransaction({
      direction: 'out',
      amountKobo: 50_000,
      occurredAt,
      cashAccountId,
      note: 'Journey groceries',
    });
    await saveBalance({ ...account, id: cashAccountId, closingKobo: 450_000 });
    const planBeforeMatch = await getPlan();
    expect(planBeforeMatch.entries.map((entry) => entry.id)).toContain(
      planEntry.id,
    );
    const suggestion = planBeforeMatch.matchSuggestions.find(
      (item) => item.planEntryId === planEntry.id,
    );
    if (suggestion) {
      await confirmPlanMatch({
        transactionId: suggestion.transactionId,
        planEntryId: suggestion.planEntryId,
        occurrenceOn: suggestion.occurrenceOn,
      });
    } else {
      expect(
        planBeforeMatch.matches.map((match) => match.planEntryId),
      ).toContain(planEntry.id);
    }
    const planAfterMatch = await getPlan();
    expect(
      planAfterMatch.matches.map((match) => match.transactionId),
    ).toContain(plannedSpend.id);
    const afterPlan = await getDashboardStability();
    expect(afterPlan.ok).toBe(true);
    if (!afterPlan.ok) throw new Error('Expected dashboard after plan match');
    expect(afterPlan.balanceIssues).toEqual([]);
    expect(afterPlan.metrics.safeToSpendKobo).toBe(0);

    // Local logout removes stored credentials. Server revoke is covered by the
    // mobile AuthProvider logout path against /auth/logout.
    configureApiAuth({
      getToken: async () => null,
      getRefreshToken: async () => null,
      persistSession: async () => undefined,
      onUnauthorized: unauthorized,
    });
    await expect(getDashboardStability()).rejects.toMatchObject({
      status: 401,
    });
    expect(unauthorized).toHaveBeenCalledTimes(1);

    // afterEach retains the authenticated token for account cleanup, even
    // when an assertion above fails.
    sessionToken = savedToken;
    sessionRefreshToken = savedRefresh;
  });
});
