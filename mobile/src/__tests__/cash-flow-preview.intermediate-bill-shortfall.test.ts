import type { DashboardStabilityOkResponse } from '../contracts/generated/types.gen';
import { previewCashFlow, type PlanEntry } from '../lib/cash-flow-preview';

const snapshot: DashboardStabilityOkResponse = {
  ok: true,
  goal: {
    id: 'school',
    name: 'School fees',
    amountTotalKobo: 9_000_000,
    dueDate: '2027-02-08T12:00:00.000Z',
    monthlyIncomeKobo: 10_000_000,
  },
  metrics: {
    daysRemaining: 7,
    readinessPct: 44.4,
    goalSavedKobo: 4_000_000,
    remainingObligationKobo: 5_000_000,
    estimatedBalanceKobo: 6_000_000,
    safeToSpendKobo: 0,
    cashShortfallKobo: 3_000_000,
    paceRequiredMonthlyKobo: 21_428_572,
    stabilityScore: 28,
    status: 'critical',
  },
};

const salary: PlanEntry = {
  kind: 'income',
  date: '2027-02-09',
  name: 'Salary',
  naira: '50000',
};

const rent: PlanEntry = {
  kind: 'bill',
  date: '2027-02-04',
  name: 'Rent',
  naira: '25000',
};

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '',
  bills: '',
  entries: [salary, rent],
};

describe('cash flow preview intermediate bill before the remaining-target due date', () => {
  it('reports the earlier bill gap instead of waiting for the remaining-target due date', () => {
    // Distinct from a stacked bill on the remaining-target due date
    // (combined School fees + Rent gap on 2027-02-08), from payday the
    // day after the due date with no extra bill (target-only gap on the
    // due date), from payday ON the due date, from payday the day
    // before (deposit lands first), and from overdue remaining-target
    // shortfall (charged today). After #979, starting cash is
    // safeToSpend - cashShortfall + remainingObligation so only
    // unassigned cash (₦20,000) is spendable. ₦25,000 rent on
    // 2027-02-04 exceeds that before the ₦50,000 target is due on
    // 2027-02-08 and before ₦50,000 salary on 2027-02-09. A later
    // recovery, or reserving only the remaining target, must not hide
    // that earlier bill. Charging the bill on the due date would
    // understate the first gap as School fees.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-04',
        names: ['Rent'],
        amount: 500_000,
      },
      lowest: -5_500_000,
      purchaseLimit: 0,
    });
  });
});
