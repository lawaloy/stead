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
  date: '2027-02-03',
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

describe('cash flow preview payday spent on an intermediate bill before the remaining-target due date', () => {
  it('reports the remaining-target gap after an earlier payday is spent on rent', () => {
    // Distinct from payday the day before the remaining-target due date
    // with no extra bill (deposit covers the ₦50,000 target), from an
    // intermediate bill with no earlier payday (Rent gaps first on
    // 2027-02-04), from a stacked bill on the due date, and from payday
    // the day after the due date. After #979, starting cash is
    // safeToSpend - cashShortfall + remainingObligation so only
    // unassigned cash (₦20,000) is spendable. ₦50,000 salary on
    // 2027-02-03 is enough to cover the target, but ₦25,000 rent on
    // 2027-02-04 spends that deposit first, so the ₦50,000 remaining
    // target still gaps on 2027-02-08. Treating an early payday as
    // covering the due date, or ignoring the intermediate bill, would
    // hide that later shortfall.
    expect(previewCashFlow(plan)).toEqual({
      firstGap: {
        date: '2027-02-08',
        names: ['School fees'],
        amount: 500_000,
      },
      lowest: -500_000,
      purchaseLimit: 0,
    });
  });
});
