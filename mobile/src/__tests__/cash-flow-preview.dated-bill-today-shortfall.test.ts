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

const rent: PlanEntry = {
  kind: 'bill',
  date: '2027-02-01',
  name: 'Rent',
  naira: '25000',
};

const plan = {
  snapshot,
  today: '2027-02-01',
  purchase: '',
  bills: '',
  entries: [rent],
};

describe('cash flow preview dated bill today that exceeds unassigned cash', () => {
  it('reports today as the first gap when a named bill due today exceeds unassigned cash', () => {
    // Distinct from ₦25,000 other bills today (undated `bills` field,
    // gap named other bills), from a ₦25,000 purchase today (gap named
    // purchase), from ₦12,000 purchase plus ₦12,000 other bills, from a
    // dated Rent bill on 2027-02-04, and from stacked Rent on the
    // remaining-target due date. After #979, starting cash is
    // safeToSpend - cashShortfall + remainingObligation so only
    // unassigned cash (₦20,000) is spendable. Dated entries on today
    // share that day's cost bucket with purchase/other bills but keep
    // their own name. ₦25,000 Rent due 2027-02-01 therefore gaps today
    // by ₦5,000 even though the ₦50,000 remaining target is still due
    // on 2027-02-08. Charging it as other bills, folding it into the
    // due-date target, or skipping same-day dated entries would hide
    // that immediate overspend or rename it.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-01',
        names: ['Rent'],
        amount: 500_000,
      },
      lowest: -5_500_000,
      purchaseLimit: 0,
    });
  });
});
