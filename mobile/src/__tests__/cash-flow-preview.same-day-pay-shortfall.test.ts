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
  date: '2027-02-01',
  name: 'Salary',
  naira: '50000',
};

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '30000',
  bills: '',
  entries: [salary],
};

describe('cash flow preview same-day payday with a cash shortfall', () => {
  it('keeps a before-pay gap today instead of letting same-day income spend assigned savings', () => {
    // Distinct from the future-due shortfall with no payday (remaining
    // target reserved on the due date) and from overdue remaining-target
    // shortfall (charged today, no income). After #979, starting cash is
    // safeToSpend - cashShortfall + remainingObligation so only
    // unassigned cash (₦20,000) is spendable. Same-day costs still apply
    // before a same-day deposit clears. A ₦30,000 purchase then leaves a
    // ₦10,000 gap today even though ₦50,000 salary arrives later that
    // day. Applying income first would hide today's gap; omitting
    // cashShortfall would start at ₦50,000 and treat assigned savings as
    // spendable, so payday would cover the purchase and the due-date
    // target.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-01',
        names: ['purchase'],
        amount: 1_000_000,
      },
      lowest: -1_000_000,
      purchaseLimit: 2_000_000,
    });
  });
});
