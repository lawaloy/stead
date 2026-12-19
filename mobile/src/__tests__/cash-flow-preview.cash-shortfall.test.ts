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

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '10000',
  bills: '',
  entries: [] as PlanEntry[],
};

describe('cash flow preview cash shortfall', () => {
  it('reconstructs unassigned cash from a shortfall so the remaining target is reserved only on the due date', () => {
    // Distinct from the funded delayed-pay example (cashShortfallKobo 0,
    // remaining obligation already in the snapshot) and from invalid
    // amount rejection. After #979, safe-to-spend is max(0, cash - target)
    // and cashShortfallKobo is the uncovered target. The preview starts at
    // safeToSpend - cashShortfall + remainingObligation so assigned
    // savings stay protected and only unassigned cash (here ₦20,000) is
    // spendable before the due date. Omitting cashShortfall would start at
    // ₦50,000 and understate the first gap; omitting remainingObligation
    // would invent a gap today. A ₦10,000 purchase then leaves ₦40,000
    // still needed on the due date.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-08',
        names: ['School fees'],
        amount: 4_000_000,
      },
      lowest: -4_000_000,
      purchaseLimit: 0,
    });
  });
});
