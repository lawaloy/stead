import type { DashboardStabilityOkResponse } from '../contracts/generated/types.gen';
import { previewCashFlow, type PlanEntry } from '../lib/cash-flow-preview';

const snapshot: DashboardStabilityOkResponse = {
  ok: true,
  goal: {
    id: 'school',
    name: 'School fees',
    amountTotalKobo: 9_000_000,
    dueDate: '2027-01-31T12:00:00.000Z',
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

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '10000',
  bills: '',
  entries: [salary],
};

describe('cash flow preview overdue remaining target with a purchase today and later payday', () => {
  it('keeps a combined today gap when later income cannot cover overdue plus purchase', () => {
    // Distinct from overdue remaining-target plus purchase with no
    // payday, from overdue remaining-target with a later payday and no
    // purchase, from overdue remaining-target stacked with a same-day
    // dated Rent bill and later payday, and from remaining-target due
    // today with a later payday and no purchase. After #979, starting
    // cash is safeToSpend - cashShortfall + remainingObligation so only
    // unassigned cash (₦20,000) is spendable. An overdue remaining
    // ₦50,000 target is charged today (due < today), not left on 31 Jan,
    // and a ₦10,000 purchase also falls today. ₦50,000 salary on
    // 2027-02-03 arrives after that combined charge. Leaving the overdue
    // target on the past due date, applying later income first, or
    // charging only the target would hide the combined ₦40,000 today gap
    // or understate it as School fees alone.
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
