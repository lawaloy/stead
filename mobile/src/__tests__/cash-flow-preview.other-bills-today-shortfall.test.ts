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
  purchase: '',
  bills: '25000',
  entries: [] as PlanEntry[],
};

describe('cash flow preview other bills that exceed unassigned cash before the remaining-target due date', () => {
  it('reports today as the first gap when other bills spend more than unassigned cash', () => {
    // Distinct from a ₦25,000 purchase today (gap named purchase), from
    // a ₦10,000 purchase that still fits in unassigned cash (gap stays
    // on 2027-02-08), from a dated Rent bill on 2027-02-04, and from
    // overdue remaining-target + purchase charged together today. After
    // #979, starting cash is safeToSpend - cashShortfall +
    // remainingObligation so only unassigned cash (₦20,000) is
    // spendable. The undated `bills` field is charged today as "other
    // bills", not as a named plan entry. ₦25,000 other bills on
    // 2027-02-01 therefore gaps today by ₦5,000 even though the ₦50,000
    // remaining target is still due on 2027-02-08. Treating assigned
    // savings as spendable, or folding other bills into the due-date
    // target, would hide that immediate overspend or rename it School
    // fees.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-01',
        names: ['other bills'],
        amount: 500_000,
      },
      lowest: -5_500_000,
      purchaseLimit: 0,
    });
  });
});
