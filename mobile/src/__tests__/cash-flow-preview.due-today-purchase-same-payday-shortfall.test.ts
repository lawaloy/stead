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
  date: '2027-02-01',
  name: 'Salary',
  naira: '50000',
};

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '10000',
  bills: '',
  entries: [salary],
};

describe('cash flow preview remaining target due today with a purchase today and same-day payday', () => {
  it('keeps a combined today gap when same-day income cannot cover due-today plus purchase', () => {
    // Distinct from remaining-target due today with a later payday and a
    // purchase, from remaining-target due today with same-day payday and
    // no purchase, from remaining-target due today stacked with a
    // same-day dated Rent bill and payday, and from overdue remaining-
    // target plus purchase with same-day payday. After #979, starting
    // cash is safeToSpend - cashShortfall + remainingObligation so only
    // unassigned cash (₦20,000) is spendable. A remaining ₦50,000
    // target due today is charged on the due date (due = today), not
    // postponed, and a ₦10,000 purchase also falls today. Costs still
    // apply before a same-day ₦50,000 deposit clears. Applying income
    // first, treating due-today as already covered by payday, or
    // charging only the target would hide the combined ₦40,000 today
    // gap or understate it as School fees alone.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-01',
        names: ['School fees', 'purchase'],
        amount: 4_000_000,
      },
      lowest: -4_000_000,
      purchaseLimit: 0,
    });
  });
});
