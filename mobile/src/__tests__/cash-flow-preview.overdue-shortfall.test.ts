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

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '10000',
  bills: '',
  entries: [] as PlanEntry[],
};

describe('cash flow preview overdue remaining target with a cash shortfall', () => {
  it('charges an overdue target today without spending assigned savings as unassigned cash', () => {
    // Distinct from the future-due shortfall reconstruction (remaining
    // target reserved on the due date) and from overdue targets with
    // cashShortfallKobo 0 (the remaining obligation is already the only
    // today cost). After #979, starting cash is safeToSpend -
    // cashShortfall + remainingObligation so only unassigned cash
    // (₦20,000) is spendable. An overdue remaining target is then
    // charged today, not on the past due date. Omitting cashShortfall
    // would start at ₦50,000 and understate today's gap as the ₦10,000
    // purchase; omitting the overdue charge would hide the ₦50,000
    // target until a future date. A ₦10,000 purchase on 2027-02-01 then
    // leaves a ₦40,000 gap today.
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
