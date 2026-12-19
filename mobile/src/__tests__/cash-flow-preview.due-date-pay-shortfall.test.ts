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
  date: '2027-02-08',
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

describe('cash flow preview payday on the due date with a cash shortfall', () => {
  it('keeps a before-pay gap on the due date instead of letting same-day income cover the remaining target', () => {
    // Distinct from the future-due shortfall with no payday (remaining
    // target reserved on the due date, purchase today), from overdue
    // remaining-target shortfall (charged today, no income), and from
    // same-day payday covering a purchase today while the target stays
    // on a later due date. After #979, starting cash is safeToSpend -
    // cashShortfall + remainingObligation so only unassigned cash
    // (₦20,000) is spendable. The remaining ₦50,000 target is then due
    // on 2027-02-08, the same calendar day as ₦50,000 salary. Costs
    // still apply before a same-day deposit clears, so the due date
    // keeps a ₦30,000 gap. Applying income first would hide that gap;
    // omitting cashShortfall would start at ₦50,000 and treat assigned
    // savings as spendable, so payday would cover the target.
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
