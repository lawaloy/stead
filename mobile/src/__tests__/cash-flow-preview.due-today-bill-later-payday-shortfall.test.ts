import type { DashboardStabilityOkResponse } from '../contracts/generated/types.gen';
import { previewCashFlow, type PlanEntry } from '../lib/cash-flow-preview';

const snapshot: DashboardStabilityOkResponse = {
  ok: true,
  goal: {
    id: 'school',
    name: 'School fees',
    amountTotalKobo: 9_000_000,
    dueDate: '2027-02-01T12:00:00.000Z',
    monthlyIncomeKobo: 10_000_000,
  },
  metrics: {
    daysRemaining: 0,
    readinessPct: 44.4,
    goalSavedKobo: 4_000_000,
    remainingObligationKobo: 5_000_000,
    estimatedBalanceKobo: 6_000_000,
    safeToSpendKobo: 0,
    cashShortfallKobo: 3_000_000,
    paceRequiredMonthlyKobo: 5_000_000,
    stabilityScore: 28,
    status: 'critical',
  },
};

const salary: PlanEntry = {
  kind: 'income',
  date: '2027-02-03',
  name: 'Salary',
  naira: '50000',
};

const rent: PlanEntry = {
  kind: 'bill',
  date: '2027-02-01',
  name: 'Rent',
  naira: '10000',
};

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '',
  bills: '',
  entries: [salary, rent],
};

describe('cash flow preview remaining target due today with a same-day bill and later payday', () => {
  it('keeps a combined today gap when later income cannot cover the stacked costs', () => {
    // Distinct from remaining-target due today stacked with a same-day
    // dated Rent bill and payday, from remaining-target due today with
    // a later payday and no extra bill, from remaining-target due today
    // with a purchase today and later payday, and from overdue remaining-
    // target plus a same-day bill with a later payday. After #979,
    // starting cash is safeToSpend - cashShortfall + remainingObligation
    // so only unassigned cash (₦20,000) is spendable. The remaining
    // ₦50,000 target and ₦10,000 rent both fall due today, and costs
    // still apply before a later ₦50,000 deposit on 2027-02-03 clears.
    // Applying later income first, treating due-today as a future
    // reservation, or charging only the target would hide the combined
    // ₦40,000 today gap or understate it as School fees alone.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-01',
        names: ['School fees', 'Rent'],
        amount: 4_000_000,
      },
      lowest: -4_000_000,
      purchaseLimit: 0,
    });
  });
});
