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
  purchase: '12000',
  bills: '12000',
  entries: [] as PlanEntry[],
};

describe('cash flow preview purchase and other bills that together exceed unassigned cash', () => {
  it('reports today as the first gap when purchase plus other bills exceed unassigned cash', () => {
    // Distinct from a ₦25,000 purchase today (gap named purchase), from
    // ₦25,000 other bills today (gap named other bills), from a ₦10,000
    // purchase that still fits in unassigned cash (gap stays on
    // 2027-02-08), and from a dated Rent bill on 2027-02-04. After #979,
    // starting cash is safeToSpend - cashShortfall + remainingObligation
    // so only unassigned cash (₦20,000) is spendable. Each ₦12,000 item
    // would fit alone; together they spend ₦24,000 on 2027-02-01 and gap
    // today by ₦4,000 even though the ₦50,000 remaining target is still
    // due on 2027-02-08. Charging only the purchase or only other bills,
    // or treating either amount as independently affordable, would hide
    // that combined overspend or rename it School fees.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-01',
        names: ['purchase', 'other bills'],
        amount: 400_000,
      },
      lowest: -5_400_000,
      purchaseLimit: 0,
    });
  });
});
