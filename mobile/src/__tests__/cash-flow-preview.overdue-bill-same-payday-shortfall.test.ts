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
  date: '2027-02-01',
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

describe('cash flow preview overdue remaining target with a same-day bill and payday', () => {
  it('keeps a combined today gap when same-day income cannot cover overdue plus stacked costs', () => {
    // Distinct from remaining-target due today stacked with a same-day
    // bill and payday (due date = today, not yesterday), from overdue
    // remaining-target with a later payday and no extra bill, from
    // remaining-target due today with same-day payday and no extra bill,
    // and from a dated Rent bill today while the target is still due
    // later. After #979, starting cash is safeToSpend - cashShortfall +
    // remainingObligation so only unassigned cash (₦20,000) is
    // spendable. An overdue remaining ₦50,000 target is charged today
    // (due < today), not left on 31 Jan, and ₦10,000 rent also falls due
    // today. Costs still apply before a same-day ₦50,000 deposit clears.
    // Leaving the overdue target on the past due date, applying income
    // first, or charging only the target would hide the combined ₦40,000
    // today gap or understate it as School fees alone.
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
