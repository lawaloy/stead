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

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '',
  bills: '',
  entries: [salary],
};

describe('cash flow preview payday the day after the remaining-target due date', () => {
  it('keeps the due-date gap instead of letting the next-day deposit hide it', () => {
    // Distinct from payday the day before the remaining-target due date
    // (deposit lands first, so the ₦50,000 target is covered), from
    // payday ON the due date (costs still apply before that day's
    // deposit, so a ₦30,000 gap remains), from same-day payday covering
    // a purchase today, from a future-due shortfall with no payday, and
    // from overdue remaining-target shortfall (charged today). After
    // #979, starting cash is safeToSpend - cashShortfall +
    // remainingObligation so only unassigned cash (₦20,000) is
    // spendable. ₦50,000 salary on 2027-02-09 arrives after the
    // ₦50,000 remaining target is due on 2027-02-08. A later recovery
    // must not hide that earlier gap. Applying income first, or charging
    // the due date on the payday, would treat the target as covered.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-08',
        names: ['School fees'],
        amount: 3_000_000,
      },
      lowest: -3_000_000,
      purchaseLimit: 0,
    });
  });
});
