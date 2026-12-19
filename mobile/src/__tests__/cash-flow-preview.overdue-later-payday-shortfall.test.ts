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
  purchase: '',
  bills: '',
  entries: [salary],
};

describe('cash flow preview overdue remaining target with a later payday', () => {
  it('keeps today as the first gap when later income cannot spend assigned savings', () => {
    // Distinct from overdue remaining-target shortfall with a purchase
    // and no payday (School fees + purchase gap today), from payday the
    // day after a future due date (target-only gap on the due date),
    // from payday ON a future due date, from same-day payday covering a
    // purchase today, and from a dated Rent bill due today. After #979,
    // starting cash is safeToSpend - cashShortfall + remainingObligation
    // so only unassigned cash (₦20,000) is spendable. An overdue
    // remaining ₦50,000 target is then charged today, not on the past
    // due date. ₦50,000 salary on 2027-02-03 arrives after that charge.
    // A later recovery must not hide today's ₦30,000 School fees gap.
    // Applying income first, or leaving the overdue target on 31 Jan,
    // would treat payday as covering the shortfall.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-01',
        names: ['School fees'],
        amount: 3_000_000,
      },
      lowest: -3_000_000,
      purchaseLimit: 0,
    });
  });
});
